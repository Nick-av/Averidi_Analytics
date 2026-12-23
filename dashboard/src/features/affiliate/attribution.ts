import {createHmac,timingSafeEqual} from "node:crypto";
import type {Prisma} from "@prisma/client";
import {dashboardDb} from "../../server/db";
type Tx=Prisma.TransactionClient;
function secret(){const v=process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET?.trim()??"";return v.length>=32?v:null;}
export function verifyDashboardAffiliateReferralToken(token:unknown){
 if(typeof token!=="string"||token.length>2048)return false;const [p,s,...x]=token.split("."),k=secret();
 if(!k||!p||!s||x.length||!/^[a-f0-9]{64}$/.test(s))return false;const e=createHmac("sha256",k).update(p).digest("hex");
 if(e.length!==s.length||!timingSafeEqual(Buffer.from(e,"hex"),Buffer.from(s,"hex")))return false;
 try{const v=JSON.parse(Buffer.from(p,"base64url").toString("utf8"));return v?.version===1&&v?.audience==="averidi-dashboard-signup"&&typeof v.clickId==="string"&&/^[A-Za-z0-9_-]{8,80}$/.test(v.clickId)&&Number.isSafeInteger(v.issuedAt)&&Number.isSafeInteger(v.clickExpiresAt)&&v.issuedAt>0&&v.clickExpiresAt>v.issuedAt&&v.issuedAt<=Date.now()+60000;}catch{return false;}
}
export async function enqueueDashboardAffiliateDelivery(tx:Tx,eventKey:string,payload:Record<string,unknown>){await tx.dashboardAffiliateDelivery.createMany({data:[{eventKey,payload:payload as Prisma.InputJsonValue}],skipDuplicates:true});}
export async function enqueueDashboardAffiliateDeliveryForWorkspace(tx:Tx,workspaceId:string,eventKey:string,payload:Record<string,unknown>){
 const owner=await tx.dashboardMembership.findFirst({where:{workspaceId,role:"OWNER"},select:{user:{select:{id:true,affiliateReferralToken:true}}}});
 const clickToken=owner?.user.affiliateReferralToken;if(!owner?.user.id||!clickToken)return false;
 await enqueueDashboardAffiliateDelivery(tx,eventKey,{...payload,dashboardUserId:owner.user.id,clickToken});return true;
}
export async function deliverPendingDashboardAffiliateDeliveries(limit=25){
 const key=secret(),configured=process.env.DASHBOARD_AFFILIATE_WEBSITE_ORIGIN?.trim()??"";if(!key||!configured)return {attempted:0,delivered:0};
 let origin:URL;try{origin=new URL(configured);}catch{throw Error("DASHBOARD_AFFILIATE_NOT_CONFIGURED");}
 if(origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash||(origin.protocol!=="https:"&&!(process.env.NODE_ENV!=="production"&&origin.protocol==="http:"&&["127.0.0.1","localhost"].includes(origin.hostname))))throw Error("DASHBOARD_AFFILIATE_NOT_CONFIGURED");
 const rows=await dashboardDb.dashboardAffiliateDelivery.findMany({where:{status:"PENDING",availableAt:{lte:new Date()}},orderBy:{createdAt:"asc"},take:Math.max(1,Math.min(limit,100))});let delivered=0;
 for(const row of rows){const body=JSON.stringify({eventId:row.eventKey,...(row.payload as unknown as Record<string,unknown>)}),timestamp=String(Math.floor(Date.now()/1000)),signature=createHmac("sha256",key).update(timestamp+"."+body).digest("hex");
  try{const response=await fetch(new URL("/api/affiliate/dashboard-events",origin),{method:"POST",headers:{"Content-Type":"application/json","x-averidi-timestamp":timestamp,"x-averidi-signature":signature},body,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});if(!response.ok)throw Error("AFFILIATE_ENDPOINT_"+response.status);
   await dashboardDb.dashboardAffiliateDelivery.updateMany({where:{id:row.id,status:"PENDING"},data:{status:"DELIVERED",deliveredAt:new Date(),lastErrorCode:null,attempts:{increment:1}}});delivered++;
  }catch(error){const attempts=row.attempts+1,delay=Math.min(3600000,15000*2**Math.min(attempts-1,8));await dashboardDb.dashboardAffiliateDelivery.updateMany({where:{id:row.id,status:"PENDING"},data:{attempts,availableAt:new Date(Date.now()+delay),lastErrorCode:error instanceof Error?error.message.slice(0,120):"DELIVERY_FAILED"}});}
 }
 return {attempted:rows.length,delivered};
}
