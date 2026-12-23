import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { COOKIE as ADMIN_COOKIE, IMPERSONATION_COOKIE, createImpersonationSession, verifyAdminSession } from "@/lib/admin-session";

export async function POST(req:Request,{params}:{params:Promise<{userId:string}>}){
 if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
 const adminToken=(await cookies()).get(ADMIN_COOKIE)?.value;
 if(!adminToken||!verifyAdminSession(adminToken))return NextResponse.json({error:"Unauthorized."},{status:401});
 const{userId}=await params;
 const customer=await db.user.findUnique({where:{id:userId},select:{id:true,name:true,email:true,role:true}});
 if(!customer||customer.role==="ADMIN")return NextResponse.json({error:"Customer not found."},{status:404});
 await db.auditLog.create({data:{userId:customer.id,actorRole:"ADMIN",action:"ADMIN_CUSTOMER_VIEW_STARTED",metadata:JSON.stringify({customerEmail:customer.email})}});
 const response=NextResponse.json({ok:true,customer:{id:customer.id,name:customer.name,email:customer.email}});
 response.cookies.set(IMPERSONATION_COOKIE,createImpersonationSession(customer.id),{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:8*60*60});
 return response;
}
