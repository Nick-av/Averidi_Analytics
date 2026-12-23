import { randomBytes, randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../auth";
import { sendEmail } from "@/lib/notifications";

const adminActor = () => process.env.ADMIN_EMAIL?.trim().toLowerCase() || "admin-session";
const safeAffiliate = (row: any) => ({
  id: row.id, name: row.name, email: row.email, websiteUrl: row.websiteUrl,
  promotionChannels: row.promotionChannels, promotionPlan: row.promotionPlan,
  status: row.status, referralCode: row.referralCode, paypalEmail: row.paypalEmail,
  termsVersion: row.termsVersion, termsAcceptedAt: row.termsAcceptedAt, termsAcceptances: row.termsAcceptances,
  appliedAt: row.appliedAt, reviewedAt: row.reviewedAt, reviewedByAdminId: row.reviewedByAdminId,
  reviewNote: row.reviewNote, approvedAt: row.approvedAt, rejectedAt: row.rejectedAt, suspendedAt: row.suspendedAt,
  _count: row._count,
});

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const status = params.get("status");
  const where = status && ["PENDING","APPROVED","REJECTED","SUSPENDED"].includes(status) ? { status: status as any } : {};
  const [rows, settings, totals, commissions] = await Promise.all([
    db.affiliate.findMany({ where, orderBy: [{ status: "asc" }, { appliedAt: "desc" }], take: 200, include: { _count: { select: { clicks: true, referrals: true, dashboardReferrals: true, commissions: true, payouts: true } }, termsAcceptances: { orderBy: { acceptedAt: "desc" }, select: { version: true, acceptedAt: true, source: true } } } }),
    db.affiliateProgramSettings.findUnique({ where: { id: "default" } }),
    db.affiliateCommission.groupBy({ by: ["status", "currency", "currencyExponent"], _sum: { commissionAmountMinor: true }, _count: { _all: true } }),
    db.affiliateCommission.findMany({ orderBy: { paidAt: "desc" }, take: 100, include: { affiliate: { select: { id: true, name: true, email: true } }, adjustments: { where: { status: "POSTED" }, select: { type: true, amountMinor: true } } } }),
  ]);
  return NextResponse.json({ affiliates: rows.map(safeAffiliate), settings: settings ? { minimumPayoutAmountMinor: settings.minimumPayoutAmountMinor.toString(), minimumPayoutCurrency: settings.minimumPayoutCurrency, minimumPayoutCurrencyExponent: settings.minimumPayoutCurrencyExponent } : null, commissionTotals: totals.map(x => ({ status: x.status, currency: x.currency, currencyExponent: x.currencyExponent, amountMinor: (x._sum.commissionAmountMinor ?? BigInt(0)).toString(), count: x._count._all })), commissions: commissions.map(x => ({ id:x.id, affiliate:x.affiliate, productType:x.productType, dashboardSubscriptionId:x.dashboardSubscriptionId, dashboardWorkspaceId:x.dashboardWorkspaceId, status:x.status, amountMinor:x.commissionAmountMinor.toString(), currency:x.currency, currencyExponent:x.currencyExponent, paidAt:x.paidAt, adjustments:x.adjustments.map(a=>({type:a.type,amountMinor:a.amountMinor.toString()})) })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  if (body.action === "MANUAL_ADJUSTMENT") {
    const commissionId = typeof body.commissionId === "string" ? body.commissionId : "";
    const type = body.type === "MANUAL_CREDIT" ? "MANUAL_CREDIT" : body.type === "MANUAL_DEBIT" ? "MANUAL_DEBIT" : null;
    const amountText = typeof body.amountMinor === "string" ? body.amountMinor : "";
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0,2000) : "";
    if (!commissionId || !type || !/^\d+$/.test(amountText) || BigInt(amountText) <= BigInt(0) || !reason) return NextResponse.json({error:"Commission, adjustment type, positive minor-unit amount and reason are required."},{status:400});
    try {
      const adjustment = await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "AffiliateCommission" WHERE "id" = ${commissionId} FOR UPDATE`;
        const commission = await tx.affiliateCommission.findUnique({where:{id:commissionId},include:{adjustments:{where:{status:"POSTED"},select:{type:true,amountMinor:true}}}});
        if (!commission) throw new Error("Commission not found.");
        if (commission.status === "PAID" || commission.status === "ON_HOLD") throw new Error("Paid or held commissions cannot receive manual adjustments.");
        const amount = BigInt(amountText);
        if (type === "MANUAL_DEBIT") {
          const net = commission.adjustments.reduce((sum,a)=>sum+(["REFUND_REVERSAL","CHARGEBACK_REVERSAL","MANUAL_DEBIT"].includes(a.type)?-a.amountMinor:a.amountMinor),commission.commissionAmountMinor);
          if (amount > net) throw new Error("Manual debit cannot exceed the commission's remaining unadjusted balance.");
        }
        return tx.affiliateCommissionAdjustment.create({data:{
          affiliateId:commission.affiliateId,commissionId:commission.id,type,amountMinor:amount,
          currency:commission.currency,currencyExponent:commission.currencyExponent,
          idempotencyKey:"admin-adjustment:"+randomUUID(),reason,status:"POSTED",postedAt:new Date(),createdByAdminId:adminActor(),
        }});
      });
      return NextResponse.json({ok:true,adjustment:{id:adjustment.id,type:adjustment.type,amountMinor:adjustment.amountMinor.toString(),currency:adjustment.currency}});
    } catch(error) { return NextResponse.json({error:error instanceof Error?error.message:"Unable to record adjustment."},{status:409}); }
  }

  const id = typeof body.id === "string" ? body.id : "";
  const action = body.action;
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 2000) : "";
  if (!id) return NextResponse.json({ error: "Affiliate ID is required." }, { status: 400 });
  const affiliate = await db.affiliate.findUnique({ where: { id } });
  if (!affiliate) return NextResponse.json({ error: "Affiliate not found." }, { status: 404 });
  const actor = adminActor();
  const now = new Date();

  if (action === "APPROVE") {
    if (affiliate.status !== "PENDING" && affiliate.status !== "SUSPENDED") return NextResponse.json({ error: "Only pending or suspended applications can be approved." }, { status: 409 });
    if (!affiliate.passwordHash || !affiliate.activatedAt) {
      return NextResponse.json({ error: "This application does not have a verified affiliate sign-in account. The applicant must complete email verification before approval." }, { status: 409 });
    }
    const currentTerms = await db.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { termsVersion: true } });
    if (!affiliate.termsAcceptedAt || !affiliate.termsVersion || !currentTerms || affiliate.termsVersion !== currentTerms.termsVersion) {
      return NextResponse.json({ error: "The applicant must accept the current affiliate program terms before approval." }, { status: 409 });
    }
    const code = affiliate.referralCode || ("AV" + randomBytes(6).toString("hex").toUpperCase());
    const changed = await db.affiliate.updateMany({ where: { id, status: affiliate.status }, data: { status: "APPROVED", referralCode: code, reviewedAt: now, reviewedByAdminId: actor, reviewNote: note || null, approvedAt: now, rejectedAt: null, suspendedAt: null } });
    if (!changed.count) return NextResponse.json({ error: "Affiliate status changed. Refresh before continuing." }, { status: 409 });
    const updated = await db.affiliate.findUnique({ where: { id } });
    if (!updated) return NextResponse.json({ error: "Affiliate not found." }, { status: 404 });
    await sendEmail(updated.email, "Your Averidi affiliate application was approved", [
      "Hello " + updated.name + ",", "",
      "Your Averidi Affiliate Program application has been approved.",
      "Your referral link is now active: " + (process.env.NEXT_PUBLIC_URL || "https://www.averidi.com") + "/r/" + updated.referralCode,
      "Sign in to your affiliate account at " + (process.env.NEXT_PUBLIC_URL || "https://www.averidi.com") + "/affiliate/login using the password you created during email verification.",
      "", "For questions, contact support@averidi.com.",
    ].join("\n"), "affiliate-status-approved:" + updated.id + ":" + updated.approvedAt?.toISOString());
    return NextResponse.json({ ok: true, affiliate: safeAffiliate({ ...updated, _count: {} }) });
  }
  if (action === "REJECT") {
    if (affiliate.status !== "PENDING") return NextResponse.json({ error: "Only pending applications can be rejected." }, { status: 409 });
    if (!note) return NextResponse.json({ error: "A rejection reason is required." }, { status: 400 });
    const changed = await db.affiliate.updateMany({ where: { id, status: "PENDING" }, data: { status: "REJECTED", reviewedAt: now, reviewedByAdminId: actor, reviewNote: note, rejectedAt: now } });
    if (!changed.count) return NextResponse.json({ error: "Affiliate status changed. Refresh before continuing." }, { status: 409 });
    const updated = await db.affiliate.findUnique({ where: { id } });
    if (!updated) return NextResponse.json({ error: "Affiliate not found." }, { status: 404 });
    await sendEmail(updated.email, "Update on your Averidi affiliate application", [
      "Hello " + updated.name + ",", "",
      "Thank you for applying to the Averidi Affiliate Program. After reviewing your application, we are unable to approve it at this time.",
      "Review note: " + note,
      "", "If you have questions, contact support@averidi.com.",
    ].join("\n"), "affiliate-status-rejected:" + updated.id + ":" + updated.reviewedAt?.toISOString());
    return NextResponse.json({ ok: true, affiliate: safeAffiliate({ ...updated, _count: {} }) });
  }
  if (action === "SUSPEND" || action === "REINSTATE") {
    if (action === "SUSPEND" && affiliate.status !== "APPROVED") return NextResponse.json({ error: "Only approved affiliates can be suspended." }, { status: 409 });
    if (action === "REINSTATE" && affiliate.status !== "SUSPENDED") return NextResponse.json({ error: "Only suspended affiliates can be reinstated." }, { status: 409 });
    if (action === "SUSPEND" && !note) return NextResponse.json({ error: "A suspension reason is required." }, { status: 400 });
    if (action === "REINSTATE") {
      const currentTerms = await db.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { termsVersion: true } });
      if (!currentTerms || affiliate.termsVersion !== currentTerms.termsVersion) {
        return NextResponse.json({ error: "The affiliate must accept the current program terms before reinstatement." }, { status: 409 });
      }
    }
    const updated = await db.$transaction(async (tx) => {
      const expectedStatus = action === "SUSPEND" ? "APPROVED" : "SUSPENDED";
      const changed = await tx.affiliate.updateMany({
        where: { id, status: expectedStatus },
        data: { status: action === "SUSPEND" ? "SUSPENDED" : "APPROVED", reviewedAt: now, reviewedByAdminId: actor, reviewNote: note || affiliate.reviewNote, suspendedAt: action === "SUSPEND" ? now : null, approvedAt: action === "REINSTATE" ? now : affiliate.approvedAt },
      });
      if (!changed.count) return null;
      if (action === "SUSPEND") {
        await tx.affiliateSession.deleteMany({ where: { affiliateId: id } });
      }
      return tx.affiliate.findUnique({ where: { id } });
    });
    if (!updated) return NextResponse.json({ error: "Affiliate status changed. Refresh before continuing." }, { status: 409 });
    await sendEmail(updated.email, action === "SUSPEND" ? "Your Averidi affiliate account has been suspended" : "Your Averidi affiliate account has been reinstated", [
      "Hello " + updated.name + ",", "",
      action === "SUSPEND"
        ? "Your Averidi affiliate account has been suspended. Your referral link is no longer eligible to create new referrals."
        : "Your Averidi affiliate account has been reinstated. Your referral link is active again.",
      note ? "Administrative note: " + note : "",
      "", "For questions, contact support@averidi.com.",
    ].filter(Boolean).join("\n"), "affiliate-status-" + action.toLowerCase() + ":" + updated.id + ":" + updated.reviewedAt?.toISOString());
    return NextResponse.json({ ok: true, affiliate: safeAffiliate({ ...updated, _count: {} }) });
  }
  return NextResponse.json({ error: "Unsupported affiliate action." }, { status: 400 });
}
