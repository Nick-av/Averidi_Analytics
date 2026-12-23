import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { getSessionUser, sameOrigin } from "@/lib/auth";

export async function POST(req:Request,{params}:{params:Promise<{orderId:string}>}){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  const user=await getSessionUser();
  if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});

  const {orderId}=await params;
  const order=await db.order.findFirst({where:{id:orderId,userId:user.id},select:{id:true}});
  if(!order)return NextResponse.json({error:"Order not found."},{status:404});

  const now=new Date();
  await db.$transaction([
    db.message.updateMany({where:{orderId,senderRole:"ADMIN",customerReadAt:null},data:{customerReadAt:now}}),
    db.notification.updateMany({where:{userId:user.id,orderId,type:"ADMIN_MESSAGE",readAt:null},data:{readAt:now}}),
  ]);

  const unread=await db.message.count({where:{order:{userId:user.id},senderRole:"ADMIN",customerReadAt:null}});
  return NextResponse.json({ok:true,unread},{headers:{"Cache-Control":"private, no-store"}});
}
