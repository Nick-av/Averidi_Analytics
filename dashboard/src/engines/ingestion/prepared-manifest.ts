/**
 * Version-bound manifest for Studio's generic prepared dataset output.
 *
 * This contract describes ingestion and data quality only. It deliberately
 * contains no dashboard-specific meanings, metrics, or business assumptions.
 */
export type PreparedArtifactReference = {
  key: string;
  checksum: string;
  bytes: number;
};

export type PreparedDatasetManifestInput = {
  workspaceId: string;
  datasetId: string;
  versionId: string;
  source: {
    format: string;
    checksum: string;
    sizeBytes: string;
    worksheetName: string | null;
  };
  rowCount: number;
  columns: Array<{ name: string; dataType: "NUMBER" | "DATE" | "BOOLEAN" | "TEXT" }>;
  contentHash: string;
  qualityProfile: Record<string, unknown>;
  duplicateCount: number;
  artifacts: {
    raw: PreparedArtifactReference;
    processed: PreparedArtifactReference;
  };
};

export function createPreparedDatasetManifest(input: PreparedDatasetManifestInput) {
  if (!input.workspaceId || !input.datasetId || !input.versionId) {
    throw new Error("PREPARED_DATASET_IDENTITY_REQUIRED");
  }
  if (!Number.isSafeInteger(input.rowCount) || input.rowCount < 1) {
    throw new Error("PREPARED_DATASET_ROW_COUNT_INVALID");
  }
  if (!input.source.checksum || !input.contentHash) {
    throw new Error("PREPARED_DATASET_INTEGRITY_REQUIRED");
  }
  if (!Number.isSafeInteger(input.duplicateCount) || input.duplicateCount < 0) {
    throw new Error("PREPARED_DATASET_QUALITY_INVALID");
  }
  return {
    contract: "averidi.studio.prepared-dataset",
    contractVersion: 1,
    identity: {
      workspaceId: input.workspaceId,
      datasetId: input.datasetId,
      versionId: input.versionId,
    },
    source: input.source,
    data: {
      rowCount: input.rowCount,
      columns: input.columns,
      contentHash: input.contentHash,
    },
    quality: {
      duplicateCount: input.duplicateCount,
      profile: input.qualityProfile,
    },
    artifacts: input.artifacts,
  } as const;
}
