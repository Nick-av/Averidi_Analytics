-- Standalone autonomous Averidi Analyst hardening.
ALTER TABLE "AnalyticsWorkspace" ADD COLUMN "retentionDueAt" DATETIME;
ALTER TABLE "AnalyticsDatasetVersion" ADD COLUMN "sourcePath" TEXT;
ALTER TABLE "AnalyticsDatasetVersion" ADD COLUMN "cleaningJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "AnalyticsDatasetVersion" ADD COLUMN "semanticJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "AnalystUsage" ADD COLUMN "modelRuns" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "AnalystPredictiveModel" ADD COLUMN "problemType" TEXT NOT NULL DEFAULT 'REGRESSION';
ALTER TABLE "AnalystPredictiveModel" ADD COLUMN "featureFieldsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "AnalystPredictiveModel" ADD COLUMN "modelCardJson" TEXT NOT NULL DEFAULT '{}';
CREATE TABLE "AnalystGoal" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "datasetId" TEXT NOT NULL,
  "metricId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "target" REAL NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "AnalystGoal_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystGoal_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystGoal_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AnalystMetric" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AnalystGoal_workspaceId_active_idx" ON "AnalystGoal"("workspaceId", "active");
CREATE INDEX "AnalystGoal_metricId_active_idx" ON "AnalystGoal"("metricId", "active");
