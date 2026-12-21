CREATE TABLE "DashboardAdminSubscriptionChange" (
  "id" TEXT NOT NULL,
  "workspaceId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "externalSubscriptionId" TEXT NOT NULL,
  "fromPlanCode" TEXT NOT NULL,
  "targetPlanCode" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "approvalUrl" TEXT,
  "effectiveAt" TIMESTAMP(3),
  "reason" TEXT NOT NULL,
  "actorIssuer" TEXT NOT NULL,
  "actorSubject" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "DashboardAdminSubscriptionChange_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DashboardAdminSubscriptionChange_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "DashboardWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "DashboardAdminSubscriptionChange_workspaceId_status_idx" ON "DashboardAdminSubscriptionChange"("workspaceId", "status");
CREATE INDEX "DashboardAdminSubscriptionChange_externalSubscriptionId_sta_idx" ON "DashboardAdminSubscriptionChange"("externalSubscriptionId", "status");
