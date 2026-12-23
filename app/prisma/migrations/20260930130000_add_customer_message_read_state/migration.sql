ALTER TABLE "Message" ADD COLUMN "customerReadAt" TIMESTAMP(3);

CREATE INDEX "Message_orderId_senderRole_customerReadAt_idx"
ON "Message"("orderId", "senderRole", "customerReadAt");
