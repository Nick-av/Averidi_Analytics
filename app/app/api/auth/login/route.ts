import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { createSession,destroySession,verifyPassword,normalizeEmail,isValidEmail,consumeRateLimit,checkRateLimit,recordRateLimitFailure,resetRateLimit,getClientIp,sameOrigin,cleanupAuthRateLimits,cleanupExpiredSessions } from "@/lib/auth";

const LOGIN_ACCOUNT_FAILURE_LIMIT=7;
const LOGIN_RATE_WINDOW_MS=10*60*1000;
const LOGIN_IP_REQUEST_LIMIT=40;

export async function POST(req:Request){
  try{
    if(!sameOrigin(req))return NextResponse.json({error:"Invalid request."},{status:403});
    const {email,password}=await req.json();
    const e=normalizeEmail(email),p=String(password??"");
    if(!isValidEmail(e)||!p)return NextResponse.json({error:"Email or password is incorrect."},{status:401});
    const ip=getClientIp(req),accountKey="login:account:"+e;
    const [ipLimit,accountLimit]=await Promise.all([
      consumeRateLimit("login:ip:"+ip,LOGIN_IP_REQUEST_LIMIT,LOGIN_RATE_WINDOW_MS),
      checkRateLimit(accountKey,LOGIN_ACCOUNT_FAILURE_LIMIT,LOGIN_RATE_WINDOW_MS),
    ]);
    cleanupAuthRateLimits().catch(()=>{});
    cleanupExpiredSessions().catch(()=>{});
    if(!ipLimit.allowed||!accountLimit.allowed){
      const retryAfter=Math.max(ipLimit.retryAfter,accountLimit.retryAfter);
      return NextResponse.json({error:"Too many sign-in attempts. Please try again later."},{status:429,headers:{"Retry-After":String(retryAfter)}});
    }
    const user=await db.user.findUnique({where:{email:e}});
    if(!user?.passwordHash||!verifyPassword(p,user.passwordHash)){
      await recordRateLimitFailure(accountKey,LOGIN_RATE_WINDOW_MS);
      return NextResponse.json({error:"Email or password is incorrect."},{status:401});
    }
    if(!user.emailVerifiedAt)return NextResponse.json({error:"Please verify your email before signing in."},{status:403});
    await resetRateLimit(accountKey);
    await db.auditLog.create({data:{userId:user.id,actorRole:user.role,action:"AUTH_LOGIN"}}).catch(()=>{});
    await destroySession();
    await createSession(user.id);
    return NextResponse.json({ok:true});
  }catch{
    return NextResponse.json({error:"Unable to sign in. Please try again."},{status:500});
  }
}
