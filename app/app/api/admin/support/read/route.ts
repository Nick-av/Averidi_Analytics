import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../../auth";

export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const body=await req.json();
  const supportTicketId=String(body.supportTicketId??"");
  if(!supportTicketId)return NextResponse.json({error:"Support ticket is required."},{status:400});
  const ticket=await db.supportTicket.findUnique({where:{id:supportTicketId},select:{id:true}});
  if(!ticket)return NextResponse.json({error:"Support ticket not found."},{status:404});
  await db.adminNotification.updateMany({where:{supportTicketId,type:"SUPPORT_TICKET",readAt:null},data:{readAt:new Date()}});
  const unread=await db.adminNotification.count({where:{readAt:null}});
  return NextResponse.json({ok:true,unread},{headers:{"Cache-Control":"private, no-store"}});
}
