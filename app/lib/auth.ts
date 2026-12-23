import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db/prisma";
import { COOKIE as ADMIN_COOKIE, IMPERSONATION_COOKIE, verifyAdminSession, verifyImpersonationSession } from "@/lib/admin-session";

const COOKIE="sbr_session";
const DAYS=30;
const RATE_WINDOW_MS=15*60*1000;

function hashToken(token:string){return createHash("sha256").update(token).digest("hex")}

export function hashPassword(password:string){
  const salt=randomBytes(16).toString("hex");
  const key=scryptSync(password,salt,64).toString("hex");
  return salt+"$"+key;
}

export function verifyPassword(password:string,stored:string){
  const [salt,key]=stored.split("$");
  if(!salt||!key)return false;
  const derived=scryptSync(password,salt,64);
  const expected=Buffer.from(key,"hex");
  return expected.length===derived.length&&timingSafeEqual(expected,derived);
}

export function normalizeEmail(value:unknown){
  return String(value??"").trim().toLowerCase();
}

export function isValidEmail(email:string){
  return email.length>=5&&email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidPassword(password:string){
  return password.length>=8&&password.length<=128;
}

export function sameOrigin(req:Request){
  const origin=req.headers.get("origin");
  if(!origin)return false;
  try{
    const originUrl=new URL(origin);
    const requestUrl=new URL(req.url);
    const host=req.headers.get("host")?.split(",")[0]?.trim()||requestUrl.host;
    const forwardedProto=req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const expectedProtocol=forwardedProto ? forwardedProto + ":" : requestUrl.protocol;
    return originUrl.host===host && originUrl.protocol===expectedProtocol;
  }catch{return false}
}

export function getClientIp(req:Request){
  const forwarded=req.headers.get("x-forwarded-for");
  return (forwarded?.split(",")[0]?.trim()||req.headers.get("x-real-ip")||"unknown").slice(0,128);
}

export async function consumeRateLimit(key:string,limit:number,windowMs=RATE_WINDOW_MS){
  return db.$transaction(async(tx)=>{
    const now=new Date();
    const existing=await tx.authRateLimit.findUnique({where:{key}});
    if(!existing||now.getTime()-existing.windowStartedAt.getTime()>=windowMs){
      await tx.authRateLimit.upsert({where:{key},create:{key,attempts:1,windowStartedAt:now},update:{attempts:1,windowStartedAt:now}});
      return {allowed:true,retryAfter:0};
    }
    if(existing.attempts>=limit){
      return {allowed:false,retryAfter:Math.max(1,Math.ceil((windowMs-(now.getTime()-existing.windowStartedAt.getTime()))/1000))};
    }
    await tx.authRateLimit.update({where:{key},data:{attempts:{increment:1}}});
    return {allowed:true,retryAfter:0};
  });
}

export async function checkRateLimit(key:string,limit:number,windowMs=RATE_WINDOW_MS){
  const now=new Date();
  const existing=await db.authRateLimit.findUnique({where:{key}});
  if(!existing||now.getTime()-existing.windowStartedAt.getTime()>=windowMs)return {allowed:true,retryAfter:0};
  if(existing.attempts>=limit)return {allowed:false,retryAfter:Math.max(1,Math.ceil((windowMs-(now.getTime()-existing.windowStartedAt.getTime()))/1000))};
  return {allowed:true,retryAfter:0};
}

export async function recordRateLimitFailure(key:string,windowMs=RATE_WINDOW_MS){
  const now=new Date();
  await db.$transaction(async(tx)=>{
    const existing=await tx.authRateLimit.findUnique({where:{key}});
    if(!existing||now.getTime()-existing.windowStartedAt.getTime()>=windowMs){
      await tx.authRateLimit.upsert({where:{key},create:{key,attempts:1,windowStartedAt:now},update:{attempts:1,windowStartedAt:now}});
      return;
    }
    await tx.authRateLimit.update({where:{key},data:{attempts:{increment:1}}});
  });
}

export async function resetRateLimit(key:string){
  await db.authRateLimit.deleteMany({where:{key}});
}

export async function cleanupAuthRateLimits(){
  await db.authRateLimit.deleteMany({where:{updatedAt:{lt:new Date(Date.now()-24*60*60*1000)}}});
}

export async function createSession(userId:string){
  const token=randomBytes(32).toString("hex");
  await db.session.create({data:{userId,tokenHash:hashToken(token),expiresAt:new Date(Date.now()+DAYS*86400000)}});
  const jar=await cookies();
  jar.set(COOKIE,token,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:DAYS*86400});
  return token;
}

export async function getSessionContext(){
  const jar=await cookies();
  const adminToken=jar.get(ADMIN_COOKIE)?.value,impersonationToken=jar.get(IMPERSONATION_COOKIE)?.value;
  if(impersonationToken){
    if(!adminToken||!verifyAdminSession(adminToken))return null;
    const userId=verifyImpersonationSession(impersonationToken);
    if(userId){
      const user=await db.user.findUnique({where:{id:userId}});
      if(user&&user.role!=="ADMIN")return {user,actorRole:"ADMIN" as const,impersonating:true as const};
    }
    return null;
  }
  const token=jar.get(COOKIE)?.value;
  if(!token)return null;
  const session=await db.session.findUnique({where:{tokenHash:hashToken(token)},include:{user:true}});
  if(!session)return null;
  if(session.expiresAt<=new Date()){
    await db.session.delete({where:{id:session.id}}).catch(()=>{});
    return null;
  }
  return {user:session.user,actorRole:session.user.role,impersonating:false as const};
}

export async function getSessionUser(){return (await getSessionContext())?.user??null}

export async function isAdminImpersonating(){return (await getSessionContext())?.impersonating===true}

export async function destroySession(){
  const jar=await cookies();
  const token=jar.get(COOKIE)?.value;
  if(token)await db.session.deleteMany({where:{tokenHash:hashToken(token)}});
  jar.set(COOKIE,"",{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:0});
}

export async function destroyAllUserSessions(userId:string){
  await db.session.deleteMany({where:{userId}});
}

export async function cleanupExpiredSessions(){
  await db.session.deleteMany({where:{expiresAt:{lte:new Date()}}});
}
