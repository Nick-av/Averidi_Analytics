import{NextResponse}from"next/server";
import{createHash,randomBytes}from"crypto";
import{db}from"@/lib/db/prisma";
import{sendEmail}from"@/lib/notifications";
import{normalizeEmail,isValidEmail,consumeRateLimit,getClientIp,sameOrigin}from"@/lib/auth";
import{emailConfigReady}from"@/lib/server-secrets";

export async function POST(req:Request){
 try{
  if(!sameOrigin(req))return NextResponse.json({error:"Invalid request."},{status:403});
    if(process.env.NODE_ENV==="production"&&!emailConfigReady())return NextResponse.json({error:"Account email delivery is unavailable."},{status:503});
  const b=await req.json(),email=normalizeEmail(b.email);
  if(!isValidEmail(email))return NextResponse.json({ok:true});
  const limit=await consumeRateLimit("verify-resend:ip:"+getClientIp(req),5,60*60*1000);
  const accountLimit=await consumeRateLimit("verify-resend:account:"+email,3,60*60*1000);
  if(!limit.allowed||!accountLimit.allowed)return NextResponse.json({ok:true});
  const user=await db.user.findUnique({where:{email}});
  if(user&&!user.emailVerifiedAt&&user.passwordHash){
   await db.verificationToken.deleteMany({where:{userId:user.id}});
   const raw=randomBytes(32).toString("hex");
   await db.verificationToken.create({data:{userId:user.id,tokenHash:createHash("sha256").update(raw).digest("hex"),expiresAt:new Date(Date.now()+86400000)}});
   const url=(process.env.NEXT_PUBLIC_URL??new URL(req.url).origin)+"/account/verify?token="+encodeURIComponent(raw);
   const sent=await sendEmail(user.email,"Verify your account","Verify your account: "+url);
   if(process.env.NODE_ENV==="production"&&!sent)await db.verificationToken.deleteMany({where:{userId:user.id}});
  }
  return NextResponse.json({ok:true});
 }catch{return NextResponse.json({ok:true})}
}
