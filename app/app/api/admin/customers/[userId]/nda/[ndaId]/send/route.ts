import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { isAdmin } from "../../../../../auth";
import { sameOrigin } from "@/lib/auth";
import { readNdaPdf } from "@/lib/nda";
import { sendEmailWithAttachment } from "@/lib/notifications";

const SENDABLE_SOURCES=new Set([
  "STANDARD_MUTUAL_SIGNED_BY_AVERIDI",
  "STANDARD_MUTUAL_COUNTERSIGNED",
  "CUSTOMER_PROVIDED_SIGNED_BY_AVERIDI",
]);

export async function POST(req:Request,{params}:{params:Promise<{userId:string;ndaId:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  const {userId,ndaId}=await params;
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});

  const [user,document]=await Promise.all([
    db.user.findUnique({where:{id:userId},select:{id:true,email:true,name:true,role:true}}),
    db.ndaDocument.findFirst({where:{id:ndaId,userId}}),
  ]);
  if(!user||user.role==="ADMIN")return NextResponse.json({error:"Customer not found."},{status:404});
  if(!document)return NextResponse.json({error:"NDA document not found."},{status:404});
  if(!SENDABLE_SOURCES.has(document.source)||document.status==="SUPERSEDED"||document.status==="DECLINED"){
    return NextResponse.json({error:"This NDA record is not an Averidi-signed document that can be sent."},{status:409});
  }

  let bytes:Buffer;
  try{bytes=await readNdaPdf(document.path)}
  catch{return NextResponse.json({error:"The signed NDA PDF is unavailable."},{status:404})}

  const countersigned=document.source==="STANDARD_MUTUAL_COUNTERSIGNED";
  const subject="Signed NDA — Averidi";
  const text=countersigned
    ? "Hello "+user.name+",\n\nAttached is the countersigned NDA version "+document.version+" for your records.\n\nAveridi"
    : "Hello "+user.name+",\n\nAttached is the Averidi-signed NDA version "+document.version+". If a countersignature is required, please return the signed copy through the agreed communication channel so it can be recorded with the customer file.\n\nAveridi";

  try{
    await sendEmailWithAttachment(user.email,subject,text,{filename:document.name,content:bytes,contentType:"application/pdf"});
  }catch(error){
    await db.auditLog.create({data:{userId,actorRole:"ADMIN",action:"NDA_EMAIL_FAILED",metadata:JSON.stringify({documentId:document.id,version:document.version,recipientEmail:user.email,error:error instanceof Error?error.message:"Email failed"})}});
    return NextResponse.json({error:error instanceof Error?error.message:"Unable to send the NDA email."},{status:502});
  }

  const sentAt=new Date();
  const status=countersigned?"COUNTERSIGNED":"SENT";
  await db.$transaction([
    db.ndaDocument.update({where:{id:document.id},data:{status,sentAt,recipientEmail:user.email}}),
    db.notification.create({data:{userId,type:"NDA_SENT",title:"Signed NDA sent",body:"A signed NDA version "+document.version+" was sent to your registered email address."}}),
    db.auditLog.create({data:{userId,actorRole:"ADMIN",action:"NDA_SENT",metadata:JSON.stringify({documentId:document.id,source:document.source,version:document.version,recipientEmail:user.email,sentAt:sentAt.toISOString()})}}),
  ]);

  return NextResponse.json({ok:true,sentAt,recipientEmail:user.email,status});
}
