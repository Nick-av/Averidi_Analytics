import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { notifyAdmin } from "@/lib/notifications";
import { consumeRateLimit, getClientIp, sameOrigin } from "@/lib/auth";
import { recordAnalyticsEvent } from "@/lib/analytics";
import { attributionFromRequest } from "@/lib/acquisition-attribution";

const inquiryTypes=new Set(["GENERAL","PRE_ORDER_CONSULTATION","CUSTOM_PROJECT","NDA_CONFIDENTIALITY"]);

export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  const rate=await consumeRateLimit("lead:"+getClientIp(req),5);
  if(!rate.allowed)return NextResponse.json({error:"Too many inquiries. Try again later."},{status:429,headers:{"Retry-After":String(rate.retryAfter)}});
  try{
    const b=await req.json();
    const name=String(b.name??"").trim();
    const email=String(b.email??"").trim().toLowerCase();
    const inquiryType=String(b.inquiryType??"GENERAL").trim().toUpperCase();
    if(!name||!email)return NextResponse.json({error:"Name and email are required."},{status:400});
    if(name.length>200||email.length>254||!inquiryTypes.has(inquiryType))return NextResponse.json({error:"Invalid inquiry."},{status:400});
    const lead=await db.lead.create({
      data:{
        name,
        email,
        companyName:String(b.companyName??"").trim().slice(0,200)||null,
        inquiryType,
        problem:String(b.problem??"").trim().slice(0,5000)||null,
        dataAvailable:String(b.dataAvailable??"").trim().slice(0,5000)||null,
        source:String(b.source??"website").slice(0,100),
      },
    });
    await notifyAdmin("NEW_LEAD","New website inquiry",name+" submitted a "+inquiryType.toLowerCase().replaceAll("_"," ")+" inquiry.");
    await recordAnalyticsEvent({event:"LEAD_CREATED",path:"/contact",metadata:{inquiryType,source:lead.source,attribution:attributionFromRequest(req)}}).catch(()=>{});
    return NextResponse.json({ok:true,id:lead.id});
  }catch{
    return NextResponse.json({error:"Unable to submit inquiry."},{status:500});
  }
}
