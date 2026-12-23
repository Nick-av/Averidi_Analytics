import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../../../../auth";

export async function POST(req:Request,{params}:{params:Promise<{orderId:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
  const {orderId}=await params;
  const order=await db.order.findUnique({where:{id:orderId},select:{id:true}});
  if(!order)return NextResponse.json({error:"Order not found."},{status:404});
  const now=new Date();
  await db.$transaction([
    db.message.updateMany({where:{orderId,senderRole:"CUSTOMER",adminReadAt:null},data:{adminReadAt:now}}),
    db.adminNotification.updateMany({where:{orderId,type:"CUSTOMER_MESSAGE",readAt:null},data:{readAt:now}}),
  ]);
  const unread=await db.adminNotification.count({where:{readAt:null}});
  return NextResponse.json({ok:true,unread},{headers:{"Cache-Control":"private, no-store"}});
}
