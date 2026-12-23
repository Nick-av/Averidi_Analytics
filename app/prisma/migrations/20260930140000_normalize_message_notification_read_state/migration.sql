ALTER TABLE "Message" ADD COLUMN "adminReadAt" TIMESTAMP(3);
ALTER TABLE "AdminNotification" ADD COLUMN "supportTicketId" TEXT;

CREATE INDEX "Message_orderId_senderRole_adminReadAt_idx"
ON "Message"("orderId", "senderRole", "adminReadAt");

CREATE INDEX "AdminNotification_supportTicketId_readAt_idx"
ON "AdminNotification"("supportTicketId", "readAt");

ALTER TABLE "AdminNotification"
ADD CONSTRAINT "AdminNotification_supportTicketId_fkey"
FOREIGN KEY ("supportTicketId") REFERENCES "SupportTicket"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
