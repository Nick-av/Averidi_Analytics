import{NextResponse}from"next/server";
import{createHash}from"crypto";
import{db}from"@/lib/db/prisma";
import{hashPassword,isValidPassword,sameOrigin,destroyAllUserSessions}from"@/lib/auth";

export async function POST(req:Request){
  try{
    if(!sameOrigin(req))return NextResponse.json({error:"Invalid request."},{status:403});
    const b=await req.json(),raw=String(b.token??""),password=String(b.password??"");
    if(!isValidPassword(password))return NextResponse.json({error:"Password must be 8–128 characters."},{status:400});
    if(raw.length<32)return NextResponse.json({error:"Reset link is invalid or expired."},{status:400});
    const hash=createHash("sha256").update(raw).digest("hex"),t=await db.passwordResetToken.findUnique({where:{tokenHash:hash}});
    if(!t||t.expiresAt<new Date())return NextResponse.json({error:"Reset link is invalid or expired."},{status:400});
    await db.user.update({where:{id:t.userId},data:{passwordHash:hashPassword(password)}});
    await db.auditLog.create({data:{userId:t.userId,actorRole:"CUSTOMER",action:"AUTH_PASSWORD_RESET"}}).catch(()=>{});
    await db.passwordResetToken.delete({where:{id:t.id}});
    await destroyAllUserSessions(t.userId);
    return NextResponse.json({ok:true});
  }catch{return NextResponse.json({error:"Unable to update password. Please request a new reset link."},{status:500})}
}