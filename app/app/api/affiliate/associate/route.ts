import { NextResponse } from "next/server";
import { getSessionUser, isAdminImpersonating, sameOrigin } from "@/lib/auth";
import { db } from "@/lib/db/prisma";
import { attachAffiliateReferral, runAffiliateAssociationSafely } from "@/lib/affiliate/referrals";
import { clearAffiliateReferralCookie, getAffiliateClickIdFromRequest } from "@/lib/affiliate/cookies";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const [user, impersonating] = await Promise.all([getSessionUser(), isAdminImpersonating()]);
  const clickId = getAffiliateClickIdFromRequest(req);
  if (!user || impersonating || !clickId) return new NextResponse(null, { status: 204 });

  const referral = await runAffiliateAssociationSafely(
    { flow: "authenticated_customer_referral_association", userId: user.id, clickId },
    () => db.$transaction((tx) => attachAffiliateReferral(tx, user.id, clickId)),
  );
  const response = new NextResponse(null, { status: 204 });
  if (referral) clearAffiliateReferralCookie(response);
  return response;
}
