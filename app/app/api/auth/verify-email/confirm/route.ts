import{NextResponse}from"next/server";
import{createHash}from"crypto";
import{db}from"@/lib/db/prisma";
import{sameOrigin}from"@/lib/auth";

export async function POST(req:Request){
  try{
    if(!sameOrigin(req))return NextResponse.json({error:"Invalid request."},{status:403});
    const b=await req.json(),raw=String(b.token??"");
    if(raw.length<32)return NextResponse.json({error:"Verification link is invalid or expired."},{status:400});
    const hash=createHash("sha256").update(raw).digest("hex");
    const t=await db.verificationToken.findUnique({where:{tokenHash:hash}});
    if(!t||t.expiresAt<new Date())return NextResponse.json({error:"Verification link is invalid or expired."},{status:400});
    await db.user.update({where:{id:t.userId},data:{emailVerifiedAt:new Date()}});
    await db.auditLog.create({data:{userId:t.userId,actorRole:"CUSTOMER",action:"AUTH_EMAIL_VERIFIED"}}).catch(()=>{});
    await db.verificationToken.delete({where:{id:t.id}});
    return NextResponse.json({ok:true});
  }catch{return NextResponse.json({error:"Unable to verify email. Please request a new verification link."},{status:500})}
}