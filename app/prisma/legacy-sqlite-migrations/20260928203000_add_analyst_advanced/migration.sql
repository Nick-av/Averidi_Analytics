CREATE TABLE "AnalystForecast" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "datasetId" TEXT NOT NULL,
  "metricId" TEXT NOT NULL,
  "datasetVersionId" TEXT NOT NULL,
  "horizon" INTEGER NOT NULL DEFAULT 3,
  "method" TEXT NOT NULL DEFAULT 'LINEAR_TREND',
  "status" TEXT NOT NULL DEFAULT 'READY',
  "resultJson" TEXT NOT NULL,
  "evaluationJson" TEXT NOT NULL DEFAULT '{}',
  "limitationsJson" TEXT NOT NULL DEFAULT '[]',
  "sourceVersionIdsJson" TEXT NOT NULL DEFAULT '[]',
  "refreshedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "AnalystForecast_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystForecast_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystForecast_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AnalystMetric" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystForecast_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystForecast_datasetId_metricId_key" ON "AnalystForecast"("datasetId","metricId");
CREATE INDEX "AnalystForecast_workspaceId_updatedAt_idx" ON "AnalystForecast"("workspaceId","updatedAt");

CREATE TABLE "AnalystScenario" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "forecastId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "adjustmentPercent" REAL NOT NULL,
  "resultJson" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "AnalystScenario_forecastId_fkey" FOREIGN KEY ("forecastId") REFERENCES "AnalystForecast" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystScenario_forecastId_name_key" ON "AnalystScenario"("forecastId","name");

CREATE TABLE "AnalystAnomaly" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "datasetId" TEXT NOT NULL,
  "metricId" TEXT NOT NULL,
  "datasetVersionId" TEXT NOT NULL,
  "method" TEXT NOT NULL DEFAULT 'ROBUST_MAD',
  "score" REAL NOT NULL,
  "value" REAL NOT NULL,
  "expected" REAL,
  "evidenceJson" TEXT NOT NULL,
  "sourceVersionIdsJson" TEXT NOT NULL DEFAULT '[]',
  "notifiedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AnalystAnomaly_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystAnomaly_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystAnomaly_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AnalystMetric" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystAnomaly_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystAnomaly_datasetVersionId_metricId_method_key" ON "AnalystAnomaly"("datasetVersionId","metricId","method");
CREATE INDEX "AnalystAnomaly_workspaceId_createdAt_idx" ON "AnalystAnomaly"("workspaceId","createdAt");

CREATE TABLE "AnalystPredictiveModel" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "datasetId" TEXT NOT NULL,
  "datasetVersionId" TEXT NOT NULL,
  "targetField" TEXT NOT NULL,
  "predictorField" TEXT NOT NULL,
  "method" TEXT NOT NULL DEFAULT 'SIMPLE_LINEAR_REGRESSION',
  "resultJson" TEXT NOT NULL,
  "evaluationJson" TEXT NOT NULL,
  "limitationsJson" TEXT NOT NULL DEFAULT '[]',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "AnalystPredictiveModel_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystPredictiveModel_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystPredictiveModel_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystPredictiveModel_datasetId_targetField_predictorField_method_key" ON "AnalystPredictiveModel"("datasetId","targetField","predictorField","method");
CREATE INDEX "AnalystPredictiveModel_workspaceId_updatedAt_idx" ON "AnalystPredictiveModel"("workspaceId","updatedAt");

CREATE TABLE "AnalystDataSource" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "datasetId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'WEBHOOK',
  "secretHash" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "lastReceivedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "AnalystDataSource_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystDataSource_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystDataSource_workspaceId_name_key" ON "AnalystDataSource"("workspaceId","name");
CREATE INDEX "AnalystDataSource_datasetId_active_idx" ON "AnalystDataSource"("datasetId","active");

CREATE TABLE "AnalystDataReceipt" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "sourceId" TEXT NOT NULL,
  "idempotencyKeyHash" TEXT NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "datasetVersionId" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AnalystDataReceipt_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "AnalystDataSource" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystDataReceipt_sourceId_idempotencyKeyHash_key" ON "AnalystDataReceipt"("sourceId","idempotencyKeyHash");
CREATE INDEX "AnalystDataReceipt_createdAt_idx" ON "AnalystDataReceipt"("createdAt");
