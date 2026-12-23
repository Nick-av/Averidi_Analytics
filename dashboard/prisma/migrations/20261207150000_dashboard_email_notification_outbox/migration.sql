CREATE TABLE "DashboardEmailNotification" (
  "id" TEXT NOT NULL,
  "eventKey" TEXT NOT NULL,
  "workspaceId" TEXT,
  "recipientUserId" TEXT,
  "kind" TEXT NOT NULL,
  "recipientEmail" TEXT NOT NULL,
  "recipientName" TEXT,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leaseUntil" TIMESTAMP(3),
  "sentAt" TIMESTAMP(3),
  "lastErrorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DashboardEmailNotification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DashboardEmailNotification_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "DashboardWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "DashboardEmailNotification_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "DashboardUser"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "DashboardEmailNotification_eventKey_key" ON "DashboardEmailNotification"("eventKey");
CREATE INDEX "DashboardEmailNotification_status_availableAt_idx" ON "DashboardEmailNotification"("status","availableAt");
CREATE INDEX "DashboardEmailNotification_workspaceId_createdAt_idx" ON "DashboardEmailNotification"("workspaceId","createdAt");
