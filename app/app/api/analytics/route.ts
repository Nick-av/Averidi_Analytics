import{NextResponse}from"next/server";import{getSessionUser,consumeRateLimit,getClientIp,sameOrigin}from"@/lib/auth";import{recordAnalyticsEvent}from"@/lib/analytics";import{ATTRIBUTION_COOKIE,encodeAttribution,sanitizeAttribution}from"@/lib/acquisition-attribution";
const allowedEvents=new Set(["PAGE_VIEW","WEB_VITAL","INSIGHT_SERVICE_CTA_CLICK","INSIGHT_RELATED_CLICK","INSIGHT_ASIDE_CTA_CLICK","INSIGHT_START_CTA_CLICK","ANALYST_PUBLIC_CTA_CLICK","SERVICE_CTA_CLICK","START_CTA_CLICK"]);
export async function POST(req:Request){
 if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
 const rate=await consumeRateLimit("analytics:"+getClientIp(req),240);
 if(!rate.allowed)return NextResponse.json({error:"Too many requests. Try again later."},{status:429,headers:{"Retry-After":String(rate.retryAfter)}});
 try{
  const b=await req.json();
  const event=String(b.event??"").trim();
  if(!allowedEvents.has(event))return NextResponse.json({error:"Invalid event."},{status:400});
  const metadata=JSON.stringify(b.metadata??{});
  if(metadata.length>10000)return NextResponse.json({error:"Invalid metadata."},{status:400});
  const u=await getSessionUser();
  const path=String(b.path??"").slice(0,500)||null;
  await recordAnalyticsEvent({event,path,metadata:b.metadata??{},userId:u?.id});
  const response=NextResponse.json({ok:true});
  if(event==="PAGE_VIEW"&&!req.headers.get("cookie")?.includes(ATTRIBUTION_COOKIE+"="))response.cookies.set(ATTRIBUTION_COOKIE,encodeAttribution(sanitizeAttribution(b.metadata,path||"/")),{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:60*60*24*90});
  return response;
 }catch{return NextResponse.json({error:"Unable to record event."},{status:500})}
}
