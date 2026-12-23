import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { hashPassword,normalizeEmail,isValidEmail,isValidPassword,consumeRateLimit,getClientIp,sameOrigin } from "@/lib/auth";
import { randomBytes,createHash } from "crypto";
import { sendEmail } from "@/lib/notifications";
import { emailConfigReady } from "@/lib/server-secrets";

export async function POST(req:Request){
  try{
    if(!sameOrigin(req))return NextResponse.json({error:"Invalid request."},{status:403});
    if(process.env.NODE_ENV==="production"&&!emailConfigReady())return NextResponse.json({error:"Account email delivery is not configured."},{status:503});
    const {name,email,password}=await req.json();
    const n=String(name??"").trim(),e=normalizeEmail(email),p=String(password??"");
    if(n.length<2||n.length>100||!isValidEmail(e)||!isValidPassword(p))return NextResponse.json({error:"Enter a valid name, email, and password of at least 8 characters."},{status:400});
    const limit=await consumeRateLimit("signup:ip:"+getClientIp(req),5,60*60*1000);
    if(!limit.allowed)return NextResponse.json({error:"Too many account creation attempts. Please try again later."},{status:429,headers:{"Retry-After":String(limit.retryAfter)}});
    const exists=await db.user.findUnique({where:{email:e}});
    if(exists)return NextResponse.json({error:"An account with this email already exists."},{status:409});
    const user=await db.user.create({data:{name:n,email:e,passwordHash:hashPassword(p)}});
    await db.auditLog.create({data:{userId:user.id,actorRole:user.role,action:"AUTH_SIGNUP"}}).catch(()=>{});
    const raw=randomBytes(32).toString("hex");
    await db.verificationToken.create({data:{userId:user.id,tokenHash:createHash("sha256").update(raw).digest("hex"),expiresAt:new Date(Date.now()+86400000)}});
    const url=(process.env.NEXT_PUBLIC_URL??new URL(req.url).origin)+"/account/verify?token="+encodeURIComponent(raw);
    const sent=await sendEmail(user.email,"Verify your account","Verify your account: "+url);
    if(process.env.NODE_ENV==="production"&&!sent){
      await db.$transaction([
        db.verificationToken.deleteMany({where:{userId:user.id}}),
        db.user.delete({where:{id:user.id}}),
      ]).catch(()=>undefined);
      return NextResponse.json({error:"Verification email could not be sent. Please try again."},{status:503});
    }
    return NextResponse.json({ok:true});
  }catch{
    return NextResponse.json({error:"Unable to create account. Please try again."},{status:500});
  }
}