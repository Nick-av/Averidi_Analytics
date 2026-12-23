import { sameOrigin } from "@/lib/auth";
import { NextResponse } from "next/server";import { db } from "@/lib/db/prisma";import { isAdmin } from "../auth";
export async function GET(req:Request){
 if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const [unread,items]=await Promise.all([
  db.adminNotification.count({where:{readAt:null}}),
  db.adminNotification.findMany({orderBy:{createdAt:"desc"},take:50})
 ]);
 return NextResponse.json({unread,items});
}
export async function PATCH(req:Request){
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
 if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const {id}=await req.json();
 if(id==="all")await db.adminNotification.updateMany({where:{readAt:null},data:{readAt:new Date()}});
 else await db.adminNotification.updateMany({where:{id:String(id)},data:{readAt:new Date()}});
 return NextResponse.json({ok:true});
}
