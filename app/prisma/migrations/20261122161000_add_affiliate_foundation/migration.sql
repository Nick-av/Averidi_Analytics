-- Averidi Affiliate Program: Phase 1 database foundation.
-- Additive only: existing customer, order, payment, subscription, refund and
-- marketing-attribution data and tables are not modified.

CREATE TYPE "AffiliateStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');
CREATE TYPE "AffiliateReferralStatus" AS ENUM ('ACTIVE', 'INVALIDATED');
CREATE TYPE "AffiliateProductType" AS ENUM ('CUSTOM_DASHBOARD', 'AVERIDI_DASHBOARD');
CREATE TYPE "AffiliateCommissionStatus" AS ENUM ('PENDING', 'AVAILABLE', 'ON_HOLD', 'PAID');
CREATE TYPE "AffiliateAdjustmentType" AS ENUM ('REFUND_REVERSAL', 'CHARGEBACK_REVERSAL', 'DISPUTE_RELEASE', 'MANUAL_CREDIT', 'MANUAL_DEBIT');
CREATE TYPE "AffiliateAdjustmentStatus" AS ENUM ('PENDING', 'POSTED', 'VOIDED');
CREATE TYPE "AffiliatePayoutStatus" AS ENUM ('DRAFT', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED');
CREATE TYPE "AffiliatePayoutFrequency" AS ENUM ('MONTHLY');
CREATE TYPE "AffiliatePayoutMethod" AS ENUM ('PAYPAL');

CREATE TABLE "Affiliate" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "websiteUrl" TEXT,
  "promotionChannels" TEXT NOT NULL DEFAULT '[]',
  "promotionPlan" TEXT,
  "status" "AffiliateStatus" NOT NULL DEFAULT 'PENDING',
  "referralCode" TEXT,
  "paypalEmail" TEXT,
  "termsVersion" TEXT,
  "termsAcceptedAt" TIMESTAMP(3),
  "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "reviewedByAdminId" TEXT,
  "reviewNote" TEXT,
  "approvedAt" TIMESTAMP(3),
  "rejectedAt" TIMESTAMP(3),
  "suspendedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Affiliate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AffiliateClick" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "visitorKeyHash" TEXT NOT NULL,
  "landingPath" TEXT NOT NULL,
  "referrerHost" TEXT,
  "utmSource" TEXT,
  "utmMedium" TEXT,
  "utmCampaign" TEXT,
  "clickedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "attributionExpiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliateClick_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AffiliateReferral" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "customerUserId" TEXT NOT NULL,
  "clickId" TEXT NOT NULL,
  "status" "AffiliateReferralStatus" NOT NULL DEFAULT 'ACTIVE',
  "attributedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "attributionExpiresAt" TIMESTAMP(3) NOT NULL,
  "subscriptionCommissionStartedAt" TIMESTAMP(3),
  "subscriptionCommissionEndsAt" TIMESTAMP(3),
  CONSTRAINT "AffiliateReferral_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AffiliateCommission" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "referralId" TEXT NOT NULL,
  "productType" "AffiliateProductType" NOT NULL,
  "sourcePaymentKey" TEXT NOT NULL,
  "paymentProvider" TEXT NOT NULL,
  "providerPaymentId" TEXT NOT NULL,
  "orderId" TEXT,
  "subscriptionId" TEXT,
  "customDashboardFirstForReferralId" TEXT,
  "paidAmountMinor" BIGINT NOT NULL,
  "currency" TEXT NOT NULL,
  "currencyExponent" INTEGER NOT NULL,
  "commissionRateBps" INTEGER NOT NULL,
  "commissionAmountMinor" BIGINT NOT NULL,
  "status" "AffiliateCommissionStatus" NOT NULL DEFAULT 'PENDING',
  "paidAt" TIMESTAMP(3) NOT NULL,
  "availableAt" TIMESTAMP(3) NOT NULL,
  "onHoldAt" TIMESTAMP(3),
  "onHoldByAdminId" TEXT,
  "onHoldReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AffiliateCommission_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AffiliateCommission_amounts_nonnegative" CHECK ("paidAmountMinor" >= 0 AND "commissionAmountMinor" >= 0),
  CONSTRAINT "AffiliateCommission_rate_valid" CHECK ("commissionRateBps" >= 0 AND "commissionRateBps" <= 10000),
  CONSTRAINT "AffiliateCommission_currency_exponent_nonnegative" CHECK ("currencyExponent" >= 0),
  CONSTRAINT "AffiliateCommission_custom_dashboard_first_only" CHECK (
    ("productType" = 'CUSTOM_DASHBOARD' AND "customDashboardFirstForReferralId" IS NOT NULL AND "customDashboardFirstForReferralId" = "referralId")
    OR ("productType" = 'AVERIDI_DASHBOARD' AND "customDashboardFirstForReferralId" IS NULL)
  )
);

CREATE TABLE "AffiliateCommissionAdjustment" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "commissionId" TEXT NOT NULL,
  "type" "AffiliateAdjustmentType" NOT NULL,
  "amountMinor" BIGINT NOT NULL,
  "currency" TEXT NOT NULL,
  "currencyExponent" INTEGER NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "provider" TEXT,
  "providerAdjustmentId" TEXT,
  "sourceReference" TEXT,
  "reason" TEXT,
  "status" "AffiliateAdjustmentStatus" NOT NULL DEFAULT 'POSTED',
  "createdByAdminId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "postedAt" TIMESTAMP(3),
  CONSTRAINT "AffiliateCommissionAdjustment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AffiliateCommissionAdjustment_amount_positive" CHECK ("amountMinor" > 0),
  CONSTRAINT "AffiliateCommissionAdjustment_currency_exponent_nonnegative" CHECK ("currencyExponent" >= 0)
);

CREATE TABLE "AffiliatePayout" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "amountMinor" BIGINT NOT NULL,
  "currency" TEXT NOT NULL,
  "currencyExponent" INTEGER NOT NULL,
  "method" "AffiliatePayoutMethod" NOT NULL DEFAULT 'PAYPAL',
  "status" "AffiliatePayoutStatus" NOT NULL DEFAULT 'DRAFT',
  "paypalRecipient" TEXT NOT NULL,
  "paypalTransactionId" TEXT,
  "preparedAt" TIMESTAMP(3),
  "preparedByAdminId" TEXT,
  "paidAt" TIMESTAMP(3),
  "confirmedByAdminId" TEXT,
  "failureReason" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AffiliatePayout_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AffiliatePayout_amount_nonnegative" CHECK ("amountMinor" >= 0),
  CONSTRAINT "AffiliatePayout_period_valid" CHECK ("periodEnd" > "periodStart"),
  CONSTRAINT "AffiliatePayout_currency_exponent_nonnegative" CHECK ("currencyExponent" >= 0)
);

CREATE TABLE "AffiliatePayoutItem" (
  "id" TEXT NOT NULL,
  "payoutId" TEXT NOT NULL,
  "commissionId" TEXT NOT NULL,
  "commissionAmountMinor" BIGINT NOT NULL,
  "adjustmentOffsetMinor" BIGINT NOT NULL DEFAULT 0,
  "payoutAmountMinor" BIGINT NOT NULL,
  "commissionCurrency" TEXT NOT NULL,
  "commissionCurrencyExponent" INTEGER NOT NULL,
  "exchangeRate" DECIMAL(24,12),
  "exchangeRateSource" TEXT,
  "exchangeRateAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliatePayoutItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AffiliatePayoutItem_amounts_nonnegative" CHECK (
    "commissionAmountMinor" >= 0 AND "adjustmentOffsetMinor" >= 0 AND "payoutAmountMinor" >= 0
  ),
  CONSTRAINT "AffiliatePayoutItem_currency_exponent_nonnegative" CHECK ("commissionCurrencyExponent" >= 0)
);

CREATE TABLE "AffiliateProgramSettings" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "customDashboardCommissionBps" INTEGER NOT NULL DEFAULT 1000,
  "averidiDashboardCommissionBps" INTEGER NOT NULL DEFAULT 1500,
  "attributionWindowDays" INTEGER NOT NULL DEFAULT 30,
  "subscriptionCommissionMonths" INTEGER NOT NULL DEFAULT 12,
  "holdingPeriodMonths" INTEGER NOT NULL DEFAULT 1,
  "minimumPayoutAmountMinor" BIGINT NOT NULL DEFAULT 1000,
  "minimumPayoutCurrency" TEXT NOT NULL DEFAULT 'USD',
  "minimumPayoutCurrencyExponent" INTEGER NOT NULL DEFAULT 2,
  "payoutFrequency" "AffiliatePayoutFrequency" NOT NULL DEFAULT 'MONTHLY',
  "payoutMethod" "AffiliatePayoutMethod" NOT NULL DEFAULT 'PAYPAL',
  "termsVersion" TEXT NOT NULL DEFAULT '1',
  "customDashboardOrderUrl" TEXT,
  "averidiDashboardSubscriptionUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AffiliateProgramSettings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AffiliateProgramSettings_singleton" CHECK ("id" = 'default'),
  CONSTRAINT "AffiliateProgramSettings_rates_valid" CHECK (
    "customDashboardCommissionBps" BETWEEN 0 AND 10000
    AND "averidiDashboardCommissionBps" BETWEEN 0 AND 10000
  ),
  CONSTRAINT "AffiliateProgramSettings_periods_positive" CHECK (
    "attributionWindowDays" > 0 AND "subscriptionCommissionMonths" > 0 AND "holdingPeriodMonths" > 0
  ),
  CONSTRAINT "AffiliateProgramSettings_minimum_nonnegative" CHECK ("minimumPayoutAmountMinor" >= 0)
);

CREATE UNIQUE INDEX "Affiliate_userId_key" ON "Affiliate"("userId");
CREATE UNIQUE INDEX "Affiliate_email_key" ON "Affiliate"("email");
CREATE UNIQUE INDEX "Affiliate_referralCode_key" ON "Affiliate"("referralCode");
CREATE INDEX "Affiliate_status_appliedAt_idx" ON "Affiliate"("status", "appliedAt");
CREATE INDEX "Affiliate_createdAt_idx" ON "Affiliate"("createdAt");

CREATE INDEX "AffiliateClick_affiliateId_clickedAt_idx" ON "AffiliateClick"("affiliateId", "clickedAt");
CREATE INDEX "AffiliateClick_visitorKeyHash_clickedAt_idx" ON "AffiliateClick"("visitorKeyHash", "clickedAt");
CREATE INDEX "AffiliateClick_attributionExpiresAt_idx" ON "AffiliateClick"("attributionExpiresAt");

CREATE UNIQUE INDEX "AffiliateReferral_customerUserId_key" ON "AffiliateReferral"("customerUserId");
CREATE UNIQUE INDEX "AffiliateReferral_clickId_key" ON "AffiliateReferral"("clickId");
CREATE INDEX "AffiliateReferral_affiliateId_attributedAt_idx" ON "AffiliateReferral"("affiliateId", "attributedAt");
CREATE INDEX "AffiliateReferral_status_attributionExpiresAt_idx" ON "AffiliateReferral"("status", "attributionExpiresAt");
CREATE INDEX "AffiliateReferral_subscriptionCommissionEndsAt_idx" ON "AffiliateReferral"("subscriptionCommissionEndsAt");

CREATE UNIQUE INDEX "AffiliateCommission_sourcePaymentKey_key" ON "AffiliateCommission"("sourcePaymentKey");
CREATE UNIQUE INDEX "AffiliateCommission_customDashboardFirstForReferralId_key" ON "AffiliateCommission"("customDashboardFirstForReferralId");
CREATE INDEX "AffiliateCommission_affiliateId_status_availableAt_idx" ON "AffiliateCommission"("affiliateId", "status", "availableAt");
CREATE INDEX "AffiliateCommission_referralId_productType_paidAt_idx" ON "AffiliateCommission"("referralId", "productType", "paidAt");
CREATE INDEX "AffiliateCommission_subscriptionId_paidAt_idx" ON "AffiliateCommission"("subscriptionId", "paidAt");
CREATE INDEX "AffiliateCommission_orderId_idx" ON "AffiliateCommission"("orderId");
CREATE INDEX "AffiliateCommission_providerPaymentId_paymentProvider_idx" ON "AffiliateCommission"("providerPaymentId", "paymentProvider");

CREATE UNIQUE INDEX "AffiliateCommissionAdjustment_idempotencyKey_key" ON "AffiliateCommissionAdjustment"("idempotencyKey");
CREATE INDEX "AffiliateCommissionAdjustment_affiliateId_createdAt_idx" ON "AffiliateCommissionAdjustment"("affiliateId", "createdAt");
CREATE INDEX "AffiliateCommissionAdjustment_commissionId_createdAt_idx" ON "AffiliateCommissionAdjustment"("commissionId", "createdAt");
CREATE INDEX "AffiliateCommissionAdjustment_status_createdAt_idx" ON "AffiliateCommissionAdjustment"("status", "createdAt");
CREATE INDEX "AffiliateCommissionAdjustment_provider_providerAdjustmentId_idx" ON "AffiliateCommissionAdjustment"("provider", "providerAdjustmentId");

CREATE UNIQUE INDEX "AffiliatePayout_paypalTransactionId_key" ON "AffiliatePayout"("paypalTransactionId");
CREATE UNIQUE INDEX "AffiliatePayout_affiliateId_periodStart_periodEnd_currency_key" ON "AffiliatePayout"("affiliateId", "periodStart", "periodEnd", "currency");
CREATE INDEX "AffiliatePayout_affiliateId_status_createdAt_idx" ON "AffiliatePayout"("affiliateId", "status", "createdAt");
CREATE INDEX "AffiliatePayout_status_periodStart_idx" ON "AffiliatePayout"("status", "periodStart");

CREATE UNIQUE INDEX "AffiliatePayoutItem_commissionId_key" ON "AffiliatePayoutItem"("commissionId");
CREATE INDEX "AffiliatePayoutItem_payoutId_idx" ON "AffiliatePayoutItem"("payoutId");

ALTER TABLE "Affiliate"
  ADD CONSTRAINT "Affiliate_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AffiliateClick"
  ADD CONSTRAINT "AffiliateClick_affiliateId_fkey"
  FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AffiliateReferral"
  ADD CONSTRAINT "AffiliateReferral_affiliateId_fkey"
  FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "AffiliateReferral_customerUserId_fkey"
  FOREIGN KEY ("customerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "AffiliateReferral_clickId_fkey"
  FOREIGN KEY ("clickId") REFERENCES "AffiliateClick"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AffiliateCommission"
  ADD CONSTRAINT "AffiliateCommission_affiliateId_fkey"
  FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "AffiliateCommission_referralId_fkey"
  FOREIGN KEY ("referralId") REFERENCES "AffiliateReferral"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "AffiliateCommission_customDashboardFirstForReferralId_fkey"
  FOREIGN KEY ("customDashboardFirstForReferralId") REFERENCES "AffiliateReferral"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "AffiliateCommission_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "AffiliateCommission_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AffiliateCommissionAdjustment"
  ADD CONSTRAINT "AffiliateCommissionAdjustment_affiliateId_fkey"
  FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "AffiliateCommissionAdjustment_commissionId_fkey"
  FOREIGN KEY ("commissionId") REFERENCES "AffiliateCommission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AffiliatePayout"
  ADD CONSTRAINT "AffiliatePayout_affiliateId_fkey"
  FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AffiliatePayoutItem"
  ADD CONSTRAINT "AffiliatePayoutItem_payoutId_fkey"
  FOREIGN KEY ("payoutId") REFERENCES "AffiliatePayout"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "AffiliatePayoutItem_commissionId_fkey"
  FOREIGN KEY ("commissionId") REFERENCES "AffiliateCommission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Create the single program-settings row with the agreed launch defaults.
INSERT INTO "AffiliateProgramSettings" ("id", "updatedAt")
VALUES ('default', CURRENT_TIMESTAMP);
