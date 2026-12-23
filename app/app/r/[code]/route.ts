import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { db } from "@/lib/db/prisma";
import { getSessionContext, consumeRateLimit, getClientIp } from "@/lib/auth";
import { AFFILIATE_REFERRAL_COOKIE, clearAffiliateReferralCookie, createAffiliateReferralCookieValue, getAffiliateClickIdFromRequest } from "@/lib/affiliate/cookies";
import { activeAffiliateClick, attachAffiliateReferral, hashAffiliateVisitorKey, reportAffiliateAssociationFailure } from "@/lib/affiliate/referrals";

export const dynamic = "force-dynamic";

function limited(value: string | null, max = 120) {
  return value ? value.trim().slice(0, max) || null : null;
}

export async function GET(req: Request, context: { params: Promise<{ code: string }> }) {
  const destination = new URL("/", req.url);
  const incoming = new URL(req.url);
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
    const value = limited(incoming.searchParams.get(key));
    if (value) destination.searchParams.set(key, value);
  }

  try {
    const clickLimit = await consumeRateLimit("affiliate:click:ip-hash:" + hashAffiliateVisitorKey(getClientIp(req)), 300, 60 * 60 * 1000);
    if (!clickLimit.allowed) return NextResponse.redirect(destination);
    const { code } = await context.params;
    const affiliate = await db.affiliate.findFirst({
      where: { referralCode: code.trim().toUpperCase(), status: "APPROVED" },
      select: { id: true, termsVersion: true },
    });
    if (!affiliate) return NextResponse.redirect(destination);

    const settings = await db.affiliateProgramSettings.findUnique({ where: { id: "default" } });
    if (!settings || affiliate.termsVersion !== settings.termsVersion || settings.attributionWindowDays < 1 || settings.attributionWindowDays > 365) {
      return NextResponse.redirect(destination);
    }

    const sessionContext = await getSessionContext();
    if (sessionContext?.impersonating) return NextResponse.redirect(destination);
    const user = sessionContext?.user ?? null;
    const now = new Date();
    const existingClickId = getAffiliateClickIdFromRequest(req);
    const existingClick = existingClickId ? await activeAffiliateClick(existingClickId, now) : null;
    const visitorKeyHash = existingClick?.visitorKeyHash ?? hashAffiliateVisitorKey(user?.id ?? randomBytes(32).toString("hex"));
    const expiresAt = new Date(now.getTime() + settings.attributionWindowDays * 24 * 60 * 60 * 1000);
    const referer = req.headers.get("referer");
    let referrerHost: string | null = null;
    if (referer) {
      try { referrerHost = new URL(referer).hostname.slice(0, 255); } catch { referrerHost = null; }
    }

    const click = await db.affiliateClick.create({
      data: {
        affiliateId: affiliate.id,
        visitorKeyHash,
        landingPath: "/",
        referrerHost,
        utmSource: limited(incoming.searchParams.get("utm_source")),
        utmMedium: limited(incoming.searchParams.get("utm_medium")),
        utmCampaign: limited(incoming.searchParams.get("utm_campaign")),
        clickedAt: now,
        attributionExpiresAt: expiresAt,
      },
      select: { id: true, attributionExpiresAt: true },
    });

    if (user) {
      const existingReferral = await db.affiliateReferral.findUnique({
        where: { customerUserId: user.id },
        select: { id: true },
      });
      const referralAssociation = existingReferral || await db.$transaction(async (tx) =>
        attachAffiliateReferral(tx, user.id, existingClick?.id ?? click.id, now),
      );
      if (referralAssociation) {
        const response = NextResponse.redirect(destination);
        clearAffiliateReferralCookie(response);
        return response;
      }
    } else if (!existingClick) {
      const response = NextResponse.redirect(destination);
      const value = createAffiliateReferralCookieValue(click.id, click.attributionExpiresAt);
      response.cookies.set(AFFILIATE_REFERRAL_COOKIE, value, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        expires: click.attributionExpiresAt,
      });
      return response;
    }
  } catch (error) {
    // Keep the visitor journey working, but make tracking failures visible to administrators.
    await reportAffiliateAssociationFailure({
      flow: "referral_click_tracking",
      error,
    });
  }

  return NextResponse.redirect(destination);
}
