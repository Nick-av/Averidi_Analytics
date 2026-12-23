import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import type { AffiliateProductType } from "@prisma/client";

type Tx = Prisma.TransactionClient;

function addCalendarMonths(date: Date, months: number) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = ((month % 12) + 12) % 12;
  const day = date.getUTCDate();
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds()));
}

export function affiliateCurrencyExponent(currency: string): number {
  const code = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) throw new Error("Invalid affiliate commission currency.");
  const exponent = new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits;
  if (typeof exponent !== "number" || !Number.isInteger(exponent) || exponent < 0) {
    throw new Error("Invalid affiliate commission currency precision.");
  }
  return exponent;
}

export function decimalAmountToMinor(value: string, currency: string): bigint {
  const exponent = affiliateCurrencyExponent(currency);
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) throw new Error("Invalid payment amount.");
  const fraction = match[2] ?? "";
  if (fraction.length > exponent && /[1-9]/.test(fraction.slice(exponent))) throw new Error("Payment amount has unsupported fractional precision.");
  const padded = (fraction.slice(0, exponent) + "0".repeat(exponent)).slice(0, exponent);
  return BigInt(match[1]) * (BigInt(10) ** BigInt(exponent)) + BigInt(padded || "0");
}

function commissionMinor(paidMinor: bigint, rateBps: number) {
  if (paidMinor <= BigInt(0) || !Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10000) {
    throw new Error("Invalid affiliate commission calculation input.");
  }
  return (paidMinor * BigInt(rateBps) + BigInt(5000)) / BigInt(10000);
}

async function createCommission(tx: Tx, input: {
  referral: { id: string; affiliateId: string };
  productType: AffiliateProductType;
  sourcePaymentKey: string;
  paymentProvider: string;
  providerPaymentId: string;
  orderId?: string | null;
  subscriptionId?: string | null;
  dashboardReferralId?: string | null;
  dashboardSubscriptionId?: string | null;
  dashboardWorkspaceId?: string | null;
  paidAmountMinor: bigint;
  currency: string;
  paidAt: Date;
  rateBps: number;
  customDashboardFirstForReferralId?: string | null;
}) {
  if (input.paidAmountMinor <= BigInt(0)) return false;
  const currency = input.currency.trim().toUpperCase();
  const exponent = affiliateCurrencyExponent(currency);
  const amount = commissionMinor(input.paidAmountMinor, input.rateBps);
  if (amount <= BigInt(0)) return false;
  const settings = await tx.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { holdingPeriodMonths: true } });
  if (!settings) throw new Error("Affiliate program settings are missing.");
  const existing = await tx.affiliateCommission.findUnique({ where: { sourcePaymentKey: input.sourcePaymentKey }, select: { id: true } });
  if (existing) return false;
  const result = await tx.affiliateCommission.createMany({
    data: [{
      affiliateId: input.referral.affiliateId,
      referralId: input.dashboardReferralId ? null : input.referral.id,
      dashboardReferralId: input.dashboardReferralId ?? null,
      dashboardSubscriptionId: input.dashboardSubscriptionId ?? null,
      dashboardWorkspaceId: input.dashboardWorkspaceId ?? null,
      productType: input.productType,
      sourcePaymentKey: input.sourcePaymentKey,
      paymentProvider: input.paymentProvider,
      providerPaymentId: input.providerPaymentId,
      orderId: input.orderId ?? null,
      subscriptionId: input.subscriptionId ?? null,
      customDashboardFirstForReferralId: input.customDashboardFirstForReferralId ?? null,
      paidAmountMinor: input.paidAmountMinor,
      currency,
      currencyExponent: exponent,
      commissionRateBps: input.rateBps,
      commissionAmountMinor: amount,
      status: "PENDING",
      paidAt: input.paidAt,
      availableAt: addCalendarMonths(input.paidAt, settings.holdingPeriodMonths),
    }],
    skipDuplicates: true,
  });
  return result.count === 1;
}

export async function recordAffiliateCustomDashboardCommission(tx: Tx, input: {
  orderId: string;
  paymentProvider: string;
  providerPaymentId: string;
  paidAmountMinor: bigint;
  currency: string;
  paidAt: Date;
}) {
  const order = await tx.order.findUnique({
    where: { id: input.orderId },
    select: {
      userId: true,
      affiliateProductType: true,
      price: true,
      currency: true,
      items: {
        select: {
          serviceSlugSnapshot: true,
          optionName: true,
          price: true,
          billingType: true,
        },
      },
    },
  });
  if (!order || order.affiliateProductType !== "CUSTOM_DASHBOARD") return false;

  // Standard order-form dashboard purchases may be part of a mixed basket.
  // Allocate the actual paid order amount proportionally to the eligible
  // Business Dashboard line instead of paying commission on unrelated items.
  let eligiblePaidAmountMinor = input.paidAmountMinor;
  if (order.items.length > 0) {
    const eligibleSubtotal = order.items
      .filter((item) =>
        item.serviceSlugSnapshot === "dashboards-reporting" &&
        item.optionName === "Business Dashboard" &&
        item.billingType === "ONE_TIME"
      )
      .reduce((sum, item) => sum + item.price, 0);
    if (eligibleSubtotal <= 0 || order.price <= 0) return false;
    if (order.currency.trim().toUpperCase() !== input.currency.trim().toUpperCase()) return false;
    eligiblePaidAmountMinor =
      (input.paidAmountMinor * BigInt(eligibleSubtotal)) / BigInt(order.price);
    if (eligiblePaidAmountMinor <= BigInt(0)) return false;
  }
  const referral = await tx.affiliateReferral.findUnique({
    where: { customerUserId: order.userId },
    select: { id: true, affiliateId: true, status: true, attributedAt: true, affiliate: { select: { status: true, termsVersion: true } } },
  });
  if (!referral || referral.status !== "ACTIVE" || referral.affiliate.status !== "APPROVED" || referral.attributedAt > input.paidAt) return false;
  const settings = await tx.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { customDashboardCommissionBps: true, termsVersion: true } });
  if (!settings) throw new Error("Affiliate program settings are missing.");
  if (referral.affiliate.termsVersion !== settings.termsVersion) return false;
  return createCommission(tx, {
    referral,
    productType: "CUSTOM_DASHBOARD",
    sourcePaymentKey: input.paymentProvider + ":" + input.providerPaymentId,
    paymentProvider: input.paymentProvider,
    providerPaymentId: input.providerPaymentId,
    orderId: input.orderId,
    paidAmountMinor: eligiblePaidAmountMinor,
    currency: input.currency,
    paidAt: input.paidAt,
    rateBps: settings.customDashboardCommissionBps,
    customDashboardFirstForReferralId: referral.id,
  });
}

export async function recordAffiliateDashboardSubscriptionCommission(tx: Tx, input: {
  subscriptionId: string;
  providerPaymentId: string;
  paymentProvider: string;
  paidAmountMinor: bigint;
  currency: string;
  paidAt: Date;
}) {
  const subscription = await tx.subscription.findUnique({
    where: { id: input.subscriptionId },
    select: { id: true, userId: true, service: { select: { affiliateProductType: true } } },
  });
  // Only services explicitly classified as Averidi Dashboard qualify. Other subscriptions are excluded.
  if (!subscription || subscription.service.affiliateProductType !== "AVERIDI_DASHBOARD") return false;
  const referral = await tx.affiliateReferral.findUnique({
    where: { customerUserId: subscription.userId },
    select: { id: true, affiliateId: true, status: true, attributedAt: true, affiliate: { select: { status: true, termsVersion: true } }, subscriptionCommissionStartedAt: true, subscriptionCommissionEndsAt: true },
  });
  if (!referral || referral.status !== "ACTIVE" || referral.affiliate.status !== "APPROVED" || referral.attributedAt > input.paidAt) return false;
  const settings = await tx.affiliateProgramSettings.findUnique({
    where: { id: "default" },
    select: { averidiDashboardCommissionBps: true, subscriptionCommissionMonths: true, termsVersion: true },
  });
  if (!settings) throw new Error("Affiliate program settings are missing.");
  if (referral.affiliate.termsVersion !== settings.termsVersion) return false;

  // Webhooks can arrive out of order or concurrently. Update the window only
  // when this successful payment is earlier than the currently recorded start.
  await tx.affiliateReferral.updateMany({
    where: {
      id: referral.id,
      OR: [
        { subscriptionCommissionStartedAt: null },
        { subscriptionCommissionStartedAt: { gt: input.paidAt } },
      ],
    },
    data: {
      subscriptionCommissionStartedAt: input.paidAt,
      subscriptionCommissionEndsAt: addCalendarMonths(input.paidAt, settings.subscriptionCommissionMonths),
    },
  });
  await tx.affiliateReferral.updateMany({
    where: { id: referral.id, subscriptionCommissionStartedAt: { not: null }, subscriptionCommissionEndsAt: null },
    data: {
      subscriptionCommissionEndsAt: addCalendarMonths(referral.subscriptionCommissionStartedAt ?? input.paidAt, settings.subscriptionCommissionMonths),
    },
  });
  const current = await tx.affiliateReferral.findUnique({
    where: { id: referral.id },
    select: { id: true, affiliateId: true, subscriptionCommissionStartedAt: true, subscriptionCommissionEndsAt: true },
  });
  if (!current?.subscriptionCommissionStartedAt || !current.subscriptionCommissionEndsAt ||
      input.paidAt < current.subscriptionCommissionStartedAt || input.paidAt >= current.subscriptionCommissionEndsAt) return false;

  return createCommission(tx, {
    referral: { id: current.id, affiliateId: current.affiliateId },
    productType: "AVERIDI_DASHBOARD",
    sourcePaymentKey: input.paymentProvider + ":" + input.providerPaymentId,
    paymentProvider: input.paymentProvider,
    providerPaymentId: input.providerPaymentId,
    subscriptionId: input.subscriptionId,
    paidAmountMinor: input.paidAmountMinor,
    currency: input.currency,
    paidAt: input.paidAt,
    rateBps: settings.averidiDashboardCommissionBps,
  });
}

export async function releaseMaturedAffiliateCommissions(now = new Date()) {
  return db.affiliateCommission.updateMany({
    where: { status: "PENDING", availableAt: { lte: now } },
    data: { status: "AVAILABLE" },
  });
}

export async function recordAffiliateDashboardAppCommission(tx: Tx, input: {
 dashboardUserId:string;providerPaymentId:string;paymentProvider:string;paidAmountMinor:bigint;currency:string;paidAt:Date;dashboardSubscriptionId:string;dashboardWorkspaceId:string;
}) {
 if(!["stripe","paypal"].includes(input.paymentProvider)||!Number.isFinite(input.paidAt.getTime()))return false;
 const referral=await tx.affiliateDashboardReferral.findUnique({where:{dashboardUserId:input.dashboardUserId},select:{
  id:true,affiliateId:true,status:true,attributedAt:true,affiliate:{select:{status:true,termsVersion:true}},subscriptionCommissionStartedAt:true,subscriptionCommissionEndsAt:true}});
 if(!referral||referral.status!=="ACTIVE"||referral.affiliate.status!=="APPROVED"||referral.attributedAt>input.paidAt)return false;
 const settings=await tx.affiliateProgramSettings.findUnique({where:{id:"default"},select:{averidiDashboardCommissionBps:true,subscriptionCommissionMonths:true,termsVersion:true}});
 if(!settings||referral.affiliate.termsVersion!==settings.termsVersion)return false;
 await tx.affiliateDashboardReferral.updateMany({where:{id:referral.id,OR:[{subscriptionCommissionStartedAt:null},{subscriptionCommissionStartedAt:{gt:input.paidAt}}]},data:{subscriptionCommissionStartedAt:input.paidAt,subscriptionCommissionEndsAt:addCalendarMonths(input.paidAt,settings.subscriptionCommissionMonths)}});
 await tx.affiliateDashboardReferral.updateMany({where:{id:referral.id,subscriptionCommissionStartedAt:{not:null},subscriptionCommissionEndsAt:null},data:{subscriptionCommissionEndsAt:addCalendarMonths(referral.subscriptionCommissionStartedAt??input.paidAt,settings.subscriptionCommissionMonths)}});
 const current=await tx.affiliateDashboardReferral.findUnique({where:{id:referral.id},select:{id:true,affiliateId:true,subscriptionCommissionStartedAt:true,subscriptionCommissionEndsAt:true}});
 if(!current?.subscriptionCommissionStartedAt||!current.subscriptionCommissionEndsAt||input.paidAt<current.subscriptionCommissionStartedAt||input.paidAt>=current.subscriptionCommissionEndsAt)return false;
 return createCommission(tx,{referral:{id:current.id,affiliateId:current.affiliateId},dashboardReferralId:current.id,productType:"AVERIDI_DASHBOARD",
  sourcePaymentKey:"dashboard:"+input.paymentProvider+":"+input.providerPaymentId,paymentProvider:input.paymentProvider,providerPaymentId:input.providerPaymentId,
  dashboardSubscriptionId:input.dashboardSubscriptionId,dashboardWorkspaceId:input.dashboardWorkspaceId,paidAmountMinor:input.paidAmountMinor,
  currency:input.currency,paidAt:input.paidAt,rateBps:settings.averidiDashboardCommissionBps});
}
