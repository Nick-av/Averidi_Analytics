import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../auth";
import { sendEmail } from "@/lib/notifications";

const actor = () => process.env.ADMIN_EMAIL?.trim().toLowerCase() || "admin-session";
const validDate = (v: unknown) => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const date = new Date(v + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === v;
};
function formatMinor(amount: bigint, currency: string, exponent: number) {
  const divisor = BigInt(10) ** BigInt(exponent);
  const whole = amount / divisor;
  const fraction = amount % divisor;
  return currency + " " + whole.toString() + (exponent ? "." + fraction.toString().padStart(exponent, "0") : "");
}

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const rows = await db.affiliatePayout.findMany({
    orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }],
    take: 200,
    include: { affiliate: { select: { id: true, name: true, email: true, paypalEmail: true, status: true } }, items: { include: { commission: { select: { id: true, paidAt: true, productType: true, status: true } } } } },
  });
  return NextResponse.json(rows.map(p => ({
    id:p.id, affiliate:p.affiliate, periodStart:p.periodStart, periodEnd:p.periodEnd,
    amountMinor:p.amountMinor.toString(), currency:p.currency, currencyExponent:p.currencyExponent,
    status:p.status, method:p.method, paypalRecipient:p.paypalRecipient,
    paypalTransactionId:p.paypalTransactionId, preparedAt:p.preparedAt, preparedByAdminId:p.preparedByAdminId,
    paidAt:p.paidAt, confirmedByAdminId:p.confirmedByAdminId, failureReason:p.failureReason, notes:p.notes,
    items:p.items.map(i=>({id:i.id,commissionId:i.commissionId,commissionAmountMinor:i.commissionAmountMinor.toString(),adjustmentOffsetMinor:i.adjustmentOffsetMinor.toString(),adjustmentCreditMinor:i.adjustmentCreditMinor.toString(),payoutAmountMinor:i.payoutAmountMinor.toString(),paidAt:i.commission.paidAt,productType:i.commission.productType,status:i.commission.status})),
  })), { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const action = body.action;
  const adminId = actor();

  if (action === "PREPARE") {
    if (!validDate(body.periodStart) || !validDate(body.periodEnd)) return NextResponse.json({ error: "Provide valid inclusive start and exclusive end dates." }, { status: 400 });
    const start = new Date(body.periodStart + "T00:00:00.000Z");
    const end = new Date(body.periodEnd + "T00:00:00.000Z");
    if (end <= start) return NextResponse.json({ error: "Payout period end must be after its start." }, { status: 400 });
    const settings = await db.affiliateProgramSettings.findUnique({ where: { id: "default" } });
    if (!settings) return NextResponse.json({ error: "Affiliate payout settings are missing." }, { status: 503 });
    const currency = settings.minimumPayoutCurrency.toUpperCase();
    const eligible = await db.affiliateCommission.findMany({
      where: { status: "AVAILABLE", currency, paidAt: { gte: start, lt: end }, payoutItem: null, affiliate: { paypalEmail: { not: null } } },
      include: { adjustments: { where: { status: "POSTED" }, select: { type: true, amountMinor: true } }, affiliate: { select: { id: true, paypalEmail: true } } },
      orderBy: [{ affiliateId: "asc" }, { paidAt: "asc" }, { id: "asc" }],
    });
    const grouped = new Map<string, typeof eligible>();
    for (const commission of eligible) grouped.set(commission.affiliateId, [...(grouped.get(commission.affiliateId) ?? []), commission]);
    const created: string[] = [];
    const skipped: Array<{ affiliateId: string; reason: string }> = [];
    for (const [affiliateId, commissions] of grouped) {
      const netItems = commissions.map(c => {
        const offset = c.adjustments.reduce((sum,a) => sum + (["REFUND_REVERSAL","CHARGEBACK_REVERSAL","MANUAL_DEBIT"].includes(a.type) ? a.amountMinor : BigInt(0)), BigInt(0));
        const credit = c.adjustments.reduce((sum,a) => sum + (["DISPUTE_RELEASE","MANUAL_CREDIT"].includes(a.type) ? a.amountMinor : BigInt(0)), BigInt(0));
        const net = c.commissionAmountMinor - offset + credit;
        return { c, offset, credit, net };
      }).filter(x => x.net > BigInt(0));
      const total = netItems.reduce((sum,x)=>sum+x.net,BigInt(0));
      if (netItems.some(x => x.c.currencyExponent !== settings.minimumPayoutCurrencyExponent)) { skipped.push({affiliateId,reason:"Currency precision differs from the configured payout threshold. Manual review is required."}); continue; }
      if (total < settings.minimumPayoutAmountMinor) { skipped.push({affiliateId,reason:"Below the configured minimum payout threshold."}); continue; }
      const recipient = commissions[0]?.affiliate.paypalEmail;
      if (!recipient) { skipped.push({affiliateId,reason:"PayPal recipient email is missing."}); continue; }
      try {
        const payout = await db.$transaction(async tx => {
          const existing = await tx.affiliatePayout.findFirst({ where: { affiliateId, periodStart:start, periodEnd:end, currency } });
          if (existing && existing.status !== "CANCELLED") return existing;
          const fresh = await tx.affiliateCommission.findMany({ where: { id: { in: netItems.map(x=>x.c.id) }, status:"AVAILABLE", payoutItem:null }, select:{id:true} });
          if (fresh.length !== netItems.length) throw new Error("Commission allocation changed while preparing payout. Refresh and retry.");
          const payoutData = {
            amountMinor:total, currencyExponent:settings.minimumPayoutCurrencyExponent,
            method:"PAYPAL" as const, status:"DRAFT" as const, paypalRecipient:recipient,
            preparedAt:new Date(), preparedByAdminId:adminId, failureReason:null,
            items:{create:netItems.map(x=>({ commissionId:x.c.id, commissionAmountMinor:x.c.commissionAmountMinor, adjustmentOffsetMinor:x.offset, adjustmentCreditMinor:x.credit, payoutAmountMinor:x.net, commissionCurrency:x.c.currency, commissionCurrencyExponent:x.c.currencyExponent }))},
          };
          if (existing) {
            return tx.affiliatePayout.update({ where:{id:existing.id}, data:payoutData });
          }
          return tx.affiliatePayout.create({ data: {
            affiliateId, periodStart:start, periodEnd:end, amountMinor:total, currency,
            currencyExponent:settings.minimumPayoutCurrencyExponent, method:"PAYPAL", status:"DRAFT",
            paypalRecipient:recipient, preparedAt:new Date(), preparedByAdminId:adminId,
            items:{create:netItems.map(x=>({ commissionId:x.c.id, commissionAmountMinor:x.c.commissionAmountMinor, adjustmentOffsetMinor:x.offset, adjustmentCreditMinor:x.credit, payoutAmountMinor:x.net, commissionCurrency:x.c.currency, commissionCurrencyExponent:x.c.currencyExponent }))},
          }});
        });
        created.push(payout.id);
      } catch (error) { skipped.push({affiliateId,reason:error instanceof Error?error.message:"Unable to prepare payout."}); }
    }
    return NextResponse.json({ ok:true, currency, created, skipped, eligibleAffiliateCount:grouped.size });
  }

  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "Payout ID is required." }, { status: 400 });
  const payout = await db.affiliatePayout.findUnique({ where:{id}, include:{items:{include:{commission:{include:{adjustments:{where:{status:"POSTED"},select:{type:true,amountMinor:true}}}}}},affiliate:{select:{name:true,email:true}}} });
  if (!payout) return NextResponse.json({ error:"Payout not found." }, { status:404 });

  if (action === "REBUILD") {
    if (!["DRAFT", "FAILED"].includes(payout.status) || payout.paypalTransactionId) {
      return NextResponse.json({ error: "Only unpaid draft or failed payouts can be rebuilt." }, { status: 409 });
    }
    try {
      const rebuilt = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "AffiliatePayout" WHERE "id" = ${id} FOR UPDATE`;
        const current = await tx.affiliatePayout.findUnique({
          where: { id },
          include: { items: true, affiliate: { select: { paypalEmail: true } } },
        });
        if (!current || !["DRAFT", "FAILED"].includes(current.status) || current.paypalTransactionId) {
          throw new Error("Payout status changed. Refresh before rebuilding.");
        }
        if (!current.affiliate.paypalEmail) throw new Error("The affiliate's PayPal email is missing.");
        await tx.affiliatePayoutItem.deleteMany({ where: { payoutId: id } });
        const commissions = await tx.affiliateCommission.findMany({
          where: {
            affiliateId: current.affiliateId,
            status: "AVAILABLE",
            currency: current.currency,
            paidAt: { gte: current.periodStart, lt: current.periodEnd },
            payoutItem: null,
          },
          include: { adjustments: { where: { status: "POSTED" }, select: { type: true, amountMinor: true } } },
          orderBy: [{ paidAt: "asc" }, { id: "asc" }],
        });
        let total = BigInt(0);
        const allocations = commissions.map((commission) => {
          const offset = commission.adjustments.reduce((sum, adjustment) =>
            sum + (["REFUND_REVERSAL", "CHARGEBACK_REVERSAL", "MANUAL_DEBIT"].includes(adjustment.type) ? adjustment.amountMinor : BigInt(0)), BigInt(0));
          const credit = commission.adjustments.reduce((sum, adjustment) =>
            sum + (["DISPUTE_RELEASE", "MANUAL_CREDIT"].includes(adjustment.type) ? adjustment.amountMinor : BigInt(0)), BigInt(0));
          const amount = commission.commissionAmountMinor - offset + credit;
          return { commission, offset, credit, amount };
        }).filter((allocation) => allocation.amount > BigInt(0));
        if (!allocations.length) throw new Error("No positive commission balance remains in this payout.");
        if (allocations.some((allocation) => allocation.commission.currencyExponent !== current.currencyExponent)) {
          throw new Error("Currency precision differs from this payout. Manual review is required.");
        }
        for (const allocation of allocations) {
          total += allocation.amount;
        }
        await tx.affiliatePayoutItem.createMany({
          data: allocations.map((allocation) => ({
            payoutId: id,
            commissionId: allocation.commission.id,
            commissionAmountMinor: allocation.commission.commissionAmountMinor,
            adjustmentOffsetMinor: allocation.offset,
            adjustmentCreditMinor: allocation.credit,
            payoutAmountMinor: allocation.amount,
            commissionCurrency: allocation.commission.currency,
            commissionCurrencyExponent: allocation.commission.currencyExponent,
          })),
        });
        return tx.affiliatePayout.update({
          where: { id },
          data: {
            amountMinor: total,
            paypalRecipient: current.affiliate.paypalEmail,
            status: "DRAFT",
            failureReason: null,
            preparedAt: new Date(),
            preparedByAdminId: adminId,
          },
        });
      });
      return NextResponse.json({ ok: true, status: rebuilt.status, amountMinor: rebuilt.amountMinor.toString() });
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to rebuild payout." }, { status: 409 });
    }
  }

  if (action === "PROCESSING") {
    if (!["DRAFT","FAILED","PROCESSING"].includes(payout.status)) return NextResponse.json({error:"Only draft or failed payouts can be processed."},{status:409});
    const updated = await db.affiliatePayout.updateMany({where:{id,status:{in:["DRAFT","FAILED","PROCESSING"]}},data:{status:"PROCESSING",failureReason:null,preparedAt:payout.preparedAt??new Date(),preparedByAdminId:adminId}});
    if (!updated.count) return NextResponse.json({error:"Payout status changed. Refresh before continuing."},{status:409});
    return NextResponse.json({ok:true,status:"PROCESSING"});
  }
  if (action === "PAID") {
    const transactionId = typeof body.paypalTransactionId === "string" ? body.paypalTransactionId.trim().slice(0,200) : "";
    if (!transactionId) return NextResponse.json({error:"Enter the PayPal transaction/reference ID after confirming the transfer."},{status:400});
    if (!["DRAFT","PROCESSING"].includes(payout.status)) return NextResponse.json({error:"This payout cannot be marked paid from its current status."},{status:409});
    let paidPayout: { amountMinor: bigint; currency: string; currencyExponent: number; id: string; affiliate: { name: string; email: string } } | null = null;
    try {
      paidPayout = await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "AffiliatePayout" WHERE "id" = ${id} FOR UPDATE`;
        const currentPayout = await tx.affiliatePayout.findUnique({
          where: { id },
          include: { items: true, affiliate: { select: { name: true, email: true } } },
        });
        if (!currentPayout || !["DRAFT","PROCESSING"].includes(currentPayout.status)) {
          throw new Error("Payout status changed. Refresh before continuing.");
        }
        if (!currentPayout.items.length || currentPayout.items.reduce((sum,item)=>sum+item.payoutAmountMinor,BigInt(0))!==currentPayout.amountMinor) {
          throw new Error("Payout allocation does not reconcile to the payout total.");
        }
        const claimed = await tx.affiliatePayout.updateMany({where:{id,status:{in:["DRAFT","PROCESSING"]}},data:{status:"PAID",paypalTransactionId:transactionId,paidAt:new Date(),confirmedByAdminId:adminId}});
        if (!claimed.count) throw new Error("Payout status changed. Refresh before continuing.");
        let reconciledTotal = BigInt(0);
        for (const item of currentPayout.items) {
          await tx.$queryRaw`SELECT "id" FROM "AffiliateCommission" WHERE "id" = ${item.commissionId} FOR UPDATE`;
          const commission = await tx.affiliateCommission.findUnique({
            where: { id: item.commissionId },
            include: { adjustments: { where: { status: "POSTED" }, select: { type: true, amountMinor: true } } },
          });
          if (!commission || commission.status !== "AVAILABLE" || commission.commissionAmountMinor !== item.commissionAmountMinor) {
            throw new Error("A payout commission changed or is no longer available. Reconcile the payout before confirming it.");
          }
          const offset = commission.adjustments.reduce((sum, adjustment) =>
            sum + (["REFUND_REVERSAL", "CHARGEBACK_REVERSAL", "MANUAL_DEBIT"].includes(adjustment.type) ? adjustment.amountMinor : BigInt(0)), BigInt(0));
          const credit = commission.adjustments.reduce((sum, adjustment) =>
            sum + (["DISPUTE_RELEASE", "MANUAL_CREDIT"].includes(adjustment.type) ? adjustment.amountMinor : BigInt(0)), BigInt(0));
          const net = commission.commissionAmountMinor - offset + credit;
          if (offset !== item.adjustmentOffsetMinor || credit !== item.adjustmentCreditMinor || net !== item.payoutAmountMinor || net <= BigInt(0)) {
            throw new Error("A payout adjustment changed after preparation. Reprepare the payout before confirming it.");
          }
          reconciledTotal += net;
          const updated = await tx.affiliateCommission.updateMany({ where: { id: item.commissionId, status: "AVAILABLE" }, data: { status: "PAID" } });
          if (!updated.count) throw new Error("A payout commission is no longer available. Resolve the allocation before marking paid.");
        }
        if (reconciledTotal !== currentPayout.amountMinor) {
          throw new Error("Payout allocation no longer reconciles to the payout total.");
        }
        return currentPayout;
      });
    } catch(error) { return NextResponse.json({error:error instanceof Error?error.message:"Unable to confirm payout."},{status:409}); }
    if (!paidPayout) return NextResponse.json({error:"Unable to confirm payout."},{status:409});
    await sendEmail(paidPayout.affiliate.email, "Averidi affiliate payout confirmed", [
      "Hello " + paidPayout.affiliate.name + ",", "",
      "Your Averidi affiliate payout has been marked as paid after the transfer was confirmed.",
      "Amount: " + formatMinor(paidPayout.amountMinor, paidPayout.currency, paidPayout.currencyExponent),
      "PayPal reference: " + transactionId,
      "For questions, contact support@averidi.com.",
    ].join("\n"), "affiliate-payout-paid:" + paidPayout.id);
    return NextResponse.json({ok:true,status:"PAID"});
  }
  if (action === "CANCEL") {
    if (payout.status !== "DRAFT") return NextResponse.json({error:"Only an unprocessed draft payout can be cancelled."},{status:409});
    await db.$transaction(async tx => {
      const claimed = await tx.affiliatePayout.updateMany({where:{id,status:"DRAFT"},data:{status:"CANCELLED",failureReason:"Cancelled by admin before transfer."}});
      if (!claimed.count) throw new Error("Payout status changed. Refresh before continuing.");
      await tx.affiliatePayoutItem.deleteMany({where:{payoutId:id}});
    });
    return NextResponse.json({ok:true,status:"CANCELLED"});
  }
  if (action === "FAILED") {
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0,2000) : "";
    if (!reason) return NextResponse.json({error:"Record the reason the PayPal transfer failed."},{status:400});
    if (!["DRAFT","PROCESSING","FAILED"].includes(payout.status)) return NextResponse.json({error:"This payout cannot be marked failed."},{status:409});
    const updated = await db.affiliatePayout.updateMany({where:{id,status:{in:["DRAFT","PROCESSING","FAILED"]}},data:{status:"FAILED",failureReason:reason}});
    if (!updated.count) return NextResponse.json({error:"Payout status changed. Refresh before continuing."},{status:409});
    await sendEmail(payout.affiliate.email,"Averidi affiliate payout requires attention",[
      "Hello "+payout.affiliate.name+",", "",
      "We could not complete your latest Averidi affiliate payout. The payout remains recorded and may be retried after the issue is resolved.",
      "Amount: "+formatMinor(payout.amountMinor,payout.currency,payout.currencyExponent),
      "Please confirm that your PayPal email is correct in your affiliate dashboard. For assistance, contact support@averidi.com.",
    ].join("\n"),"affiliate-payout-failed:"+payout.id);
    return NextResponse.json({ok:true,status:"FAILED"});
  }
  return NextResponse.json({error:"Unsupported payout action."},{status:400});
}
