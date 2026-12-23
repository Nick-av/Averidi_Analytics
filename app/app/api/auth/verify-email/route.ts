import{NextResponse}from"next/server";
import{createHash,randomBytes}from"crypto";
import{db}from"@/lib/db/prisma";
import{sendEmail}from"@/lib/notifications";
import{normalizeEmail,isValidEmail,consumeRateLimit,getClientIp,sameOrigin}from"@/lib/auth";

export async function POST(req:Request){
  try{
    if(!sameOrigin(req))return NextResponse.json({error:"Invalid request."},{status:403});
    const b=await req.json(),email=normalizeEmail(b.email);
    if(!isValidEmail(email))return NextResponse.json({ok:true});
    const limit=await consumeRateLimit("verify:ip:"+getClientIp(req),5,60*60*1000);
    const accountLimit=await consumeRateLimit("verify:account:"+email,3,60*60*1000);
    if(!limit.allowed||!accountLimit.allowed)return NextResponse.json({ok:true});
    const u=await db.user.findUnique({where:{email}});
    if(u&&!u.emailVerifiedAt){
      const raw=randomBytes(32).toString("hex"),hash=createHash("sha256").update(raw).digest("hex");
      await db.verificationToken.deleteMany({where:{userId:u.id}});
      await db.verificationToken.create({data:{userId:u.id,tokenHash:hash,expiresAt:new Date(Date.now()+86400000)}});
      const url=(process.env.NEXT_PUBLIC_URL??new URL(req.url).origin)+"/account/verify?token="+encodeURIComponent(raw);
      await sendEmail(email,"Verify your account","Verify your account: "+url);
    }
    return NextResponse.json({ok:true});
  }catch{return NextResponse.json({ok:true})}
}