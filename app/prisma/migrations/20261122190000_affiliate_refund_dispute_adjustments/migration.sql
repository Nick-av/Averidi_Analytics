CREATE TYPE "AffiliateDisputeStatus" AS ENUM ('OPEN', 'WON', 'LOST', 'OTHER');

CREATE TABLE "AffiliateCommissionDispute" (
  "id" TEXT NOT NULL,
  "commissionId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "providerDisputeId" TEXT NOT NULL,
  "status" "AffiliateDisputeStatus" NOT NULL DEFAULT 'OPEN',
  "amountMinor" BIGINT NOT NULL,
  "currency" TEXT NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "closedAt" TIMESTAMP(3),
  CONSTRAINT "AffiliateCommissionDispute_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AffiliateCommissionDispute_amountMinor_check" CHECK ("amountMinor" > 0)
);

CREATE UNIQUE INDEX "AffiliateCommissionDispute_providerDisputeId_key" ON "AffiliateCommissionDispute"("providerDisputeId");
CREATE INDEX "AffiliateCommissionDispute_commissionId_status_idx" ON "AffiliateCommissionDispute"("commissionId", "status");
CREATE INDEX "AffiliateCommissionDispute_provider_createdAt_idx" ON "AffiliateCommissionDispute"("provider", "createdAt");
ALTER TABLE "AffiliateCommissionDispute" ADD CONSTRAINT "AffiliateCommissionDispute_commissionId_fkey" FOREIGN KEY ("commissionId") REFERENCES "AffiliateCommission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
