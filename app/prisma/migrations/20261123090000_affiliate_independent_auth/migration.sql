ALTER TABLE "Affiliate"
  ADD COLUMN "passwordHash" TEXT,
  ADD COLUMN "activatedAt" TIMESTAMP(3);

CREATE TABLE "AffiliateSession" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliateSession_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AffiliateSession_tokenHash_key" ON "AffiliateSession"("tokenHash");
CREATE INDEX "AffiliateSession_affiliateId_expiresAt_idx" ON "AffiliateSession"("affiliateId","expiresAt");
ALTER TABLE "AffiliateSession" ADD CONSTRAINT "AffiliateSession_affiliateId_fkey"
  FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AffiliateActivationToken" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliateActivationToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AffiliateActivationToken_tokenHash_key" ON "AffiliateActivationToken"("tokenHash");
CREATE INDEX "AffiliateActivationToken_affiliateId_expiresAt_idx" ON "AffiliateActivationToken"("affiliateId","expiresAt");
ALTER TABLE "AffiliateActivationToken" ADD CONSTRAINT "AffiliateActivationToken_affiliateId_fkey"
  FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AffiliatePasswordResetToken" (
  "id" TEXT NOT NULL,
  "affiliateId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliatePasswordResetToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AffiliatePasswordResetToken_tokenHash_key" ON "AffiliatePasswordResetToken"("tokenHash");
CREATE INDEX "AffiliatePasswordResetToken_affiliateId_expiresAt_idx" ON "AffiliatePasswordResetToken"("affiliateId","expiresAt");
ALTER TABLE "AffiliatePasswordResetToken" ADD CONSTRAINT "AffiliatePasswordResetToken_affiliateId_fkey"
  FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
