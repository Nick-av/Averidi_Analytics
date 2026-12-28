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
    corrections?: PreparedArtifactReference;
    duplicates?: PreparedArtifactReference;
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

export function isPreparedDatasetManifest(value: unknown): value is ReturnType<typeof createPreparedDatasetManifest> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, any>;
  if (item.contract !== "averidi.studio.prepared-dataset" || item.contractVersion !== 1) return false;
  if (!item.identity || !["workspaceId", "datasetId", "versionId"].every(key => typeof item.identity[key] === "string" && item.identity[key].length > 0)) return false;
  if (!item.source || typeof item.source.format !== "string" || typeof item.source.checksum !== "string" ||
      !/^[a-f0-9]{64}$/i.test(item.source.checksum) || typeof item.source.sizeBytes !== "string" ||
      !/^\d+$/.test(item.source.sizeBytes) || !(item.source.worksheetName === null || typeof item.source.worksheetName === "string")) return false;
  if (!item.data || !Number.isSafeInteger(item.data.rowCount) || item.data.rowCount < 1 || item.data.rowCount > 50000 ||
      !Array.isArray(item.data.columns) || item.data.columns.length < 1 || item.data.columns.length > 100 ||
      typeof item.data.contentHash !== "string" || !/^[a-f0-9]{64}$/i.test(item.data.contentHash)) return false;
  if (!item.data.columns.every((column: any) => column && typeof column.name === "string" && column.name.length > 0 &&
      ["NUMBER", "DATE", "BOOLEAN", "TEXT"].includes(column.dataType)) ||
      new Set(item.data.columns.map((column: any) => column.name)).size !== item.data.columns.length) return false;
  if (!item.quality || !Number.isSafeInteger(item.quality.duplicateCount) || item.quality.duplicateCount < 0 ||
      item.quality.duplicateCount >= Number(item.quality.profile?.provenance?.sourceRowCount ?? item.data.rowCount) ||
      !item.quality.profile || typeof item.quality.profile !== "object" || Array.isArray(item.quality.profile) ||
      item.quality.profile.rowCount !== item.data.rowCount || item.quality.profile.columnCount !== item.data.columns.length) return false;
  const provenance = item.quality.profile.provenance;
  if (!provenance || typeof provenance !== "object" || Array.isArray(provenance) ||
      typeof provenance.rawContentHash !== "string" || !/^[a-f0-9]{64}$/i.test(provenance.rawContentHash)) return false;
  if(provenance.sourceRowCount!==undefined&&(!Number.isSafeInteger(provenance.sourceRowCount)||provenance.sourceRowCount<item.data.rowCount||!Array.isArray(provenance.preparedSourceRowIndexes)||provenance.preparedSourceRowIndexes.length!==item.data.rowCount||provenance.preparedSourceRowIndexes.some((index:any)=>!Number.isSafeInteger(index)||index<0||index>=provenance.sourceRowCount)||new Set(provenance.preparedSourceRowIndexes).size!==item.data.rowCount))return false;
  if (!item.artifacts || !["raw", "processed"].every((name: string) => {
    const artifact = item.artifacts[name];
    return artifact && typeof artifact.key === "string" && artifact.key.length > 0 &&
      typeof artifact.checksum === "string" && /^[a-f0-9]{64}$/i.test(artifact.checksum) &&
      Number.isSafeInteger(artifact.bytes) && artifact.bytes >= 0;
  })) return false;
  if(item.artifacts.duplicates!==undefined){
    const artifact=item.artifacts.duplicates;
    if(!artifact||typeof artifact.key!=="string"||!artifact.key.length||typeof artifact.checksum!=="string"||! /^[a-f0-9]{64}$/i.test(artifact.checksum)||!Number.isSafeInteger(artifact.bytes)||artifact.bytes<0)return false;
  }
  if(item.artifacts.corrections!==undefined){
    const artifact=item.artifacts.corrections;
    if(!artifact||typeof artifact.key!=="string"||!artifact.key.length||typeof artifact.checksum!=="string"||
       !/^[a-f0-9]{64}$/i.test(artifact.checksum)||!Number.isSafeInteger(artifact.bytes)||artifact.bytes<0)return false;
  }
  return true;
}

/** Validate the duplicate-decision artifact as a complete, version-bound audit record. */
export function isDuplicateDecisionDocument(
 value:unknown,sourceVersionId:string,sourceRowCount:number,
 resolution?:{detected:number;removed:number;retained:number;unresolved:number;identityField:string|null;sourceRowCount:number}
):value is {contract:"averidi.studio.duplicate-decisions";contractVersion:1|2;sourceVersionId:string;decisions:Array<{sourceRowIndex:number;decision:"REMOVED"|"RETAINED_UNRESOLVED";reason:string;identityField:string|null}>}{
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const document=value as Record<string,unknown>;
 if(document.contract!=="averidi.studio.duplicate-decisions"||(document.contractVersion!==1&&document.contractVersion!==2)||document.sourceVersionId!==sourceVersionId||!Array.isArray(document.decisions))return false;
 const decisions=document.decisions as unknown[];
 if(!decisions.every(decision=>{
  if(!decision||typeof decision!=="object"||Array.isArray(decision))return false;
  const item=decision as Record<string,unknown>;
  return Number.isSafeInteger(item.sourceRowIndex)&&Number(item.sourceRowIndex)>=0&&Number(item.sourceRowIndex)<sourceRowCount&&
   (item.decision==="REMOVED"||item.decision==="RETAINED_UNRESOLVED")&&typeof item.reason==="string"&&item.reason.trim().length>0&&
   (item.identityField===null||typeof item.identityField==="string"&&item.identityField.length>0);
 }))return false;
 if(new Set(decisions.map(decision=>(decision as Record<string,unknown>).sourceRowIndex)).size!==decisions.length)return false;
 if(resolution){
  const removed=decisions.filter(decision=>(decision as Record<string,unknown>).decision==="REMOVED").length;
  const unresolved=decisions.length-removed;
  if(resolution.sourceRowCount!==sourceRowCount||resolution.detected!==resolution.removed+resolution.retained||
     resolution.removed!==removed||resolution.unresolved>resolution.retained||
     (document.contractVersion===2&&(resolution.unresolved!==unresolved||decisions.length!==resolution.detected))||
     (document.contractVersion===1&&(unresolved>resolution.unresolved||decisions.length>resolution.detected))||
     decisions.some(decision=>(decision as Record<string,unknown>).identityField!==resolution.identityField))return false;
 }
 return true;
}

