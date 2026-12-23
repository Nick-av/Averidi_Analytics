import { sameOrigin } from "@/lib/auth";
import {NextResponse} from "next/server";
import {db} from "@/lib/db/prisma";
import {isAdmin} from "../auth";
export async function GET(req:Request){
 if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 return NextResponse.json(await db.serviceCost.findMany({include:{service:true},orderBy:{createdAt:"desc"}}));
}
export async function POST(req:Request){
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
 if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});
 const b=await req.json();const amount=Math.floor(Number(b.amount));
 if(!b.serviceId||!String(b.name??"").trim()||!Number.isFinite(amount)||amount<0)return NextResponse.json({error:"Service, name and valid amount are required."},{status:400});
 return NextResponse.json(await db.serviceCost.create({data:{serviceId:b.serviceId,name:String(b.name).trim().slice(0,200),amount,currency:String(b.currency??"USD").toUpperCase().slice(0,3),recurring:Boolean(b.recurring),active:b.active!==false}}),{status:201});
}