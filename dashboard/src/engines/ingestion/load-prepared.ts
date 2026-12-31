import {createHash} from 'node:crypto';
import {readDashboardObject,dashboardStorageKey,dashboardWorkspaceArtifactKey} from '../../server/storage';
import {prepareDashboardFile,type DashboardPreparedData,type DashboardRow} from './ingest';
import {isPreparedDatasetManifest,isDuplicateDecisionDocument} from './prepared-manifest';

type DatasetIdentity={id:string;workspaceId:string};
type VersionIdentity={
 id:string;sourceFormat:string;sourceWorksheetName:string|null;storageKey:string;
 fileSize:bigint;checksum:string;profile:unknown;importSummary:unknown;
};
export async function loadPreparedDatasetVersion(input:{
 dataset:DatasetIdentity;version:VersionIdentity;preserveTextFields?:readonly string[];
 preserveAllText?:boolean;excludeField?:string;
}):Promise<DashboardPreparedData>{
 const {dataset,version}=input;
 if(version.storageKey!==dashboardStorageKey(dataset.workspaceId,dataset.id,version.id))throw Error('SOURCE_INTEGRITY_FAILURE');
 const storedProfile=version.profile&&typeof version.profile==='object'&&!Array.isArray(version.profile)?version.profile as Record<string,unknown>:{};
 const artifactSet=storedProfile.artifacts&&typeof storedProfile.artifacts==='object'&&!Array.isArray(storedProfile.artifacts)?storedProfile.artifacts as Record<string,unknown>:{};
 const settings=version.importSummary&&typeof version.importSummary==='object'&&!Array.isArray(version.importSummary)?version.importSummary as Record<string,unknown>:{};
 const marker=settings.preparedDatasetFormat;
 const canonical=marker!==undefined;
 if(canonical&&(!marker||typeof marker!=='object'||Array.isArray(marker)||(marker as Record<string,unknown>).contract!=='averidi.studio.prepared-dataset'||(marker as Record<string,unknown>).contractVersion!==1||(marker as Record<string,unknown>).mode!=='CANONICAL'))throw Error('PREPARED_FORMAT_MARKER_INVALID');
 // Input provenance is optional for older canonical versions, but when present it
 // must be complete and well-formed before downstream analysis can consume it.
 const inputProvenance=settings.inputProvenance;
 if(inputProvenance!==undefined){
  if(!inputProvenance||typeof inputProvenance!=='object'||Array.isArray(inputProvenance))throw Error('PREPARED_INPUT_PROVENANCE_INVALID');
  const provenance=inputProvenance as Record<string,unknown>;
  if(provenance.version!==1||typeof provenance.sourceChecksum!=='string'||!/^[a-f0-9]{64}$/i.test(provenance.sourceChecksum)||
     !Number.isSafeInteger(provenance.sourceBytes)||Number(provenance.sourceBytes)<1||
     typeof provenance.rawContentHash!=='string'||!/^[a-f0-9]{64}$/i.test(provenance.rawContentHash)||
     typeof provenance.preparedContentHash!=='string'||!/^[a-f0-9]{64}$/i.test(provenance.preparedContentHash)||
     !Number.isSafeInteger(provenance.inputRows)||Number(provenance.inputRows)<1||
     (provenance.parentVersionId!==undefined&&(typeof provenance.parentVersionId!=='string'||!provenance.parentVersionId.length)))
   throw Error('PREPARED_INPUT_PROVENANCE_INVALID');
 }
 const manifestRef=artifactSet.manifest&&typeof artifactSet.manifest==='object'&&!Array.isArray(artifactSet.manifest)?artifactSet.manifest as Record<string,unknown>:null;
 const hasArtifactRefs=['raw','processed'].some(name=>artifactSet[name]!==undefined);
 if(!canonical&&hasArtifactRefs&&!manifestRef)throw Error('PREPARED_MANIFEST_REQUIRED');
 if(canonical&&!manifestRef)throw Error('PREPARED_MANIFEST_REQUIRED');
 const legacy=!canonical&&!manifestRef;
 if(!legacy&&!manifestRef)throw Error('PREPARED_MANIFEST_REQUIRED');
 if(manifestRef){
  const manifestKey=dashboardWorkspaceArtifactKey('processed',dataset.workspaceId,version.id+'-manifest');
  if(manifestRef.key!==manifestKey||typeof manifestRef.checksum!=='string'||!Number.isSafeInteger(manifestRef.bytes)||Number(manifestRef.bytes)<0)throw Error('PREPARED_MANIFEST_INVALID');
  const manifestBytes=await readDashboardObject(manifestKey);
  if(manifestBytes.length!==manifestRef.bytes||createHash('sha256').update(manifestBytes).digest('hex')!==manifestRef.checksum)throw Error('PREPARED_MANIFEST_INTEGRITY_FAILURE');
  let parsed:unknown;try{parsed=JSON.parse(manifestBytes.toString('utf8'))}catch{throw Error('PREPARED_MANIFEST_INVALID')}
  if(!isPreparedDatasetManifest(parsed))throw Error('PREPARED_MANIFEST_INVALID');
  const manifest=parsed;
  if(manifest.identity.workspaceId!==dataset.workspaceId||manifest.identity.datasetId!==dataset.id||manifest.identity.versionId!==version.id||manifest.source.checksum!==version.checksum||manifest.source.sizeBytes!==version.fileSize.toString()||manifest.source.format!==version.sourceFormat||manifest.source.worksheetName!==(version.sourceWorksheetName??null))throw Error('PREPARED_MANIFEST_VERSION_CONFLICT');
  const readArtifact=async(ref:{key:string;checksum:string;bytes:number})=>{const bytes=await readDashboardObject(ref.key);if(bytes.length!==ref.bytes||createHash('sha256').update(bytes).digest('hex')!==ref.checksum)throw Error('PREPARED_ARTIFACT_INTEGRITY_FAILURE');return bytes;};
  if(!artifactSet.raw||!artifactSet.processed)throw Error('PREPARED_ARTIFACT_REFERENCE_MISSING');
  const rawRef=manifest.artifacts.raw,processedRef=manifest.artifacts.processed;
  const expectedRawKey=dashboardWorkspaceArtifactKey('processed',dataset.workspaceId,version.id+'-raw');
  const expectedProcessedKey=dashboardWorkspaceArtifactKey('processed',dataset.workspaceId,version.id+'-normalized');
  const storedRaw=artifactSet.raw&&typeof artifactSet.raw==='object'&&!Array.isArray(artifactSet.raw)?artifactSet.raw as Record<string,unknown>:null;
  const storedProcessed=artifactSet.processed&&typeof artifactSet.processed==='object'&&!Array.isArray(artifactSet.processed)?artifactSet.processed as Record<string,unknown>:null;
  if(rawRef.key!==expectedRawKey||processedRef.key!==expectedProcessedKey||!storedRaw||!storedProcessed||storedRaw.key!==rawRef.key||storedRaw.checksum!==rawRef.checksum||storedRaw.bytes!==rawRef.bytes||storedProcessed.key!==processedRef.key||storedProcessed.checksum!==processedRef.checksum||storedProcessed.bytes!==processedRef.bytes)throw Error('PREPARED_ARTIFACT_REFERENCE_CONFLICT');
  const [rawBytes,processedBytes]=await Promise.all([readArtifact(rawRef),readArtifact(processedRef)]);
  let correctionLog:NonNullable<DashboardPreparedData['correctionLog']>|undefined;
  const correctionRef=manifest.artifacts.corrections;
  if(correctionRef){
   const expectedCorrectionKey=dashboardWorkspaceArtifactKey('processed',dataset.workspaceId,version.id+'-corrections');
   const storedCorrection=artifactSet.corrections&&typeof artifactSet.corrections==='object'&&!Array.isArray(artifactSet.corrections)?artifactSet.corrections as Record<string,unknown>:null;
   if(correctionRef.key!==expectedCorrectionKey||!storedCorrection||storedCorrection.key!==correctionRef.key||storedCorrection.checksum!==correctionRef.checksum||storedCorrection.bytes!==correctionRef.bytes)throw Error('PREPARED_CORRECTION_REFERENCE_CONFLICT');
   const correctionBytes=await readArtifact(correctionRef);
   let correctionDocument:unknown;try{correctionDocument=JSON.parse(correctionBytes.toString('utf8'))}catch{throw Error('PREPARED_CORRECTION_ARTIFACT_INVALID')}
   if(!correctionDocument||typeof correctionDocument!=='object'||Array.isArray(correctionDocument))throw Error('PREPARED_CORRECTION_ARTIFACT_INVALID');
   const document=correctionDocument as Record<string,unknown>;
   if(document.contract!=='averidi.studio.preparation-corrections'||document.contractVersion!==1||document.sourceVersionId!==version.id||
      document.rawContentHash!==createHash('sha256').update(rawBytes).digest('hex')||document.processedContentHash!==createHash('sha256').update(processedBytes).digest('hex')||!Array.isArray(document.corrections))throw Error('PREPARED_CORRECTION_ARTIFACT_INVALID');
   const validCorrection=(value:unknown)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Number.isSafeInteger((value as Record<string,unknown>).recordIndex)&&Number((value as Record<string,unknown>).recordIndex)>=0&&typeof (value as Record<string,unknown>).field==='string'&&['BLANK_NORMALIZED','TEXT_TRIMMED','TYPE_CONVERTED','TYPE_INVALIDATED'].includes(String((value as Record<string,unknown>).kind))&&['NUMBER','DATE','BOOLEAN','TEXT'].includes(String((value as Record<string,unknown>).dataType));
   if(!document.corrections.every(validCorrection))throw Error('PREPARED_CORRECTION_ARTIFACT_INVALID');
   correctionLog=document.corrections as NonNullable<DashboardPreparedData['correctionLog']>;
  }
  let duplicateDecisions:DashboardPreparedData['duplicateDecisions'];
  let duplicateDecisionDocument:unknown;
  const duplicateRef=manifest.artifacts.duplicates;
  if(duplicateRef){
   const expectedDuplicateKey=dashboardWorkspaceArtifactKey('processed',dataset.workspaceId,version.id+'-duplicates');
   const storedDuplicate=artifactSet.duplicates&&typeof artifactSet.duplicates==='object'&&!Array.isArray(artifactSet.duplicates)?artifactSet.duplicates as Record<string,unknown>:null;
   if(duplicateRef.key!==expectedDuplicateKey||!storedDuplicate||storedDuplicate.key!==duplicateRef.key||storedDuplicate.checksum!==duplicateRef.checksum||storedDuplicate.bytes!==duplicateRef.bytes)throw Error('PREPARED_DUPLICATE_REFERENCE_CONFLICT');
   const duplicateBytes=await readArtifact(duplicateRef);
   let duplicateDocument:unknown;try{duplicateDocument=JSON.parse(duplicateBytes.toString('utf8'))}catch{throw Error('PREPARED_DUPLICATE_ARTIFACT_INVALID')}
   if(!duplicateDocument||typeof duplicateDocument!=='object'||Array.isArray(duplicateDocument))throw Error('PREPARED_DUPLICATE_ARTIFACT_INVALID');
   const document=duplicateDocument as Record<string,unknown>;
   if(!isDuplicateDecisionDocument(document,version.id,Number((manifest.quality.profile.provenance as Record<string,unknown>).sourceRowCount)))throw Error('PREPARED_DUPLICATE_ARTIFACT_INVALID');
   duplicateDecisionDocument=document;
   duplicateDecisions=document.decisions as NonNullable<DashboardPreparedData['duplicateDecisions']>;
  }
  let rawRows:unknown,rows:unknown;try{rawRows=JSON.parse(rawBytes.toString('utf8'));rows=JSON.parse(processedBytes.toString('utf8'))}catch{throw Error('PREPARED_ARTIFACT_INVALID')}
  const isRows=(value:unknown):value is DashboardRow[]=>Array.isArray(value)&&value.every(row=>!!row&&typeof row==='object'&&!Array.isArray(row)&&Object.values(row as Record<string,unknown>).every(cell=>cell===null||typeof cell==='string'||typeof cell==='number'||typeof cell==='boolean'));
  if(!isRows(rawRows)||!isRows(rows)||rows.length!==manifest.data.rowCount||rawRows.length<rows.length)throw Error('PREPARED_ARTIFACT_INVALID');
  if(correctionLog?.some(change=>change.recordIndex>=rawRows.length))throw Error('PREPARED_CORRECTION_LINEAGE_INVALID');
  if(duplicateDecisions?.some(decision=>decision.sourceRowIndex<0||decision.sourceRowIndex>=rawRows.length))throw Error('PREPARED_DUPLICATE_LINEAGE_INVALID');
  if(createHash('sha256').update(JSON.stringify(rows)).digest('hex')!==manifest.data.contentHash)throw Error('PREPARED_CONTENT_HASH_MISMATCH');
  const provenance=manifest.quality.profile.provenance as Record<string,unknown>;
  if(createHash('sha256').update(JSON.stringify(rawRows)).digest('hex')!==provenance.rawContentHash)throw Error('PREPARED_RAW_CONTENT_HASH_MISMATCH');
  if(provenance.sourceRowCount!==undefined){if(provenance.sourceRowCount!==rawRows.length||!Array.isArray(provenance.preparedSourceRowIndexes)||provenance.preparedSourceRowIndexes.length!==rows.length||provenance.preparedSourceRowIndexes.some((index:unknown)=>!Number.isSafeInteger(index)||Number(index)<0||Number(index)>=rawRows.length)||new Set(provenance.preparedSourceRowIndexes).size!==rows.length)throw Error('PREPARED_ROW_LINEAGE_INVALID');}else if(rawRows.length!==rows.length)throw Error('PREPARED_ROW_LINEAGE_MISSING');
  if(manifest.data.columns.some(column=>!rows.every(row=>Object.prototype.hasOwnProperty.call(row,column.name))))throw Error('PREPARED_SCHEMA_MISMATCH');
  const duplicateResolution=manifest.quality.profile.duplicateResolution;
  if(duplicateResolution!==undefined){
   if(!duplicateResolution||typeof duplicateResolution!=='object'||Array.isArray(duplicateResolution))throw Error('PREPARED_DUPLICATE_METADATA_INVALID');
   const duplicate=duplicateResolution as Record<string,unknown>;
   if(!['detected','removed','retained','unresolved','sourceRowCount'].every(key=>Number.isSafeInteger(duplicate[key])&&Number(duplicate[key])>=0)||duplicate.sourceRowCount!==rawRows.length||Number(duplicate.detected)!==Number(duplicate.removed)+Number(duplicate.retained)||Number(duplicate.unresolved)>Number(duplicate.retained)||(duplicate.identityField!==null&&typeof duplicate.identityField!=='string'))throw Error('PREPARED_DUPLICATE_METADATA_INVALID');
   const resolution={detected:Number(duplicate.detected),removed:Number(duplicate.removed),retained:Number(duplicate.retained),unresolved:Number(duplicate.unresolved),identityField:duplicate.identityField as string|null,sourceRowCount:Number(duplicate.sourceRowCount)};
   if(!duplicateDecisions||!duplicateDecisionDocument||!isDuplicateDecisionDocument(duplicateDecisionDocument,version.id,rawRows.length,resolution))throw Error('PREPARED_DUPLICATE_METADATA_INVALID');
   const kept=new Set((provenance.preparedSourceRowIndexes as number[])??[]);
   for(const decision of duplicateDecisions){
    if(decision.decision==='REMOVED'&&kept.has(decision.sourceRowIndex)||decision.decision==='RETAINED_UNRESOLVED'&&!kept.has(decision.sourceRowIndex))throw Error('PREPARED_DUPLICATE_LINEAGE_INVALID');
   }
   const removedIndexes=new Set(duplicateDecisions.filter(decision=>decision.decision==='REMOVED').map(decision=>decision.sourceRowIndex));
   if(removedIndexes.size!==Number(duplicate.removed)||rawRows.some((_,index)=>kept.has(index)===removedIndexes.has(index)))throw Error('PREPARED_DUPLICATE_LINEAGE_INVALID');
  }
  return {rows,rawRows,columns:manifest.data.columns,profile:manifest.quality.profile,preview:rows.slice(0,20),duplicateCount:manifest.quality.duplicateCount,contentHash:manifest.data.contentHash,...(correctionLog?{correctionLog}:{}),...(manifest.quality.profile.duplicateResolution?{duplicateResolution:manifest.quality.profile.duplicateResolution as DashboardPreparedData['duplicateResolution']}:{ }),...(duplicateDecisions?{duplicateDecisions}:{})} satisfies DashboardPreparedData;
 }
 if(!['CSV','JSON','XLSX'].includes(version.sourceFormat))throw Error('SOURCE_FORMAT_UNAVAILABLE');
 const bytes=await readDashboardObject(version.storageKey);
 if(BigInt(bytes.length)!==version.fileSize||createHash('sha256').update(bytes).digest('hex')!==version.checksum)throw Error('SOURCE_INTEGRITY_FAILURE');
 const configured=settings.csvDelimiter;
 const delimiter=configured===','||configured===';'?configured:configured==='\\t'?'\t':undefined;
 const configuredFields=Array.isArray(settings.preserveTextFields)?settings.preserveTextFields.filter((v):v is string=>typeof v==='string'):[];
 const preserve=input.preserveAllText?'ALL':[...new Set([...configuredFields,...(input.preserveTextFields??[])])].filter(field=>field!==input.excludeField);
 const prepared=await prepareDashboardFile({bytes,fileName:'source.'+version.sourceFormat.toLowerCase(),worksheetName:version.sourceWorksheetName??undefined,...(delimiter?{csvDelimiter:delimiter}:{}),preserveTextFields:preserve==='ALL'?undefined:preserve,preserveAllText:preserve==='ALL',stage:"PREPARED_FALLBACK"});
 return prepared;
}
