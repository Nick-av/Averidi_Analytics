import {NextResponse} from "next/server";
import {z} from "zod";
import {authorizeDashboardAdmin} from "../../../../../../server/admin-access";
import {dashboardDb} from "../../../../../../server/db";
import {setAuditActor} from "../../../../../../features/audit/context";
import {analysisJson} from "../../../../../../features/analysis/http";
type C={params:Promise<{userId:string}>};
const profileSchema=z.object({displayName:z.string().trim().max(120).nullable()}).strict();
export async function GET(request:Request,c:C){
 const actor=await authorizeDashboardAdmin(request,"dashboard:read");
 if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const {userId}=await c.params;
 const user=await dashboardDb.dashboardUser.findUnique({where:{id:userId},select:{
  id:true,email:true,displayName:true,createdAt:true,emailVerifiedAt:true,accountSuspended:true,erasureRequestedAt:true,
  memberships:{select:{id:true,role:true,workspace:{select:{id:true,name:true,createdAt:true,subscription:{select:{id:true,planCode:true,status:true,currentPeriodEnd:true,accessSuspended:true,billingPlan:{select:{name:true,amountMinor:true,currency:true,billingInterval:true}},invoiceRecords:{orderBy:{periodStart:'desc'},take:12,select:{id:true,provider:true,externalInvoiceId:true,currency:true,amount:true,status:true,periodStart:true,periodEnd:true,paidAt:true}}}},billingBinding:{select:{externalSubscriptionId:true,cancelAtPeriodEnd:true,providerStatus:true,customer:{select:{provider:true,externalCustomerId:true}}}}}}}},
  sessions:{orderBy:{createdAt:"desc"},take:50,select:{id:true,createdAt:true,expiresAt:true,revokedAt:true}},
  _count:{select:{memberships:true,sessions:true,credentialTokens:true}}
 }});
 return user?NextResponse.json({user},{headers:{"Cache-Control":"private, no-store"}}):NextResponse.json({error:"NOT_FOUND"},{status:404,headers:{"Cache-Control":"no-store"}});
}
export async function PATCH(request:Request,c:C){
 const actor=await authorizeDashboardAdmin(request,"dashboard:manage");
 if(!actor)return NextResponse.json({error:"FORBIDDEN"},{status:403,headers:{"Cache-Control":"no-store"}});
 const origin=request.headers.get("origin");if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({error:"CROSS_ORIGIN_REQUEST"},{status:403,headers:{"Cache-Control":"no-store"}});
 let body:unknown;try{body=await analysisJson(request);}catch{return NextResponse.json({error:"INVALID_JSON"},{status:400,headers:{"Cache-Control":"no-store"}});}
 const parsed=profileSchema.safeParse(body);if(!parsed.success)return NextResponse.json({error:"INVALID_USER_PROFILE"},{status:400,headers:{"Cache-Control":"no-store"}});
 const {userId}=await c.params;
 const result=await dashboardDb.$transaction(async tx=>{await setAuditActor(tx,actor);const prior=await tx.dashboardUser.findUnique({where:{id:userId},select:{id:true,displayName:true}});if(!prior)return null;
 const user=await tx.dashboardUser.update({where:{id:userId},data:{displayName:parsed.data.displayName},select:{id:true,email:true,displayName:true,emailVerifiedAt:true,accountSuspended:true}});
 await tx.dashboardAdminAudit.create({data:{actorIssuer:actor.issuer,actorSubject:actor.subject,action:"ADMIN_USER_PROFILE_UPDATE",details:JSON.stringify({userId,previousDisplayName:prior.displayName,nextDisplayName:user.displayName})}});
 return user;
 });
 return result?NextResponse.json({user:result},{headers:{"Cache-Control":"no-store"}}):NextResponse.json({error:"NOT_FOUND"},{status:404,headers:{"Cache-Control":"no-store"}});
}
