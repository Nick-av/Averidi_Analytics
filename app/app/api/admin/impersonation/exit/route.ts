import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { COOKIE as ADMIN_COOKIE, IMPERSONATION_COOKIE, verifyAdminSession, verifyImpersonationSession } from "@/lib/admin-session";

export async function POST(req:Request){
 if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
 const jar=await cookies(),adminToken=jar.get(ADMIN_COOKIE)?.value;
 const adminValid=Boolean(adminToken&&verifyAdminSession(adminToken));
 const userId=verifyImpersonationSession(jar.get(IMPERSONATION_COOKIE)?.value||"");
 if(adminValid&&userId)await db.auditLog.create({data:{userId,actorRole:"ADMIN",action:"ADMIN_CUSTOMER_VIEW_ENDED"}}).catch(()=>{});
 const response=NextResponse.json({ok:true,redirect:adminValid?"/admin/customers":"/admin/login"});
 response.cookies.set(IMPERSONATION_COOKIE,"",{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:0});
 return response;
}
