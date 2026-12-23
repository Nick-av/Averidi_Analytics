import {NextResponse} from "next/server";
import {getSessionUser,isAdminImpersonating,sameOrigin} from "@/lib/auth";
import {db} from "@/lib/db/prisma";
import {getAffiliateClickIdFromRequest} from "@/lib/affiliate/cookies";
import {activeAffiliateClick} from "@/lib/affiliate/referrals";
import {createDashboardAffiliateReferralToken} from "@/lib/affiliate/dashboard-integration";
export const runtime="nodejs";
export async function POST(req:Request){
 if(!sameOrigin(req))return NextResponse.json({error:"Invalid request origin."},{status:403});
 if(await isAdminImpersonating())return NextResponse.json({token:null},{headers:{"Cache-Control":"no-store"}});
 try{const user=await getSessionUser();const existing=user?await db.affiliateReferral.findUnique({where:{customerUserId:user.id},select:{clickId:true,attributedAt:true}}):null;
  const clickId=existing?.clickId??getAffiliateClickIdFromRequest(req);if(!clickId)return NextResponse.json({token:null},{headers:{"Cache-Control":"no-store"}});
  const issuedAt=existing?.attributedAt??new Date(),click=await activeAffiliateClick(clickId,issuedAt);if(!click)return NextResponse.json({token:null},{headers:{"Cache-Control":"no-store"}});
  return NextResponse.json({token:createDashboardAffiliateReferralToken(click.id,issuedAt,click.attributionExpiresAt)},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({token:null},{headers:{"Cache-Control":"no-store"}});}
}
