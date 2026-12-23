ALTER TABLE "AffiliateCommissionAdjustment" ADD COLUMN "sourceAmountMinor" BIGINT;
ALTER TABLE "AffiliateCommissionAdjustment" ADD CONSTRAINT "AffiliateCommissionAdjustment_sourceAmountMinor_check" CHECK ("sourceAmountMinor" IS NULL OR "sourceAmountMinor" > 0);
