import { sameOrigin } from "@/lib/auth";
import{NextResponse}from"next/server";import{db}from"@/lib/db/prisma";import{isAdmin}from"../auth";
export async function GET(req:Request){if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});const rows=await db.quote.findMany({include:{user:true,service:true,lead:true},orderBy:{createdAt:"desc"},take:100});return NextResponse.json(rows.map(({user,...quote})=>({...quote,user:user?((({passwordHash:_passwordHash,...safeUser})=>safeUser)(user)):null})));}
export async function POST(req:Request){
 if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });if(!isAdmin(req))return NextResponse.json({error:"Unauthorized."},{status:401});const b=await req.json();if(b.affiliateProductType!==undefined&&b.affiliateProductType!==null&&b.affiliateProductType!=="CUSTOM_DASHBOARD")return NextResponse.json({error:"Invalid affiliate product classification."},{status:400});const affiliateProductType=b.affiliateProductType==="CUSTOM_DASHBOARD"?"CUSTOM_DASHBOARD":null;const last=await db.quote.findFirst({orderBy:{number:"desc"},select:{number:true}});const q=await db.quote.create({data:{number:(last?.number??0)+1,userId:b.userId||null,leadId:b.leadId||null,serviceId:b.serviceId||null,title:String(b.title??"Custom analytics project"),description:String(b.description??""),amount:Number(b.amount),currency:String(b.currency??"USD"),affiliateProductType,status:"SENT",validUntil:b.validUntil?new Date(b.validUntil):null}});return NextResponse.json(q)}


export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const body = await req.json();
    const quoteId = typeof body.quoteId === "string" ? body.quoteId.trim() : "";
    const affiliateProductType = body.affiliateProductType;
    if (!quoteId || (affiliateProductType !== null && affiliateProductType !== "CUSTOM_DASHBOARD")) {
      return NextResponse.json({ error: "A quote and valid affiliate classification are required." }, { status: 400 });
    }

    const quote = await db.quote.findUnique({
      where: { id: quoteId },
      select: { id: true, status: true },
    });
    if (!quote) return NextResponse.json({ error: "Quote not found." }, { status: 404 });
    if (!["DRAFT", "SENT"].includes(quote.status)) {
      return NextResponse.json({ error: "Affiliate classification can only be changed before quote acceptance." }, { status: 409 });
    }

    const updated = await db.quote.update({
      where: { id: quoteId },
      data: { affiliateProductType },
      select: { id: true, affiliateProductType: true, status: true },
    });
    return NextResponse.json({ ok: true, quote: updated });
  } catch {
    return NextResponse.json({ error: "Unable to update quote classification." }, { status: 400 });
  }
}
