CREATE TABLE "PaymentReceipt" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "subscriptionId" TEXT,
  "provider" TEXT NOT NULL DEFAULT 'stripe',
  "providerPaymentId" TEXT NOT NULL,
  "receiptNumber" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "amountCents" INTEGER NOT NULL,
  "currency" TEXT NOT NULL,
  "periodStart" DATETIME,
  "periodEnd" DATETIME,
  "paidAt" DATETIME NOT NULL,
  "name" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
  "sentAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "PaymentReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PaymentReceipt_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PaymentReceipt_providerPaymentId_key" ON "PaymentReceipt"("providerPaymentId");
CREATE UNIQUE INDEX "PaymentReceipt_receiptNumber_key" ON "PaymentReceipt"("receiptNumber");
CREATE INDEX "PaymentReceipt_userId_paidAt_idx" ON "PaymentReceipt"("userId", "paidAt");
CREATE INDEX "PaymentReceipt_subscriptionId_paidAt_idx" ON "PaymentReceipt"("subscriptionId", "paidAt");
