-- Phase 2 autonomy, entitlement and model-workload hardening.
CREATE TABLE "AnalystModelJob" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "datasetId" TEXT NOT NULL,
  "datasetVersionId" TEXT NOT NULL,
  "targetField" TEXT NOT NULL,
  "usagePeriod" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "error" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" DATETIME,
  "completedAt" DATETIME,
  CONSTRAINT "AnalystModelJob_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystModelJob_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystModelJob_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AnalystModelJob_status_createdAt_idx" ON "AnalystModelJob"("status", "createdAt");
CREATE INDEX "AnalystModelJob_workspaceId_createdAt_idx" ON "AnalystModelJob"("workspaceId", "createdAt");
CREATE INDEX "AnalystModelJob_datasetId_targetField_status_idx" ON "AnalystModelJob"("datasetId", "targetField", "status");
