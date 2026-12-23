import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { isAdmin } from "../../../auth";
import { sameOrigin } from "@/lib/auth";
import { isNdaSource, removeNdaPdf, sanitizeNdaVersion, storeNdaPdf } from "@/lib/nda";

const select={id:true,source:true,version:true,status:true,name:true,size:true,mimeType:true,signedByAveridiAt:true,signedByCustomerAt:true,sentAt:true,recipientEmail:true,supersededAt:true,notes:true,createdAt:true,updatedAt:true} as const;

export async function GET(req:Request,{params}:{params:Promise<{leadId:string}>}){
 const {leadId}=await params;if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const lead=await db.lead.findUnique({where:{id:leadId},select:{id:true,email:true,name:true}});
 if(!lead)return NextResponse.json({error:"Lead not found."},{status:404});
 return NextResponse.json({leadEmail:lead.email,documents:await db.ndaDocument.findMany({where:{leadId},orderBy:{createdAt:"desc"},select})});
}
export async function POST(req:Request,{params}:{params:Promise<{leadId:string}>}){
 if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});const {leadId}=await params;
 if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const lead=await db.lead.findUnique({where:{id:leadId},select:{id:true,email:true,name:true}});if(!lead)return NextResponse.json({error:"Lead not found."},{status:404});
 const form=await req.formData(),file=form.get("file"),source=form.get("source"),version=sanitizeNdaVersion(form.get("version")),notes=String(form.get("notes")??"").trim().slice(0,2000)||null;
 if(!(file instanceof File))return NextResponse.json({error:"Select an NDA PDF."},{status:400});
 if(!isNdaSource(source))return NextResponse.json({error:"Invalid NDA document type."},{status:400});
 if(!version)return NextResponse.json({error:"Enter the NDA document version."},{status:400});
 if(await db.ndaDocument.findFirst({where:{leadId,source,version,status:{not:"SUPERSEDED"}},select:{id:true}}))return NextResponse.json({error:"This active NDA type and version is already recorded for the lead."},{status:409});
 if(source==="STANDARD_MUTUAL_COUNTERSIGNED"&&!await db.ndaDocument.findFirst({where:{leadId,version,source:"STANDARD_MUTUAL_SIGNED_BY_AVERIDI",status:{in:["READY","SENT"]}},select:{id:true}}))return NextResponse.json({error:"Record the Averidi-signed standard NDA for this version first."},{status:409});
 if(source==="CUSTOMER_PROVIDED_SIGNED_BY_AVERIDI"&&!await db.ndaDocument.findFirst({where:{leadId,version,source:"CUSTOMER_PROVIDED",status:"ACCEPTED"},select:{id:true}}))return NextResponse.json({error:"Accept the customer-provided NDA for this version before recording an Averidi-signed copy."},{status:409});
 let stored:null|{name:string;path:string;size:number;mimeType:string}=null;
 try{
  stored=await storeNdaPdf("lead-"+leadId,file);const now=new Date(),countersigned=source==="STANDARD_MUTUAL_COUNTERSIGNED",averidiSigned=source==="STANDARD_MUTUAL_SIGNED_BY_AVERIDI"||countersigned||source==="CUSTOMER_PROVIDED_SIGNED_BY_AVERIDI",status=countersigned?"COUNTERSIGNED":source==="CUSTOMER_PROVIDED"?"UNDER_REVIEW":"READY";
  const document=await db.ndaDocument.create({data:{leadId,counterpartyName:lead.name,counterpartyEmail:lead.email,source,version,status,notes,...stored,signedByAveridiAt:averidiSigned?now:null,signedByCustomerAt:countersigned?now:null},select});
  await db.auditLog.create({data:{actorRole:"ADMIN",action:"LEAD_NDA_DOCUMENT_UPLOADED",metadata:JSON.stringify({leadId,documentId:document.id,source,version,status,name:document.name})}});
  return NextResponse.json({ok:true,document},{status:201});
 }catch(error){if(stored)await removeNdaPdf(stored.path).catch(()=>undefined);return NextResponse.json({error:error instanceof Error?error.message:"Unable to store NDA document."},{status:400})}
}
export async function PATCH(req:Request,{params}:{params:Promise<{leadId:string}>}){
 if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});const {leadId}=await params;if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const body=await req.json(),documentId=String(body.documentId??""),action=String(body.action??""),notes=body.notes===undefined?undefined:String(body.notes??"").trim().slice(0,2000)||null;
 const document=await db.ndaDocument.findFirst({where:{id:documentId,leadId}});if(!document)return NextResponse.json({error:"NDA document not found."},{status:404});
 let data:Record<string,unknown>={},auditAction="";
 if(action==="ACCEPT"){if(document.source!=="CUSTOMER_PROVIDED")return NextResponse.json({error:"Only a customer-provided NDA under review can be accepted."},{status:400});data={status:"ACCEPTED",notes};auditAction="LEAD_NDA_ACCEPTED"}
 else if(action==="DECLINE"){if(document.source!=="CUSTOMER_PROVIDED")return NextResponse.json({error:"Only a customer-provided NDA under review can be declined."},{status:400});if(!notes)return NextResponse.json({error:"Record a reason when declining a customer-provided NDA."},{status:400});data={status:"DECLINED",notes};auditAction="LEAD_NDA_DECLINED"}
 else if(action==="SUPERSEDE"){if(document.status==="SUPERSEDED")return NextResponse.json({error:"NDA document is already superseded."},{status:409});data={status:"SUPERSEDED",supersededAt:new Date(),notes};auditAction="LEAD_NDA_SUPERSEDED"}
 else return NextResponse.json({error:"Invalid NDA action."},{status:400});
 const updated=await db.ndaDocument.update({where:{id:document.id},data,select});await db.auditLog.create({data:{actorRole:"ADMIN",action:auditAction,metadata:JSON.stringify({leadId,documentId:document.id,source:document.source,version:document.version,notes:notes??null})}});
 return NextResponse.json({ok:true,document:updated});
}
