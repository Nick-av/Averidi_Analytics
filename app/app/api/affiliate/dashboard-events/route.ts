import {createHash} from "crypto";
import {NextResponse} from "next/server";
import {db} from "@/lib/db/prisma";
import {processDashboardAffiliateEvent,verifyDashboardAffiliateEventSignature} from "@/lib/affiliate/dashboard-integration";
export const runtime="nodejs";
export async function POST(req:Request){
 const raw=await req.text();if(raw.length>65536)return NextResponse.json({error:"Event too large."},{status:413});
 if(!verifyDashboardAffiliateEventSignature(raw,req.headers.get("x-averidi-timestamp"),req.headers.get("x-averidi-signature")))return NextResponse.json({error:"Invalid Dashboard event signature."},{status:401});
 let body:Record<string,unknown>;try{const v=JSON.parse(raw);if(!v||typeof v!=="object"||Array.isArray(v))throw Error();body=v as Record<string,unknown>;}catch{return NextResponse.json({error:"Invalid event payload."},{status:400});}
 const eventId=typeof body.eventId==="string"?body.eventId:"",eventType=typeof body.eventType==="string"?body.eventType:"";
 if(!/^[A-Za-z0-9:_-]{8,180}$/.test(eventId)||!["CUSTOMER_REGISTERED","PAYMENT_SUCCEEDED","PAYMENT_REFUNDED","DISPUTE_OPENED","DISPUTE_CLOSED"].includes(eventType))return NextResponse.json({error:"Invalid event identity or type."},{status:400});
 const digest=createHash("sha256").update(raw).digest("hex");
 try{const result=await db.$transaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"affiliate-dashboard-event:"+eventId},0))`;
  const previous=await tx.affiliateDashboardEvent.findUnique({where:{id:eventId}});if(previous){if(previous.payloadDigest!==digest)throw Error("DASHBOARD_EVENT_CONFLICT");return {duplicate:true};}
  await processDashboardAffiliateEvent(tx,body);await tx.affiliateDashboardEvent.create({data:{id:eventId,type:eventType,payloadDigest:digest}});return {duplicate:false};
 });
 return NextResponse.json({received:true,duplicate:result.duplicate},{headers:{"Cache-Control":"no-store"}});
 }catch(error){if(error instanceof Error&&error.message==="DASHBOARD_EVENT_CONFLICT")return NextResponse.json({error:"Event identity conflict."},{status:409});return NextResponse.json({error:"Unable to process Dashboard affiliate event."},{status:500});}
}
