CREATE TABLE "AnalystDatasetRelationship" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "workspaceId" TEXT NOT NULL,
  "fromDatasetId" TEXT NOT NULL,
  "toDatasetId" TEXT NOT NULL,
  "fromField" TEXT NOT NULL,
  "toField" TEXT NOT NULL,
  "cardinality" TEXT NOT NULL,
  "confidence" REAL NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'VERIFIED',
  "evidenceJson" TEXT NOT NULL DEFAULT '{}',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "AnalystDatasetRelationship_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystDatasetRelationship_fromDatasetId_fkey" FOREIGN KEY ("fromDatasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AnalystDatasetRelationship_toDatasetId_fkey" FOREIGN KEY ("toDatasetId") REFERENCES "AnalyticsDataset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AnalystDatasetRelationship_fromDatasetId_toDatasetId_fromField_toField_key" ON "AnalystDatasetRelationship"("fromDatasetId","toDatasetId","fromField","toField");
CREATE INDEX "AnalystDatasetRelationship_workspaceId_status_idx" ON "AnalystDatasetRelationship"("workspaceId","status");
CREATE INDEX "AnalystDatasetRelationship_fromDatasetId_toDatasetId_idx" ON "AnalystDatasetRelationship"("fromDatasetId","toDatasetId");
