-- Dashboard SaaS affiliate attribution and commission ledger extension.
CREATE TABLE "AffiliateDashboardReferral" ("id" TEXT NOT NULL,"affiliateId" TEXT NOT NULL,"dashboardUserId" TEXT NOT NULL,"clickId" TEXT NOT NULL,"status" "AffiliateReferralStatus" NOT NULL DEFAULT 'ACTIVE',"attributedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"attributionExpiresAt" TIMESTAMP(3) NOT NULL,"subscriptionCommissionStartedAt" TIMESTAMP(3),"subscriptionCommissionEndsAt" TIMESTAMP(3),CONSTRAINT "AffiliateDashboardReferral_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "AffiliateDashboardReferral_dashboardUserId_key" ON "AffiliateDashboardReferral"("dashboardUserId");
CREATE UNIQUE INDEX "AffiliateDashboardReferral_clickId_key" ON "AffiliateDashboardReferral"("clickId");
CREATE INDEX "AffiliateDashboardReferral_affiliateId_attributedAt_idx" ON "AffiliateDashboardReferral"("affiliateId","attributedAt");
CREATE INDEX "AffiliateDashboardReferral_status_attributionExpiresAt_idx" ON "AffiliateDashboardReferral"("status","attributionExpiresAt");
CREATE INDEX "AffiliateDashboardReferral_subscriptionCommissionEndsAt_idx" ON "AffiliateDashboardReferral"("subscriptionCommissionEndsAt");
ALTER TABLE "AffiliateDashboardReferral" ADD CONSTRAINT "AffiliateDashboardReferral_affiliateId_fkey" FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AffiliateDashboardReferral" ADD CONSTRAINT "AffiliateDashboardReferral_clickId_fkey" FOREIGN KEY ("clickId") REFERENCES "AffiliateClick"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AffiliateCommission" ALTER COLUMN "referralId" DROP NOT NULL;
ALTER TABLE "AffiliateCommission" ADD COLUMN "dashboardReferralId" TEXT;
ALTER TABLE "AffiliateCommission" ADD COLUMN "dashboardSubscriptionId" TEXT;
ALTER TABLE "AffiliateCommission" ADD COLUMN "dashboardWorkspaceId" TEXT;
CREATE INDEX "AffiliateCommission_dashboardReferralId_productType_paidAt_idx" ON "AffiliateCommission"("dashboardReferralId","productType","paidAt");
CREATE INDEX "AffiliateCommission_dashboardSubscriptionId_paidAt_idx" ON "AffiliateCommission"("dashboardSubscriptionId","paidAt");
ALTER TABLE "AffiliateCommission" ADD CONSTRAINT "AffiliateCommission_dashboardReferralId_fkey" FOREIGN KEY ("dashboardReferralId") REFERENCES "AffiliateDashboardReferral"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AffiliateCommission" ADD CONSTRAINT "AffiliateCommission_referral_source_valid" CHECK (("referralId" IS NOT NULL AND "dashboardReferralId" IS NULL) OR ("referralId" IS NULL AND "dashboardReferralId" IS NOT NULL));
CREATE TABLE "AffiliateDashboardEvent" ("id" TEXT NOT NULL,"type" TEXT NOT NULL,"payloadDigest" TEXT NOT NULL,"processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "AffiliateDashboardEvent_pkey" PRIMARY KEY ("id"));
CREATE INDEX "AffiliateDashboardEvent_processedAt_idx" ON "AffiliateDashboardEvent"("processedAt");
