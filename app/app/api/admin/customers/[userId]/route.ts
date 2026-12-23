import {NextResponse} from "next/server";
import {db} from "@/lib/db/prisma";
import {isAdmin} from "../../auth";
import { sameOrigin } from "@/lib/auth";
import { ANALYST_ACCESS_OVERRIDES } from "@/lib/analyst/access";
export async function GET(req:Request,{params}:{params:Promise<{userId:string}>}){
 const {userId}=await params;
 if(!isAdmin(req)) return NextResponse.json({error:"Unauthorized."},{status:401});
 const u=await db.user.findUnique({where:{id:userId},include:{orders:{include:{service:true,deliverables:true}},invoices:true,quotes:true,subscriptions:{include:{service:true}},supportTickets:true,notifications:true}});
 if(!u||u.role==="ADMIN") return NextResponse.json({error:"Customer not found."},{status:404});
 const paid=u.orders.filter(o=>o.paymentStatus==="PAID");
 const orders=u.orders.map(({accessToken:_accessToken,...order})=>order);
 return NextResponse.json({id:u.id,name:u.name,email:u.email,companyName:u.companyName,industry:u.industry,country:u.country,phone:u.phone,analystAccessOverride:u.analystAccessOverride,crmNotes:u.crmNotes,lastContactAt:u.lastContactAt,nextFollowUpAt:u.nextFollowUpAt,createdAt:u.createdAt,orderCount:u.orders.length,revenue:paid.reduce((s,o)=>s+o.price,0),orders,invoices:u.invoices,quotes:u.quotes,subscriptions:u.subscriptions,supportTickets:u.supportTickets});
}
export async function PATCH(req:Request,{params}:{params:Promise<{userId:string}>}){
 if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
 const {userId}=await params;
 if(!isAdmin(req)) return NextResponse.json({error:"Unauthorized."},{status:401});
 const b=await req.json();const target=await db.user.findUnique({where:{id:userId}});
 if(!target||target.role==="ADMIN")return NextResponse.json({error:"Customer not found."},{status:404});
 const data:any={};
 for(const k of ["name","companyName","industry","country","phone","crmNotes"]){if(k in b)data[k]=b[k]===null?null:String(b[k]).trim().slice(0,5000)}
 for(const k of ["lastContactAt","nextFollowUpAt"]){if(k in b){data[k]=b[k]?new Date(b[k]):null;if(data[k]&&!Number.isFinite(data[k].getTime()))return NextResponse.json({error:"Invalid date."},{status:400})}}
 if("analystAccessOverride" in b){
  const override=String(b.analystAccessOverride);
  if(!ANALYST_ACCESS_OVERRIDES.includes(override as any))return NextResponse.json({error:"Invalid Analyst access override."},{status:400});
  data.analystAccessOverride=override;
 }
 const analystOverrideChanged=data.analystAccessOverride!==undefined&&data.analystAccessOverride!==target.analystAccessOverride;
 const u=await db.$transaction(async tx=>{
  const updated=await tx.user.update({where:{id:userId},data});
  if(analystOverrideChanged)await tx.auditLog.create({data:{userId,actorRole:"ADMIN",action:"ANALYST_ACCESS_OVERRIDE_CHANGED",metadata:JSON.stringify({previous:target.analystAccessOverride,next:data.analystAccessOverride})}});
  return updated;
 });
 const{passwordHash:_passwordHash,...safeUser}=u;
 return NextResponse.json({ok:true,customer:safeUser});
}