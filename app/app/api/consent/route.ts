import{NextResponse}from"next/server";import{db}from"@/lib/db/prisma";import{getSessionUser,consumeRateLimit,getClientIp,sameOrigin}from"@/lib/auth";
export async function POST(req:Request){
 if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
 const rate=await consumeRateLimit("consent:"+getClientIp(req),20);
 if(!rate.allowed)return NextResponse.json({error:"Too many requests. Try again later."},{status:429,headers:{"Retry-After":String(rate.retryAfter)}});
 try{
  const b=await req.json();
  const consentType=String(b.consentType??"").trim(),version=String(b.version??"1.0").trim();
  if(!consentType||consentType.length>100||version.length>50)return NextResponse.json({error:"Invalid consent."},{status:400});
  const u=await getSessionUser();
  await db.consentRecord.create({data:{userId:u?.id,email:u?.email,consentType,granted:Boolean(b.granted),version}});
  return NextResponse.json({ok:true});
 }catch{return NextResponse.json({error:"Unable to record consent."},{status:500})}
}