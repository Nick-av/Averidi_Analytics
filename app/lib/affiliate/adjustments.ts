import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

const REVERSAL_TYPES = ["REFUND_REVERSAL", "CHARGEBACK_REVERSAL"] as const;

async function lockCommission(tx: Tx, commissionId: string) {
  await tx.$queryRaw`SELECT "id" FROM "AffiliateCommission" WHERE "id" = ${commissionId} FOR UPDATE`;
}

function proportionalTarget(commissionAmount: bigint, paidAmount: bigint, reversedPaidAmount: bigint) {
  if (commissionAmount <= BigInt(0) || paidAmount <= BigInt(0) || reversedPaidAmount <= BigInt(0)) return BigInt(0);
  if (reversedPaidAmount >= paidAmount) return commissionAmount;
  return (commissionAmount * reversedPaidAmount + paidAmount / BigInt(2)) / paidAmount;
}

async function postCumulativeReversal(tx: Tx, commissionId: string, input: {
  provider: string;
  sourceReference: string;
  cumulativeReversedMinor: bigint;
  type: "REFUND_REVERSAL" | "CHARGEBACK_REVERSAL";
  reason: string;
}) {
  await lockCommission(tx, commissionId);
  const commission = await tx.affiliateCommission.findUnique({
    where: { id: commissionId },
    include: {
      adjustments: {
        where: { status: "POSTED", type: { in: [...REVERSAL_TYPES] } },
        select: { amountMinor: true, sourceAmountMinor: true, type: true, sourceReference: true },
      },
    },
  });
  if (!commission || input.cumulativeReversedMinor <= BigInt(0)) return false;

  const alreadyReversed = commission.adjustments.reduce((sum, item) => sum + item.amountMinor, BigInt(0));
  let additionalSourceAmount: bigint;
  if (input.type === "REFUND_REVERSAL") {
    const alreadyRefundedPrincipal = commission.adjustments
      .filter((item) => item.type === "REFUND_REVERSAL")
      .reduce((sum, item) => sum + (item.sourceAmountMinor ?? BigInt(0)), BigInt(0));
    additionalSourceAmount = input.cumulativeReversedMinor > alreadyRefundedPrincipal
      ? input.cumulativeReversedMinor - alreadyRefundedPrincipal
      : BigInt(0);
  } else {
    const existingDisputeReversal = commission.adjustments.some(
      (item) => item.type === "CHARGEBACK_REVERSAL" && item.sourceReference === input.sourceReference,
    );
    additionalSourceAmount = existingDisputeReversal ? BigInt(0) : input.cumulativeReversedMinor;
  }
  if (additionalSourceAmount <= BigInt(0)) return false;

  const alreadyReversedPrincipal = commission.adjustments.reduce(
    (sum, item) => sum + (item.sourceAmountMinor ?? BigInt(0)),
    BigInt(0),
  );
  const target = proportionalTarget(
    commission.commissionAmountMinor,
    commission.paidAmountMinor,
    alreadyReversedPrincipal + additionalSourceAmount,
  );
  const remaining = commission.commissionAmountMinor > alreadyReversed ? commission.commissionAmountMinor - alreadyReversed : BigInt(0);
  const delta = target > alreadyReversed ? (target - alreadyReversed > remaining ? remaining : target - alreadyReversed) : BigInt(0);
  if (delta <= BigInt(0)) return false;

  const idempotencyKey = ["affiliate-adjustment", input.type, input.provider, commission.id, input.cumulativeReversedMinor.toString()].join(":");
  const created = await tx.affiliateCommissionAdjustment.createMany({
    data: [{
      affiliateId: commission.affiliateId,
      commissionId: commission.id,
      type: input.type,
      amountMinor: delta,
      sourceAmountMinor: additionalSourceAmount,
      currency: commission.currency,
      currencyExponent: commission.currencyExponent,
      idempotencyKey,
      provider: input.provider,
      providerAdjustmentId: input.sourceReference,
      sourceReference: input.sourceReference,
      reason: input.reason,
      status: "POSTED",
      postedAt: new Date(),
    }],
    skipDuplicates: true,
  });
  return created.count === 1;
}

export async function recordAffiliateRefundReversal(tx: Tx, input: {
  provider: string;
  providerPaymentIds: string[];
  cumulativeRefundedMinor: bigint;
  currency: string;
  sourceReference: string;
}) {
  const ids = [...new Set(input.providerPaymentIds.filter(Boolean))];
  if (!ids.length || input.cumulativeRefundedMinor <= BigInt(0)) return 0;
  const commissions = await tx.affiliateCommission.findMany({
    where: { paymentProvider: input.provider, providerPaymentId: { in: ids }, currency: input.currency.toUpperCase() },
    select: { id: true },
  });
  let count = 0;
  for (const commission of commissions) {
    if (await postCumulativeReversal(tx, commission.id, {
      provider: input.provider,
      sourceReference: input.sourceReference,
      cumulativeReversedMinor: input.cumulativeRefundedMinor,
      type: "REFUND_REVERSAL",
      reason: "Commission reversed proportionally to a successful customer refund.",
    })) count++;
  }
  return count;
}

export async function recordAffiliateDisputeOpened(tx: Tx, input: {
  providerDisputeId: string;
  provider: string;
  providerPaymentIds: string[];
  amountMinor: bigint;
  currency: string;
  reason?: string | null;
}) {
  const ids = [...new Set(input.providerPaymentIds.filter(Boolean))];
  if (!ids.length || input.amountMinor <= BigInt(0)) return 0;
  const commissions = await tx.affiliateCommission.findMany({
    where: { paymentProvider: input.provider, providerPaymentId: { in: ids }, currency: input.currency.toUpperCase() },
    select: { id: true, status: true },
  });
  let count = 0;
  for (const commission of commissions) {
    await lockCommission(tx, commission.id);
    const dispute = await tx.affiliateCommissionDispute.upsert({
      where: { providerDisputeId: input.providerDisputeId + ":" + commission.id },
      create: {
        commissionId: commission.id,
        provider: input.provider,
        providerDisputeId: input.providerDisputeId + ":" + commission.id,
        amountMinor: input.amountMinor,
        currency: input.currency.toUpperCase(),
        reason: input.reason ?? null,
        status: "OPEN",
      },
      update: {},
    });
    if (dispute.status === "OPEN" && (commission.status === "PENDING" || commission.status === "AVAILABLE")) {
      await tx.affiliateCommission.updateMany({
        where: { id: commission.id, status: { in: ["PENDING", "AVAILABLE"] } },
        data: { status: "ON_HOLD", onHoldAt: new Date(), onHoldReason: "Payment dispute " + input.providerDisputeId },
      });
    }
    count++;
  }
  return count;
}

export async function recordAffiliateDisputeClosed(tx: Tx, input: {
  providerDisputeId: string;
  provider: string;
  providerPaymentIds: string[];
  status: "WON" | "LOST" | "OTHER";
  amountMinor: bigint;
  currency: string;
  sourceReference: string;
}) {
  const ids = [...new Set(input.providerPaymentIds.filter(Boolean))];
  if (ids.length) {
    const matching = await tx.affiliateCommission.findMany({
      where: { paymentProvider: input.provider, providerPaymentId: { in: ids }, currency: input.currency.toUpperCase() },
      select: { id: true },
    });
    for (const commission of matching) {
      await tx.affiliateCommissionDispute.upsert({
        where: { providerDisputeId: input.providerDisputeId + ":" + commission.id },
        create: {
          commissionId: commission.id,
          provider: input.provider,
          providerDisputeId: input.providerDisputeId + ":" + commission.id,
          status: input.status,
          amountMinor: input.amountMinor,
          currency: input.currency.toUpperCase(),
          reason: "Dispute closure received before its opening event.",
          closedAt: new Date(),
        },
        update: {},
      });
    }
  }
  const disputes = await tx.affiliateCommissionDispute.findMany({
    where: { providerDisputeId: { startsWith: input.providerDisputeId + ":" } },
    include: { commission: { select: { id: true, status: true, currency: true } } },
  });
  let count = 0;
  for (const dispute of disputes) {
    await lockCommission(tx, dispute.commissionId);
    // A delayed LOST event must not overwrite a previously confirmed WON outcome.
    const finalStatus = dispute.status === "WON" && input.status === "LOST" ? "WON" : input.status;
    await tx.affiliateCommissionDispute.update({
      where: { id: dispute.id },
      data: { status: finalStatus, closedAt: new Date() },
    });
    if (finalStatus === "LOST" && dispute.currency === input.currency.toUpperCase()) {
      if (await postCumulativeReversal(tx, dispute.commissionId, {
        provider: input.provider,
        sourceReference: input.sourceReference,
        cumulativeReversedMinor: input.amountMinor,
        type: "CHARGEBACK_REVERSAL",
        reason: "Commission reversed proportionally after a lost payment dispute.",
      })) count++;
    } else if (finalStatus === "WON" && dispute.currency === input.currency.toUpperCase()) {
      const reversals = await tx.affiliateCommissionAdjustment.findMany({
        where: {
          commissionId: dispute.commissionId,
          type: "CHARGEBACK_REVERSAL",
          status: "POSTED",
          sourceReference: input.sourceReference,
        },
        select: { amountMinor: true },
      });
      const releasedAmount = reversals.reduce((sum, adjustment) => sum + adjustment.amountMinor, BigInt(0));
      if (releasedAmount > BigInt(0)) {
        const commission = await tx.affiliateCommission.findUniqueOrThrow({
          where: { id: dispute.commissionId },
          select: { affiliateId: true, currencyExponent: true },
        });
        const released = await tx.affiliateCommissionAdjustment.createMany({
          data: [{
            affiliateId: commission.affiliateId,
            commissionId: dispute.commissionId,
            type: "DISPUTE_RELEASE",
            amountMinor: releasedAmount,
            currency: dispute.currency,
            currencyExponent: commission.currencyExponent,
            idempotencyKey: ["affiliate-adjustment", "DISPUTE_RELEASE", input.provider, dispute.commissionId, input.sourceReference].join(":"),
            provider: input.provider,
            providerAdjustmentId: input.sourceReference,
            sourceReference: input.sourceReference,
            reason: "Previously reversed commission restored after the payment dispute was won.",
            status: "POSTED",
            postedAt: new Date(),
          }],
          skipDuplicates: true,
        });
        if (released.count) count++;
      }
    }
    const stillOpen = await tx.affiliateCommissionDispute.count({
      where: { commissionId: dispute.commissionId, status: "OPEN" },
    });
    if (!stillOpen && dispute.commission.status === "ON_HOLD") {
      const commission = await tx.affiliateCommission.findUnique({ where: { id: dispute.commissionId }, select: { availableAt: true } });
      await tx.affiliateCommission.updateMany({
        where: { id: dispute.commissionId, status: "ON_HOLD" },
        data: {
          status: commission && commission.availableAt <= new Date() ? "AVAILABLE" : "PENDING",
          onHoldAt: null,
          onHoldByAdminId: null,
          onHoldReason: null,
        },
      });
    }
  }
  return count;
}
