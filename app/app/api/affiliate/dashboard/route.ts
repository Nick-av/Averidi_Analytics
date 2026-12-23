import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { isValidEmail, normalizeEmail, sameOrigin } from "@/lib/auth";
import { getAffiliateSession } from "@/lib/affiliate/auth";
import { getAffiliatePortalAccess } from "@/lib/affiliate/access";

export async function GET(req: Request) {
  const affiliateSession = await getAffiliateSession();
  if (!affiliateSession) return NextResponse.json({ error: "Affiliate sign-in required." }, { status: 401 });

  const affiliate = await db.affiliate.findUnique({ where: { id: affiliateSession.id }, select: { id: true, status: true } });
  if (!affiliate) return NextResponse.json({ error: "Affiliate account not found." }, { status: 404 });

  if (getAffiliatePortalAccess(affiliate.status) !== "FULL") return NextResponse.json({ error: "Affiliate programme features are available after approval." }, { status: 403 });

  const params = new URL(req.url).searchParams;
  const section = params.get("section");
  const cursor = params.get("cursor") || undefined;
  if (cursor && cursor.length > 128) return NextResponse.json({ error: "Invalid pagination cursor." }, { status: 400 });

  if (section === "commissions") {
    if (cursor && !(await db.affiliateCommission.findFirst({ where: { id: cursor, affiliateId: affiliate.id }, select: { id: true } }))) return NextResponse.json({ error: "Invalid commission history cursor." }, { status: 400 });
    const rows = await db.affiliateCommission.findMany({
      where: { affiliateId: affiliate.id },
      orderBy: [{ paidAt: "desc" }, { id: "desc" }],
      take: 51,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        adjustments: {
          where: { status: "POSTED" },
          select: { id: true, type: true, amountMinor: true, currency: true, currencyExponent: true, createdAt: true, reason: true },
        },
      },
    });
    const hasMore = rows.length > 50;
    const page = rows.slice(0, 50).map((commission) => {
      const adjustmentNet = commission.adjustments.reduce((sum, adjustment) => {
        const reversal = ["REFUND_REVERSAL", "CHARGEBACK_REVERSAL", "MANUAL_DEBIT"].includes(adjustment.type);
        return sum + (reversal ? -adjustment.amountMinor : adjustment.amountMinor);
      }, BigInt(0));
      return {
        id: commission.id,
        productType: commission.productType,
        status: commission.status,
        amountMinor: commission.commissionAmountMinor.toString(),
        currency: commission.currency,
        currencyExponent: commission.currencyExponent,
        paidAt: commission.paidAt.toISOString(),
        availableAt: commission.availableAt.toISOString(),
        adjustmentNetMinor: adjustmentNet.toString(),
        adjustments: commission.adjustments.map((adjustment) => ({ id: adjustment.id, type: adjustment.type, amountMinor: adjustment.amountMinor.toString(), currency: adjustment.currency, currencyExponent: adjustment.currencyExponent, createdAt: adjustment.createdAt.toISOString(), reason: adjustment.reason })),
      };
    });
    return NextResponse.json({ items: page, nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null }, { headers: { "Cache-Control": "private, no-store" } });
  }

  if (section === "payouts") {
    if (cursor && !(await db.affiliatePayout.findFirst({ where: { id: cursor, affiliateId: affiliate.id }, select: { id: true } }))) return NextResponse.json({ error: "Invalid payout history cursor." }, { status: 400 });
    const rows = await db.affiliatePayout.findMany({
      where: { affiliateId: affiliate.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 21,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true, periodStart: true, periodEnd: true, amountMinor: true,
        currency: true, currencyExponent: true, status: true, method: true,
        paypalTransactionId: true, paidAt: true, createdAt: true,
      },
    });
    const hasMore = rows.length > 20;
    const page = rows.slice(0, 20).map((payout) => ({
      ...payout,
      amountMinor: payout.amountMinor.toString(),
      periodStart: payout.periodStart.toISOString(),
      periodEnd: payout.periodEnd.toISOString(),
      paidAt: payout.paidAt?.toISOString() ?? null,
      createdAt: payout.createdAt.toISOString(),
    }));
    return NextResponse.json({ items: page, nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null }, { headers: { "Cache-Control": "private, no-store" } });
  }

  return NextResponse.json({ error: "Select a valid dashboard history section." }, { status: 400 });
}

export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request." }, { status: 403 });
  const affiliateSession = await getAffiliateSession();
  if (!affiliateSession) return NextResponse.json({ error: "Affiliate sign-in required to manage your account." }, { status: 401 });

  try {
    const body = await req.json();
    if (body && typeof body === "object" && !Array.isArray(body) && body.acceptCurrentTerms === true) {
      const affiliate = await db.affiliate.findUnique({ where: { id: affiliateSession.id }, select: { id: true, status: true } });
      if (!affiliate || affiliate.status === "REJECTED") return NextResponse.json({ error: "This affiliate account cannot accept updated program terms." }, { status: 403 });
      const settings = await db.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { termsVersion: true } });
      if (!settings?.termsVersion) return NextResponse.json({ error: "Current affiliate terms are unavailable." }, { status: 503 });
      const acceptedAt = new Date();
      await db.$transaction(async (tx) => {
        await tx.affiliateTermsAcceptance.upsert({
          where: { affiliateId_version: { affiliateId: affiliate.id, version: settings.termsVersion } },
          create: { affiliateId: affiliate.id, version: settings.termsVersion, acceptedAt, source: "AFFILIATE_DASHBOARD" },
          update: {},
        });
        await tx.affiliate.update({ where: { id: affiliate.id }, data: { termsVersion: settings.termsVersion, termsAcceptedAt: acceptedAt } });
      });
      return NextResponse.json({ ok: true, termsVersion: settings.termsVersion, termsAcceptedAt: acceptedAt.toISOString() }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.paypalEmail !== "string") {
      return NextResponse.json({ error: "Enter a valid PayPal email address." }, { status: 400 });
    }
    const paypalEmail = normalizeEmail(body.paypalEmail);
    if (!isValidEmail(paypalEmail) || paypalEmail.length > 254) {
      return NextResponse.json({ error: "Enter a valid PayPal email address." }, { status: 400 });
    }

    const affiliate = await db.affiliate.findUnique({
      where: { id: affiliateSession.id },
      select: { id: true, status: true },
    });
    if (!affiliate) return NextResponse.json({ error: "Affiliate account not found." }, { status: 404 });
    if (affiliate.status !== "APPROVED") return NextResponse.json({ error: "Payout details can be managed after approval." }, { status: 403 });

    await db.affiliate.update({
      where: { id: affiliate.id },
      data: { paypalEmail },
    });
    return NextResponse.json({ ok: true, paypalEmail }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to update your PayPal email. Please try again." }, { status: 400 });
  }
}
