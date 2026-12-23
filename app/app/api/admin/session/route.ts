import { NextResponse } from "next/server";
import { isAdmin } from "../auth";
import { COOKIE, IMPERSONATION_COOKIE } from "@/lib/admin-session";
import { sameOrigin } from "@/lib/auth";

export async function GET(req:Request){
 if(!isAdmin(req))return NextResponse.json({authenticated:false},{status:401,headers:{"Cache-Control":"private, no-store"}});
 return NextResponse.json({authenticated:true},{headers:{"Cache-Control":"private, no-store"}});
}
export async function DELETE(req:Request){
 if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
 const response=NextResponse.json({ok:true});
 response.cookies.set(COOKIE,"",{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:0});
 response.cookies.set(IMPERSONATION_COOKIE,"",{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:0});
 return response;
}
