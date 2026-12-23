import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "crypto";
import { db } from "../lib/db/prisma";
import { recordAffiliateCustomDashboardCommission } from "../lib/affiliate/commissions";
import { recordAffiliateDisputeClosed, recordAffiliateRefundReversal } from "../lib/affiliate/adjustments";

test("custom dashboard commissions are first-purchase only and refund reversals are cumulative and idempotent", async () => {
  const suffix = randomUUID().replace(/-/g, "");
  const now = new Date();
  const paidAt = new Date(now.getTime() - 60_000);
  const userEmail = "affiliate-ledger-customer-" + suffix + "@example.com";
  const affiliateEmail = "affiliate-ledger-owner-" + suffix + "@example.com";
  const serviceSlug = "affiliate-ledger-" + suffix.toLowerCase();
  const referralCode = "L" + suffix.slice(0, 11).toUpperCase();
  const paymentId = "pi_affiliate_" + suffix;
  const orderNumber = 1_000_000_000 + Number.parseInt(suffix.slice(0, 7), 16);
  let userId: string | null = null;
  let serviceId: string | null = null;
  let affiliateId: string | null = null;
  let clickId: string | null = null;
  let referralId: string | null = null;
  let orderId: string | null = null;
  let commissionId: string | null = null;
  let disputeCommissionId: string | null = null;
  let disputeUserId: string | null = null;
  let disputeClickId: string | null = null;
  let disputeReferralId: string | null = null;

  try {
    const user = await db.user.create({
      data: { name: "Affiliate Ledger Customer", email: userEmail },
    });
    userId = user.id;

    const service = await db.service.create({
      data: {
        slug: serviceSlug,
        name: "Affiliate Ledger Test Service",
        category: "Testing",
        description: "Temporary integration-test service.",
        price: 100,
        turnaround: "Test",
      },
    });
    serviceId = service.id;

    const affiliate = await db.affiliate.create({
      data: {
        name: "Affiliate Ledger Owner",
        email: affiliateEmail,
        status: "APPROVED",
        referralCode,
        termsVersion: "2",
        termsAcceptedAt: now,
      },
    });
    affiliateId = affiliate.id;

    const click = await db.affiliateClick.create({
      data: {
        affiliateId: affiliate.id,
        visitorKeyHash: suffix.padEnd(64, "0").slice(0, 64),
        landingPath: "/",
        clickedAt: new Date(paidAt.getTime() - 30_000),
        attributionExpiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    clickId = click.id;

    const referral = await db.affiliateReferral.create({
      data: {
        affiliateId: affiliate.id,
        customerUserId: user.id,
        clickId: click.id,
        attributedAt: new Date(paidAt.getTime() - 30_000),
        attributionExpiresAt: click.attributionExpiresAt,
      },
    });
    referralId = referral.id;

    const order = await db.order.create({
      data: {
        number: orderNumber,
        accessToken: "affiliate-ledger-" + suffix,
        userId: user.id,
        serviceId: service.id,
        price: 100,
        currency: "USD",
        projectInfo: "{}",
        affiliateProductType: "CUSTOM_DASHBOARD",
      },
    });
    orderId = order.id;

    const commissionCreated = await db.$transaction((tx) =>
      recordAffiliateCustomDashboardCommission(tx, {
        orderId: order.id,
        paymentProvider: "stripe",
        providerPaymentId: paymentId,
        paidAmountMinor: BigInt(10_000),
        currency: "USD",
        paidAt,
      }),
    );
    assert.equal(commissionCreated, true);

    const commission = await db.affiliateCommission.findUnique({
      where: { sourcePaymentKey: "stripe:" + paymentId },
    });
    assert.ok(commission);
    commissionId = commission.id;
    assert.equal(commission.paidAmountMinor, BigInt(10_000));
    assert.equal(commission.commissionRateBps, 1000);
    assert.equal(commission.commissionAmountMinor, BigInt(1000));
    assert.equal(commission.status, "PENDING");

    const duplicatePayment = await db.$transaction((tx) =>
      recordAffiliateCustomDashboardCommission(tx, {
        orderId: order.id,
        paymentProvider: "stripe",
        providerPaymentId: paymentId,
        paidAmountMinor: BigInt(10_000),
        currency: "USD",
        paidAt,
      }),
    );
    assert.equal(duplicatePayment, false);

    const secondPurchase = await db.$transaction((tx) =>
      recordAffiliateCustomDashboardCommission(tx, {
        orderId: order.id,
        paymentProvider: "stripe",
        providerPaymentId: paymentId + "_second",
        paidAmountMinor: BigInt(10_000),
        currency: "USD",
        paidAt: new Date(paidAt.getTime() + 1_000),
      }),
    );
    assert.equal(secondPurchase, false);

    // Use a separate referred customer for the dispute scenario.
    // The original referral already owns its first custom-dashboard commission.
    const disputeUser = await db.user.create({
      data: {
        name: "Affiliate Ledger Dispute Customer",
        email: "affiliate-ledger-dispute-customer-" + suffix + "@example.com",
      },
    });
    disputeUserId = disputeUser.id;

    const disputeClick = await db.affiliateClick.create({
      data: {
        affiliateId: affiliate.id,
        visitorKeyHash: ("dispute-" + suffix).padEnd(64, "0").slice(0, 64),
        landingPath: "/",
        clickedAt: new Date(paidAt.getTime() - 30_000),
        attributionExpiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    disputeClickId = disputeClick.id;

    const disputeReferral = await db.affiliateReferral.create({
      data: {
        affiliateId: affiliate.id,
        customerUserId: disputeUser.id,
        clickId: disputeClick.id,
        attributedAt: new Date(paidAt.getTime() - 30_000),
        attributionExpiresAt: disputeClick.attributionExpiresAt,
      },
    });
    disputeReferralId = disputeReferral.id;

    const disputePaymentId = paymentId + "_dispute";
    const disputeReference = "dp_affiliate_" + suffix;
    const disputeCommission = await db.affiliateCommission.create({
      data: {
        affiliateId: affiliate.id,
        referralId: disputeReferral.id,
        customDashboardFirstForReferralId: disputeReferral.id,
        productType: "CUSTOM_DASHBOARD",
        sourcePaymentKey: "stripe:" + disputePaymentId,
        paymentProvider: "stripe",
        providerPaymentId: disputePaymentId,
        paidAmountMinor: BigInt(10_000),
        currency: "USD",
        currencyExponent: 2,
        commissionRateBps: 1000,
        commissionAmountMinor: BigInt(1000),
        status: "PENDING",
        paidAt,
        availableAt: new Date(paidAt.getTime() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    disputeCommissionId = disputeCommission.id;

    await db.$transaction((tx) => recordAffiliateDisputeClosed(tx, {
      providerDisputeId: disputeReference,
      provider: "stripe",
      providerPaymentIds: [disputePaymentId],
      status: "LOST",
      amountMinor: BigInt(10_000),
      currency: "USD",
      sourceReference: disputeReference,
    }));
    await db.$transaction((tx) => recordAffiliateDisputeClosed(tx, {
      providerDisputeId: disputeReference,
      provider: "stripe",
      providerPaymentIds: [disputePaymentId],
      status: "WON",
      amountMinor: BigInt(10_000),
      currency: "USD",
      sourceReference: disputeReference,
    }));
    await db.$transaction((tx) => recordAffiliateDisputeClosed(tx, {
      providerDisputeId: disputeReference,
      provider: "stripe",
      providerPaymentIds: [disputePaymentId],
      status: "LOST",
      amountMinor: BigInt(10_000),
      currency: "USD",
      sourceReference: disputeReference,
    }));
    const finalDispute = await db.affiliateCommissionDispute.findUnique({
      where: { providerDisputeId: disputeReference + ":" + disputeCommission.id },
    });
    assert.equal(finalDispute?.status, "WON");

    const disputeAdjustments = await db.affiliateCommissionAdjustment.findMany({
      where: { commissionId: disputeCommission.id, status: "POSTED" },
    });
    assert.equal(disputeAdjustments.filter((item) => item.type === "CHARGEBACK_REVERSAL").reduce((sum, item) => sum + item.amountMinor, BigInt(0)), BigInt(1000));
    assert.equal(disputeAdjustments.filter((item) => item.type === "DISPUTE_RELEASE").reduce((sum, item) => sum + item.amountMinor, BigInt(0)), BigInt(1000));

    const partialRefundCount = await db.$transaction((tx) =>
      recordAffiliateRefundReversal(tx, {
        provider: "stripe",
        providerPaymentIds: [paymentId],
        cumulativeRefundedMinor: BigInt(5_000),
        currency: "USD",
        sourceReference: "refund_partial_" + suffix,
      }),
    );
    assert.equal(partialRefundCount, 1);

    const replayedPartialRefundCount = await db.$transaction((tx) =>
      recordAffiliateRefundReversal(tx, {
        provider: "stripe",
        providerPaymentIds: [paymentId],
        cumulativeRefundedMinor: BigInt(5_000),
        currency: "USD",
        sourceReference: "refund_partial_" + suffix,
      }),
    );
    assert.equal(replayedPartialRefundCount, 0);

    const fullRefundCount = await db.$transaction((tx) =>
      recordAffiliateRefundReversal(tx, {
        provider: "stripe",
        providerPaymentIds: [paymentId],
        cumulativeRefundedMinor: BigInt(10_000),
        currency: "USD",
        sourceReference: "refund_full_" + suffix,
      }),
    );
    assert.equal(fullRefundCount, 1);

    const adjustments = await db.affiliateCommissionAdjustment.findMany({
      where: { commissionId, status: "POSTED" },
      orderBy: { createdAt: "asc" },
    });
    assert.equal(adjustments.length, 2);
    assert.equal(adjustments.reduce((sum, item) => sum + item.amountMinor, BigInt(0)), BigInt(1000));
    assert.equal(adjustments.reduce((sum, item) => sum + (item.sourceAmountMinor ?? BigInt(0)), BigInt(0)), BigInt(10_000));
  } finally {
    if (commissionId) await db.affiliateCommissionAdjustment.deleteMany({ where: { commissionId } });
    if (disputeCommissionId) await db.affiliateCommissionAdjustment.deleteMany({ where: { commissionId: disputeCommissionId } });
    if (disputeCommissionId) await db.affiliateCommissionDispute.deleteMany({ where: { commissionId: disputeCommissionId } });
    if (disputeCommissionId) await db.affiliateCommission.deleteMany({ where: { id: disputeCommissionId } });
    if (commissionId) await db.affiliateCommission.deleteMany({ where: { id: commissionId } });
    if (orderId) await db.order.deleteMany({ where: { id: orderId } });
    if (disputeReferralId) await db.affiliateReferral.deleteMany({ where: { id: disputeReferralId } });
    if (disputeClickId) await db.affiliateClick.deleteMany({ where: { id: disputeClickId } });
    if (referralId) await db.affiliateReferral.deleteMany({ where: { id: referralId } });
    if (clickId) await db.affiliateClick.deleteMany({ where: { id: clickId } });
    if (affiliateId) await db.affiliate.deleteMany({ where: { id: affiliateId } });
    if (serviceId) await db.service.deleteMany({ where: { id: serviceId } });
    if (disputeUserId) await db.user.deleteMany({ where: { id: disputeUserId } });
    if (userId) await db.user.deleteMany({ where: { id: userId } });
  }
});
