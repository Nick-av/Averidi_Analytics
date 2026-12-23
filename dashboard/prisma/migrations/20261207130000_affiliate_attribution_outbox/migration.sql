ALTER TABLE "DashboardUser" ADD COLUMN "affiliateReferralToken" TEXT;
CREATE TABLE "DashboardAffiliateDelivery" ("id" TEXT NOT NULL,"eventKey" TEXT NOT NULL,"payload" JSONB NOT NULL,"status" TEXT NOT NULL DEFAULT 'PENDING',"attempts" INTEGER NOT NULL DEFAULT 0,"availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"deliveredAt" TIMESTAMP(3),"lastErrorCode" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "DashboardAffiliateDelivery_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "DashboardAffiliateDelivery_eventKey_key" ON "DashboardAffiliateDelivery"("eventKey");
CREATE INDEX "DashboardAffiliateDelivery_status_availableAt_idx" ON "DashboardAffiliateDelivery"("status","availableAt");
