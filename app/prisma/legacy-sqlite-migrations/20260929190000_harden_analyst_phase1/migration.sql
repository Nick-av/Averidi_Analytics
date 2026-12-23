-- Phase 1 data-integrity and billing-precision hardening for standalone Averidi Analyst.
-- Additive and backwards-compatible: existing professional-service subscriptions continue using amount.
ALTER TABLE "Subscription" ADD COLUMN "amountCents" INTEGER;
