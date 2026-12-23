ALTER TABLE "DashboardDataset" ADD COLUMN "dashboardType" TEXT;

CREATE INDEX "DashboardDataset_workspaceId_dashboardType_idx"
  ON "DashboardDataset"("workspaceId", "dashboardType");

-- Recover ownership where an existing dashboard already establishes the objective.
UPDATE "DashboardDataset" AS dataset
SET "dashboardType" = inferred."dashboardType"
FROM (
  SELECT "datasetId",
    CASE WHEN COUNT(DISTINCT definition->>'template') = 1
      THEN MIN(definition->>'template')
      ELSE 'MIXED'
    END AS "dashboardType"
  FROM "DashboardView"
  WHERE definition->>'template' IN ('SALES','MARKETING','FINANCIAL','OPERATIONS','INVENTORY')
  GROUP BY "datasetId"
) AS inferred
WHERE dataset.id = inferred."datasetId";

-- Legacy Sales registrations use stable Sales-prefixed dataset IDs and source IDs.
UPDATE "DashboardDataset"
SET "dashboardType" = 'SALES'
WHERE "dashboardType" IS NULL
  AND (left(id, 6) = 'sales_' OR left("sourceId", 13) = 'sales_source_');
