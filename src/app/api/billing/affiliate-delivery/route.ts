import {timingSafeEqual} from "node:crypto";
import {NextResponse} from "next/server";
import {deliverPendingDashboardAffiliateDeliveries} from "../../../../features/affiliate/attribution";
export const runtime="nodejs";
export async function POST(request:Request){
 const secret=process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET?.trim()??"",supplied=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"")??"";
 if(secret.length<32||supplied.length!==secret.length||!timingSafeEqual(Buffer.from(secret),Buffer.from(supplied)))return NextResponse.json({error:"Unauthorized."},{status:401,headers:{"Cache-Control":"no-store"}});
 try{return NextResponse.json(await deliverPendingDashboardAffiliateDeliveries(100),{headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({error:"Affiliate delivery is not configured."},{status:503,headers:{"Cache-Control":"no-store"}});}
}
