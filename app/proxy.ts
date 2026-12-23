import { NextRequest, NextResponse } from "next/server";
import { COOKIE, verifyAdminSession } from "@/lib/admin-session";

export function proxy(request:NextRequest){
 const {pathname}=request.nextUrl;
 if(pathname==="/admin/login")return NextResponse.next();
 const session=request.cookies.get(COOKIE)?.value;
 if(session&&verifyAdminSession(session))return NextResponse.next();
 const login=new URL("/admin/login",request.url);
 login.searchParams.set("next",pathname);
 return NextResponse.redirect(login);
}

export const config={matcher:["/admin/:path*"]};
