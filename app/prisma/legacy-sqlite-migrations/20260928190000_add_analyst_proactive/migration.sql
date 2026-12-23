ALTER TABLE "AnalyticsDataset" ADD COLUMN "periodMode" TEXT NOT NULL DEFAULT 'DATE_FIELD';

CREATE TABLE "AnalystInsight" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "datasetId" TEXT NOT NULL,
  "datasetVersionId" TEXT NOT NULL,
  "previousVersionId" TEXT,
  "metricId" TEXT,
  "source" TEXT NOT NULL,
  "dedupeKey" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "evidenceJson" TEXT NOT NULL,
  "savedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AnalystInsight_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystInsight_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystInsight_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystInsight_previousVersionId_fkey" FOREIGN KEY ("previousVersionId") REFERENCES "AnalyticsDatasetVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "AnalystInsight_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AnalystMetric" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystInsight_dedupeKey_key" ON "AnalystInsight"("dedupeKey");
CREATE INDEX "AnalystInsight_workspaceId_createdAt_idx" ON "AnalystInsight"("workspaceId","createdAt");
CREATE INDEX "AnalystInsight_datasetId_createdAt_idx" ON "AnalystInsight"("datasetId","createdAt");

CREATE TABLE "AnalystAlertRule" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "datasetId" TEXT NOT NULL,
  "metricId" TEXT NOT NULL,
  "condition" TEXT NOT NULL,
  "threshold" REAL NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "AnalystAlertRule_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystAlertRule_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystAlertRule_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AnalystMetric" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AnalystAlertRule_workspaceId_enabled_idx" ON "AnalystAlertRule"("workspaceId","enabled");
CREATE INDEX "AnalystAlertRule_datasetId_enabled_idx" ON "AnalystAlertRule"("datasetId","enabled");

CREATE TABLE "AnalystAlertEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ruleId" TEXT NOT NULL,
  "datasetVersionId" TEXT NOT NULL,
  "previousVersionId" TEXT,
  "value" REAL NOT NULL,
  "previousValue" REAL,
  "percentChange" REAL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "evidenceJson" TEXT NOT NULL,
  "notifiedAt" DATETIME,
  "acknowledgedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AnalystAlertEvent_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "AnalystAlertRule" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystAlertEvent_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystAlertEvent_previousVersionId_fkey" FOREIGN KEY ("previousVersionId") REFERENCES "AnalyticsDatasetVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystAlertEvent_ruleId_datasetVersionId_key" ON "AnalystAlertEvent"("ruleId","datasetVersionId");
CREATE INDEX "AnalystAlertEvent_ruleId_createdAt_idx" ON "AnalystAlertEvent"("ruleId","createdAt");

CREATE TABLE "AnalystSummarySchedule" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "dayOfMonth" INTEGER NOT NULL DEFAULT 1,
  "hourUtc" INTEGER NOT NULL DEFAULT 14,
  "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
  "nextRunAt" DATETIME,
  "lastRunAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "AnalystSummarySchedule_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystSummarySchedule_workspaceId_key" ON "AnalystSummarySchedule"("workspaceId");

CREATE TABLE "AnalystSummary" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "datasetId" TEXT,
  "datasetVersionId" TEXT,
  "period" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "evidenceJson" TEXT NOT NULL,
  "sourceVersionIdsJson" TEXT NOT NULL DEFAULT '[]',
  "deliveredAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AnalystSummary_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystSummary_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "AnalystSummary_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystSummary_workspaceId_period_key" ON "AnalystSummary"("workspaceId","period");
CREATE INDEX "AnalystSummary_workspaceId_createdAt_idx" ON "AnalystSummary"("workspaceId","createdAt");
