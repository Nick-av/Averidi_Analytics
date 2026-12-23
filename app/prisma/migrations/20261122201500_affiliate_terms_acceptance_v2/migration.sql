-- Phase 7: versioned affiliate terms acceptance and launch terms revision.
CREATE TABLE "AffiliateTermsAcceptance" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "source" TEXT NOT NULL,
  CONSTRAINT "AffiliateTermsAcceptance_pkey" PRIMARY KEY ("id")
);

INSERT INTO "AffiliateTermsAcceptance" ("id", "affiliateId", "version", "acceptedAt", "source")
SELECT 'legacy_terms_' || "id", "id", "termsVersion", "termsAcceptedAt", 'LEGACY_APPLICATION'
FROM "Affiliate"
WHERE "termsVersion" IS NOT NULL AND "termsAcceptedAt" IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE UNIQUE INDEX "AffiliateTermsAcceptance_affiliateId_version_key"
ON "AffiliateTermsAcceptance"("affiliateId", "version");
CREATE INDEX "AffiliateTermsAcceptance_affiliateId_acceptedAt_idx"
ON "AffiliateTermsAcceptance"("affiliateId", "acceptedAt");

ALTER TABLE "AffiliateTermsAcceptance"
ADD CONSTRAINT "AffiliateTermsAcceptance_affiliateId_fkey"
FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

UPDATE "AffiliateProgramSettings"
SET "termsVersion" = '2', "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'default';
