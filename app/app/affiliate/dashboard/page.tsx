import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAffiliateSession } from "@/lib/affiliate/auth";
import { getAffiliatePortalAccess } from "@/lib/affiliate/access";
import { db } from "@/lib/db/prisma";
import { BRAND } from "@/lib/brand";
import AffiliateDashboard from "./AffiliateDashboard";
import AffiliateStatusPanel from "./AffiliateStatusPanel";

export const metadata: Metadata = {
  title: "Affiliate Dashboard",
  description: "View your Averidi affiliate referrals, commissions, and payouts.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AffiliateDashboardPage() {
  const affiliateSession = await getAffiliateSession();
  if (!affiliateSession) redirect("/affiliate/login");

  const affiliate = await db.affiliate.findUnique({
    where: { id: affiliateSession.id },
    select: { id: true, name: true, status: true, referralCode: true, paypalEmail: true, termsVersion: true, reviewNote: true },
  });

  if (!affiliate) {
    return (
      <main className="portal-shell">
        <div className="portal-auth">
          <p className="eyebrow">AFFILIATE PARTNER PORTAL</p>
          <h1>Your affiliate account</h1>
          <p>No affiliate application is linked to this account. If you applied using another email address, contact <a href="mailto:support@averidi.com">support@averidi.com</a>.</p>
          <div className="cta-row"><Link className="button" href="/affiliate/apply">Apply to the affiliate program</Link><Link className="button secondary" href="/affiliate">Return to the affiliate program</Link></div>
        </div>
      </main>
    );
  }

  if (getAffiliatePortalAccess(affiliate.status) !== "FULL") {
    const currentTerms = await db.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { termsVersion: true } });
    return <AffiliateStatusPanel
      name={affiliate.name}
      status={affiliate.status}
      reviewNote={affiliate.reviewNote}
      termsVersion={affiliate.termsVersion}
      currentTermsVersion={currentTerms?.termsVersion ?? affiliate.termsVersion ?? "2"}
    />;
  }

  const programSettings = await db.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { termsVersion: true } });

  const [clicks, websiteReferrals, convertedWebsiteReferrals, dashboardReferrals, convertedDashboardReferrals, commissionGroups, adjustmentGroups, recentCommissions, payoutSettings, payouts] = await Promise.all([
    db.affiliateClick.count({ where: { affiliateId: affiliate.id } }),
    db.affiliateReferral.count({ where: { affiliateId: affiliate.id, status: "ACTIVE" } }),
    db.affiliateReferral.count({ where: { affiliateId: affiliate.id, status: "ACTIVE", commissions: { some: {} } } }),
    db.affiliateDashboardReferral.count({ where: { affiliateId: affiliate.id, status: "ACTIVE" } }),
    db.affiliateDashboardReferral.count({ where: { affiliateId: affiliate.id, status: "ACTIVE", commissions: { some: {} } } }),
    db.affiliateCommission.groupBy({
      by: ["productType", "currency", "currencyExponent", "status"],
      where: { affiliateId: affiliate.id },
      _sum: { commissionAmountMinor: true },
    }),
    db.affiliateCommissionAdjustment.groupBy({
      by: ["currency", "currencyExponent", "type"],
      where: { affiliateId: affiliate.id, status: "POSTED" },
      _sum: { amountMinor: true },
    }),
    db.affiliateCommission.findMany({
      where: { affiliateId: affiliate.id },
      orderBy: [{ paidAt: "desc" }, { id: "desc" }],
      take: 51,
      include: {
        adjustments: {
          where: { status: "POSTED" },
          select: { id: true, type: true, amountMinor: true, currency: true, currencyExponent: true, createdAt: true, reason: true },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        },
      },
    }),
    db.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { minimumPayoutAmountMinor: true, minimumPayoutCurrency: true, minimumPayoutCurrencyExponent: true } }),
    db.affiliatePayout.findMany({
      where: { affiliateId: affiliate.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 21,
      select: {
        id: true, periodStart: true, periodEnd: true, amountMinor: true,
        currency: true, currencyExponent: true, status: true, method: true,
        paypalTransactionId: true, paidAt: true, createdAt: true,
      },
    }),
  ]);

  const referrals = websiteReferrals;
  const convertedReferrals = convertedWebsiteReferrals;
  const totalsByCurrency = new Map<string, { currency: string; exponent: number; pending: bigint; available: bigint; paid: bigint; adjusted: bigint }>();
  const productTotals = new Map<string, { productType: string; currency: string; exponent: number; pending: bigint; available: bigint; paid: bigint }>();
  for (const group of commissionGroups) {
    const currencyKey = group.currency + ":" + group.currencyExponent;
    const productKey = group.productType + ":" + currencyKey;
    const productRow = productTotals.get(productKey) ?? { productType: group.productType, currency: group.currency, exponent: group.currencyExponent, pending: BigInt(0), available: BigInt(0), paid: BigInt(0) };
    const row = totalsByCurrency.get(currencyKey) ?? {
      currency: group.currency, exponent: group.currencyExponent, pending: BigInt(0), available: BigInt(0), paid: BigInt(0), adjusted: BigInt(0),
    };
    const amount = group._sum.commissionAmountMinor ?? BigInt(0);
    if (group.status === "PENDING" || group.status === "ON_HOLD") { row.pending += amount; productRow.pending += amount; }
    if (group.status === "AVAILABLE") { row.available += amount; productRow.available += amount; }
    if (group.status === "PAID") { row.paid += amount; productRow.paid += amount; }
    totalsByCurrency.set(currencyKey, row);
    productTotals.set(productKey, productRow);
  }
  for (const group of adjustmentGroups) {
    const currencyKey = group.currency + ":" + group.currencyExponent;
    const row = totalsByCurrency.get(currencyKey);
    if (!row) continue;
    const amount = group._sum.amountMinor ?? BigInt(0);
    const reversal = ["REFUND_REVERSAL", "CHARGEBACK_REVERSAL", "MANUAL_DEBIT"].includes(group.type);
    row.adjusted += reversal ? -amount : amount;
  }

  const commissionPage = recentCommissions.slice(0, 50);
  const payoutPage = payouts.slice(0, 20);
  const commissions = commissionPage.map((commission) => {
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

  return (
    <main className="portal-shell">
      <div className="portal-welcome">
        <div><p className="eyebrow">AFFILIATE PARTNER PORTAL</p><h1>Welcome, {affiliate.name}.</h1><p>Track referral activity, commissions, and payout records.</p></div>
        <Link className="button secondary" href="/affiliate">Program information</Link>
      </div>
      <AffiliateDashboard
        affiliate={{
          status: affiliate.status,
          termsVersion: affiliate.termsVersion,
          currentTermsVersion: programSettings?.termsVersion ?? affiliate.termsVersion ?? "1",
          referralCode: affiliate.referralCode,
          paypalEmail: affiliate.paypalEmail,
          referralLink: affiliate.referralCode && affiliate.termsVersion === (programSettings?.termsVersion ?? affiliate.termsVersion) ? BRAND.siteUrl.replace(/\/$/, "") + "/r/" + affiliate.referralCode : null,
          clicks,
          referrals,
          convertedReferrals,
          dashboardReferrals,
          convertedDashboardReferrals,
          minimumPayout: payoutSettings ? { amountMinor: payoutSettings.minimumPayoutAmountMinor.toString(), currency: payoutSettings.minimumPayoutCurrency, exponent: payoutSettings.minimumPayoutCurrencyExponent } : null,
          productBreakdown: [...productTotals.values()].map((row) => ({ productType: row.productType, currency: row.currency, exponent: row.exponent, pending: row.pending.toString(), available: row.available.toString(), paid: row.paid.toString() })),
          totals: [...totalsByCurrency.values()].map((row) => ({
            currency: row.currency,
            exponent: row.exponent,
            pending: row.pending.toString(),
            available: row.available.toString(),
            paid: row.paid.toString(),
            adjusted: row.adjusted.toString(),
          })),
          commissions,
          commissionNextCursor: recentCommissions.length > 50 ? commissionPage[commissionPage.length - 1]?.id ?? null : null,
          payouts: payoutPage.map((payout) => ({
            ...payout,
            amountMinor: payout.amountMinor.toString(),
            periodStart: payout.periodStart.toISOString(),
            periodEnd: payout.periodEnd.toISOString(),
            paidAt: payout.paidAt?.toISOString() ?? null,
            createdAt: payout.createdAt.toISOString(),
          })),
          payoutNextCursor: payouts.length > 20 ? payoutPage[payoutPage.length - 1]?.id ?? null : null,
        }}
      />
    </main>
  );
}
