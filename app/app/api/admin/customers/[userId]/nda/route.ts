import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { isAdmin } from "../../../auth";
import { sameOrigin } from "@/lib/auth";
import { isNdaSource, removeNdaPdf, sanitizeNdaVersion, storeNdaPdf } from "@/lib/nda";

function publicDocument(document: {
  id:string;source:string;version:string;status:string;name:string;size:number;mimeType:string;
  signedByAveridiAt:Date|null;signedByCustomerAt:Date|null;sentAt:Date|null;recipientEmail:string|null;
  supersededAt:Date|null;notes:string|null;createdAt:Date;updatedAt:Date;
}) {
  return document;
}

export async function GET(req:Request,{params}:{params:Promise<{userId:string}>}){
  const {userId}=await params;
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const user=await db.user.findUnique({where:{id:userId},select:{id:true,role:true,email:true,name:true}});
  if(!user||user.role==="ADMIN")return NextResponse.json({error:"Customer not found."},{status:404});
  const documents=await db.ndaDocument.findMany({
    where:{userId},
    orderBy:{createdAt:"desc"},
    select:{id:true,source:true,version:true,status:true,name:true,size:true,mimeType:true,signedByAveridiAt:true,signedByCustomerAt:true,sentAt:true,recipientEmail:true,supersededAt:true,notes:true,createdAt:true,updatedAt:true},
  });
  return NextResponse.json({customerEmail:user.email,documents:documents.map(publicDocument)});
}

export async function POST(req:Request,{params}:{params:Promise<{userId:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  const {userId}=await params;
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const user=await db.user.findUnique({where:{id:userId},select:{id:true,role:true,email:true,name:true}});
  if(!user||user.role==="ADMIN")return NextResponse.json({error:"Customer not found."},{status:404});

  const form=await req.formData();
  const file=form.get("file");
  const source=form.get("source");
  const version=sanitizeNdaVersion(form.get("version"));
  const notes=String(form.get("notes")??"").trim().slice(0,2000)||null;
  if(!(file instanceof File))return NextResponse.json({error:"Select an NDA PDF."},{status:400});
  if(!isNdaSource(source))return NextResponse.json({error:"Invalid NDA document type."},{status:400});
  if(!version)return NextResponse.json({error:"Enter the NDA document version."},{status:400});

  const duplicate=await db.ndaDocument.findFirst({where:{userId,source,version,status:{not:"SUPERSEDED"}},select:{id:true}});
  if(duplicate)return NextResponse.json({error:"This active NDA type and version is already recorded for the customer. Supersede it explicitly before adding a replacement."},{status:409});
  if(source==="STANDARD_MUTUAL_COUNTERSIGNED"){
    const prior=await db.ndaDocument.findFirst({where:{userId,version,source:"STANDARD_MUTUAL_SIGNED_BY_AVERIDI",status:{in:["READY","SENT"]}},select:{id:true}});
    if(!prior)return NextResponse.json({error:"Record the Averidi-signed standard NDA for this version before adding a countersigned copy."},{status:409});
  }
  if(source==="CUSTOMER_PROVIDED_SIGNED_BY_AVERIDI"){
    const prior=await db.ndaDocument.findFirst({where:{userId,version,source:"CUSTOMER_PROVIDED",status:"ACCEPTED"},select:{id:true}});
    if(!prior)return NextResponse.json({error:"Accept the customer-provided NDA for this version before recording an Averidi-signed copy."},{status:409});
  }

  let stored:{name:string;path:string;size:number;mimeType:string}|null=null;
  try{
    stored=await storeNdaPdf(userId,file);
    const now=new Date();
    const standardSigned=source==="STANDARD_MUTUAL_SIGNED_BY_AVERIDI";
    const countersigned=source==="STANDARD_MUTUAL_COUNTERSIGNED";
    const customerSignedByAveridi=source==="CUSTOMER_PROVIDED_SIGNED_BY_AVERIDI";
    const status=countersigned?"COUNTERSIGNED":source==="CUSTOMER_PROVIDED"?"UNDER_REVIEW":"READY";
    const document=await db.ndaDocument.create({
      data:{
        userId,counterpartyName:user.name,counterpartyEmail:user.email,source,version,status,notes,...stored,
        signedByAveridiAt:(standardSigned||countersigned||customerSignedByAveridi)?now:null,
        signedByCustomerAt:countersigned?now:null,
      },
      select:{id:true,source:true,version:true,status:true,name:true,size:true,mimeType:true,signedByAveridiAt:true,signedByCustomerAt:true,sentAt:true,recipientEmail:true,supersededAt:true,notes:true,createdAt:true,updatedAt:true},
    });
    await db.auditLog.create({data:{userId,actorRole:"ADMIN",action:"NDA_DOCUMENT_UPLOADED",metadata:JSON.stringify({documentId:document.id,source,version,status,name:document.name})}});
    return NextResponse.json({ok:true,document:publicDocument(document)},{status:201});
  }catch(error){
    if(stored)await removeNdaPdf(stored.path).catch(()=>undefined);
    return NextResponse.json({error:error instanceof Error?error.message:"Unable to store NDA document."},{status:400});
  }
}

export async function PATCH(req:Request,{params}:{params:Promise<{userId:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  const {userId}=await params;
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const body=await req.json();
  const documentId=String(body.documentId??"");
  const action=String(body.action??"");
  const notes=body.notes===undefined?undefined:String(body.notes??"").trim().slice(0,2000)||null;
  const document=await db.ndaDocument.findFirst({where:{id:documentId,userId}});
  if(!document)return NextResponse.json({error:"NDA document not found."},{status:404});

  let data:Record<string,unknown>={};
  let auditAction="";
  if(action==="ACCEPT"){
    if(document.source!=="CUSTOMER_PROVIDED")return NextResponse.json({error:"Only a customer-provided NDA under review can be accepted."},{status:400});
    data={status:"ACCEPTED",notes};auditAction="NDA_CUSTOMER_DOCUMENT_ACCEPTED";
  }else if(action==="DECLINE"){
    if(document.source!=="CUSTOMER_PROVIDED")return NextResponse.json({error:"Only a customer-provided NDA under review can be declined."},{status:400});
    if(!notes)return NextResponse.json({error:"Record a reason when declining a customer-provided NDA."},{status:400});
    data={status:"DECLINED",notes};auditAction="NDA_CUSTOMER_DOCUMENT_DECLINED";
  }else if(action==="SUPERSEDE"){
    if(document.status==="SUPERSEDED")return NextResponse.json({error:"NDA document is already superseded."},{status:409});
    data={status:"SUPERSEDED",supersededAt:new Date(),notes};auditAction="NDA_DOCUMENT_SUPERSEDED";
  }else{
    return NextResponse.json({error:"Invalid NDA action."},{status:400});
  }

  const updated=await db.ndaDocument.update({
    where:{id:document.id},data,
    select:{id:true,source:true,version:true,status:true,name:true,size:true,mimeType:true,signedByAveridiAt:true,signedByCustomerAt:true,sentAt:true,recipientEmail:true,supersededAt:true,notes:true,createdAt:true,updatedAt:true},
  });
  await db.auditLog.create({data:{userId,actorRole:"ADMIN",action:auditAction,metadata:JSON.stringify({documentId:document.id,source:document.source,version:document.version,notes:notes??null})}});
  return NextResponse.json({ok:true,document:publicDocument(updated)});
}
