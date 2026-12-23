import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { isAdmin } from "../../../../../auth";
import { sameOrigin } from "@/lib/auth";
import { readNdaPdf } from "@/lib/nda";
import { sendEmailWithAttachment } from "@/lib/notifications";
const SENDABLE=new Set(["STANDARD_MUTUAL_SIGNED_BY_AVERIDI","STANDARD_MUTUAL_COUNTERSIGNED","CUSTOMER_PROVIDED_SIGNED_BY_AVERIDI"]);
export async function POST(req:Request,{params}:{params:Promise<{leadId:string;ndaId:string}>}){
 if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});const{leadId,ndaId}=await params;if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const[lead,d]=await Promise.all([db.lead.findUnique({where:{id:leadId},select:{id:true,name:true,email:true}}),db.ndaDocument.findFirst({where:{id:ndaId,leadId}})]);
 if(!lead)return NextResponse.json({error:"Lead not found."},{status:404});if(!d)return NextResponse.json({error:"NDA document not found."},{status:404});if(!SENDABLE.has(d.source)||["SUPERSEDED","DECLINED"].includes(d.status))return NextResponse.json({error:"This NDA record is not an Averidi-signed document that can be sent."},{status:409});
 let bytes:Buffer;try{bytes=await readNdaPdf(d.path)}catch{return NextResponse.json({error:"The signed NDA PDF is unavailable."},{status:404})}
 const countersigned=d.source==="STANDARD_MUTUAL_COUNTERSIGNED",subject="Signed NDA — Averidi",text=countersigned?"Hello "+lead.name+",\n\nAttached is the countersigned NDA version "+d.version+" for your records.\n\nAveridi":"Hello "+lead.name+",\n\nAttached is the Averidi-signed NDA version "+d.version+". If a countersignature is required, please return the signed copy through the agreed communication channel.\n\nAveridi";
 try{await sendEmailWithAttachment(lead.email,subject,text,{filename:d.name,content:bytes,contentType:"application/pdf"})}catch(error){await db.auditLog.create({data:{actorRole:"ADMIN",action:"LEAD_NDA_EMAIL_FAILED",metadata:JSON.stringify({leadId,documentId:d.id,version:d.version,recipientEmail:lead.email,error:error instanceof Error?error.message:"Email failed"})}});return NextResponse.json({error:error instanceof Error?error.message:"Unable to send the NDA email."},{status:502})}
 const sentAt=new Date(),status=countersigned?"COUNTERSIGNED":"SENT";await db.$transaction([db.ndaDocument.update({where:{id:d.id},data:{status,sentAt,recipientEmail:lead.email}}),db.auditLog.create({data:{actorRole:"ADMIN",action:"LEAD_NDA_SENT",metadata:JSON.stringify({leadId,documentId:d.id,source:d.source,version:d.version,recipientEmail:lead.email,sentAt:sentAt.toISOString()})}})]);
 return NextResponse.json({ok:true,sentAt,recipientEmail:lead.email,status});
}