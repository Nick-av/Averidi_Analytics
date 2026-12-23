CREATE TABLE "AffiliateRegistration" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT,
  "emailVerifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AffiliateRegistration_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AffiliateRegistration_email_key" ON "AffiliateRegistration"("email");
CREATE INDEX "AffiliateRegistration_emailVerifiedAt_createdAt_idx" ON "AffiliateRegistration"("emailVerifiedAt","createdAt");

CREATE TABLE "AffiliateRegistrationToken" (
  "id" TEXT NOT NULL,
  "registrationId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliateRegistrationToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AffiliateRegistrationToken_tokenHash_key" ON "AffiliateRegistrationToken"("tokenHash");
CREATE INDEX "AffiliateRegistrationToken_registrationId_expiresAt_idx" ON "AffiliateRegistrationToken"("registrationId","expiresAt");
ALTER TABLE "AffiliateRegistrationToken" ADD CONSTRAINT "AffiliateRegistrationToken_registrationId_fkey"
  FOREIGN KEY ("registrationId") REFERENCES "AffiliateRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AffiliateRegistrationSession" (
  "id" TEXT NOT NULL,
  "registrationId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliateRegistrationSession_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AffiliateRegistrationSession_tokenHash_key" ON "AffiliateRegistrationSession"("tokenHash");
CREATE INDEX "AffiliateRegistrationSession_registrationId_expiresAt_idx" ON "AffiliateRegistrationSession"("registrationId","expiresAt");
ALTER TABLE "AffiliateRegistrationSession" ADD CONSTRAINT "AffiliateRegistrationSession_registrationId_fkey"
  FOREIGN KEY ("registrationId") REFERENCES "AffiliateRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
