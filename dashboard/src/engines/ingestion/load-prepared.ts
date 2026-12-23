import {createHash} from 'node:crypto';
import {readDashboardObject,dashboardStorageKey,dashboardWorkspaceArtifactKey} from '../../server/storage';
import {prepareDashboardFile,type DashboardPreparedData,type DashboardRow} from './ingest';
import {isPreparedDatasetManifest} from './prepared-manifest';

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
  let rawRows:unknown,rows:unknown;try{rawRows=JSON.parse(rawBytes.toString('utf8'));rows=JSON.parse(processedBytes.toString('utf8'))}catch{throw Error('PREPARED_ARTIFACT_INVALID')}
  const isRows=(value:unknown):value is DashboardRow[]=>Array.isArray(value)&&value.every(row=>!!row&&typeof row==='object'&&!Array.isArray(row)&&Object.values(row as Record<string,unknown>).every(cell=>cell===null||typeof cell==='string'||typeof cell==='number'||typeof cell==='boolean'));
  if(!isRows(rawRows)||!isRows(rows)||rows.length!==manifest.data.rowCount||rawRows.length!==manifest.data.rowCount)throw Error('PREPARED_ARTIFACT_INVALID');
  if(createHash('sha256').update(JSON.stringify(rows)).digest('hex')!==manifest.data.contentHash)throw Error('PREPARED_CONTENT_HASH_MISMATCH');
  const provenance=manifest.quality.profile.provenance as Record<string,unknown>;
  if(createHash('sha256').update(JSON.stringify(rawRows)).digest('hex')!==provenance.rawContentHash)throw Error('PREPARED_RAW_CONTENT_HASH_MISMATCH');
  if(manifest.data.columns.some(column=>!rows.every(row=>Object.prototype.hasOwnProperty.call(row,column.name))))throw Error('PREPARED_SCHEMA_MISMATCH');
  return {rows,rawRows,columns:manifest.data.columns,profile:manifest.quality.profile,preview:rows.slice(0,20),duplicateCount:manifest.quality.duplicateCount,contentHash:manifest.data.contentHash} satisfies DashboardPreparedData;
 }
 if(!['CSV','JSON','XLSX'].includes(version.sourceFormat))throw Error('SOURCE_FORMAT_UNAVAILABLE');
 const bytes=await readDashboardObject(version.storageKey);
 if(BigInt(bytes.length)!==version.fileSize||createHash('sha256').update(bytes).digest('hex')!==version.checksum)throw Error('SOURCE_INTEGRITY_FAILURE');
 const configured=settings.csvDelimiter;
 const delimiter=configured===','||configured===';'||configured==='\\t'?configured:undefined;
 const configuredFields=Array.isArray(settings.preserveTextFields)?settings.preserveTextFields.filter((v):v is string=>typeof v==='string'):[];
 const preserve=input.preserveAllText?'ALL':[...new Set([...configuredFields,...(input.preserveTextFields??[])])].filter(field=>field!==input.excludeField);
 const prepared=await prepareDashboardFile({bytes,fileName:'source.'+version.sourceFormat.toLowerCase(),worksheetName:version.sourceWorksheetName??undefined,...(delimiter?{csvDelimiter:delimiter}:{}),preserveTextFields:preserve==='ALL'?undefined:preserve,preserveAllText:preserve==='ALL'});
 return prepared;
}
