import {isSalesEngineVersion,type SalesSnapshot} from '../../engines/sales/contracts';
import {calculateFinanceFromContract} from '../../engines/finance/metrics';
import {prepareFinanceAnalysisConfirmation} from '../finance/preparation';
import {readOperationsConfiguration} from '../../engines/operation/configuration';
import {operationsMetricRulesSchema} from '../../engines/operation/contracts';
import {workspacePolicy} from '../permissions/policy';
import {currentSourceQuality} from '../data-model/source-quality-status';
import {redactSourceQuality} from '../data-model/source-quality';
import {auditedWrite} from '../audit/service';
import {Prisma} from '@prisma/client';
import {createHash} from 'node:crypto';
import {dashboardDb} from '../../server/db';
import {readDashboardObject} from '../../server/storage';
import {requireWorkspaceRole,type VerifiedDashboardActor} from '../../server/workspace-access';
import {requireDashboardEntitlement} from '../subscriptions/entitlements';
import {type DashboardPreparedData} from '../../engines/ingestion/ingest';
import {loadPreparedDatasetVersion} from '../../engines/ingestion/load-prepared';
import {ANALYSIS_ENGINE_VERSION,OPERATIONS_ANALYSIS_ENGINE_VERSION,FINANCE_ANALYSIS_ENGINE_VERSION,MARKETING_ANALYSIS_ENGINE_VERSION,analysisEngineVersionForDashboard,analysisConfirmationSchema,analyzeDashboardData,retainedTextFields,type AnalysisQuery,type DashboardAnalysis} from '../../engines/analysis/pipeline';
import {columnarEnabled,readColumnarFrame,columnarMetricAnalysis} from '../../engines/columnar/engine';

export async function requireAnalysisAccess(actor:VerifiedDashboardActor,workspaceId:string,role:'EDITOR'|'VIEWER'){
 if(!await requireWorkspaceRole(actor,workspaceId,role))throw Error('FORBIDDEN');
 if(!await requireDashboardEntitlement(actor,workspaceId))throw Error('SUBSCRIPTION_REQUIRED');
}
export async function loadAnalysisInput(workspaceId:string,datasetId:string,versionId?:string){
 const dataset=await dashboardDb.dashboardDataset.findFirst({where:{id:datasetId,workspaceId,status:'READY'},include:{activeVersion:true}});
 const version=dataset?.activeVersion;
 if(!version||version.status!=='READY'||!version.profiledAt)throw Error('DATASET_UNAVAILABLE');
 if(versionId&&versionId!==version.id)throw Error('VERSION_CONFLICT');
 let confirmation:import('../../engines/analysis/query-contracts').AnalysisConfirmation;
 if(dataset.dashboardType==='FINANCIAL'){
  // Finance validates its own contract; this cast is only the legacy shared
  // orchestration envelope used for dimensions, filters and quality metadata.
  confirmation=prepareFinanceAnalysisConfirmation(version.semantics,version.id) as unknown as import('../../engines/analysis/query-contracts').AnalysisConfirmation;
 }else if(dataset.dashboardType==='MARKETING'){
  const {prepareMarketingAnalysisConfirmation}=await import('../marketing/preparation');
  confirmation=prepareMarketingAnalysisConfirmation(version.semantics,version.id);
 }else{
  const root=version.semantics&&typeof version.semantics==='object'&&!Array.isArray(version.semantics)?version.semantics as Record<string,unknown>:{};
  const operations=dataset.dashboardType==='OPERATIONS'?readOperationsConfiguration(version.semantics):null;
  if(operations&&Array.isArray(operations.confirmedMappings)&&operations.confirmedMappings.length>0&&operations.versionId!==version.id)throw Error('CONFIRMATION_REQUIRED');
  const confirmationSource=operations?{...root,
   confirmedMappings:operations.confirmedMappings??root.confirmedMappings,
   metricRules:operations.metricRules
  }:version.semantics;
  const domainRules=operations?operationsMetricRulesSchema.safeParse(operations.metricRules):null;
  const parsed=analysisConfirmationSchema.safeParse(confirmationSource);
  if((operations&&(!domainRules?.success||domainRules.data.versionId!==version.id))||!parsed.success||parsed.data.metricRules.versionId!==version.id)throw Error('CONFIRMATION_REQUIRED');
  confirmation=parsed.data;
 }
 return {dataset,version,confirmation};
}
export async function prepareAnalysisInput(input:Awaited<ReturnType<typeof loadAnalysisInput>>&{salesProfile?:SalesSnapshot;result?:DashboardAnalysis;run?:{engineVersion:number}}){
 const {version,dataset,confirmation}=input;
 if(columnarEnabled()&&input.result?.frame?.formatVersion===3){
  const frame=input.result.frame;
  const expectedProjection=input.salesProfile?'SALES_PROJECTED':'SOURCE';
  if(frame.projection!==expectedProjection)throw Error('STALE_ANALYSIS');
  // Bind this frame to the selected analysis run, including its Sales engine id.
  // Source frames and Sales-projected frames must never share an object identity.
  const prepared=await readColumnarFrame(frame,{workspaceId:dataset.workspaceId,datasetId:dataset.id,
   versionId:version.id,semanticRevision:version.semanticRevision,sourceChecksum:version.checksum,
   engineVersion:input.run?.engineVersion??ANALYSIS_ENGINE_VERSION,projection:expectedProjection});
  return prepared;
 }
 const importSummary=version.importSummary&&typeof version.importSummary==='object'&&!Array.isArray(version.importSummary)?version.importSummary as Record<string,unknown>:{};
 const originalTextFields=Array.isArray(importSummary.preserveTextFields)?importSummary.preserveTextFields.filter((value):value is string=>typeof value==='string'):[];
 const preservation=[...new Set([...originalTextFields,...retainedTextFields(confirmation)])].filter(name=>name!==input.salesProfile?.projection.lineKey?.field);
 const prepared=await loadPreparedDatasetVersion({dataset,version,preserveTextFields:preservation,excludeField:input.salesProfile?.projection.lineKey?.field});
 if(!input.salesProfile)return prepared;
 const {prepareSalesProjection}=await import('../sales/preparation');
 return prepareSalesProjection(prepared,input.salesProfile);
}
function requireDashboardTemplate(value:string){const allowed=['SALES','EXECUTIVE','CUSTOMER','FINANCIAL','PRODUCT','MARKETING','OPERATIONS','INVENTORY','CUSTOM'] as const;if(!allowed.some(v=>v===value))throw Error('INVALID_VIEW');return value as typeof allowed[number];}
export async function requestDatasetAnalysis(actor:VerifiedDashboardActor,workspaceId:string,datasetId:string,versionId:string,template?:string){
 await requireAnalysisAccess(actor,workspaceId,'EDITOR');
 const {dataset,version}=await loadAnalysisInput(workspaceId,datasetId,versionId);
 const selected=template?requireDashboardTemplate(template):undefined;
 if(selected){const {assertCustomPermission}=await import('../permissions/policy');await assertCustomPermission(actor,workspaceId,'views.manage');}
 const payload={datasetId,versionId:version.id,semanticRevision:version.semanticRevision,...(selected?{template:selected}:{})};
 const engineVersion=analysisEngineVersionForDashboard(dataset.dashboardType,selected);
 const key=`analysis_${version.id}_${version.semanticRevision}_${engineVersion}${selected?'_auto_'+selected:''}`;
 const job=await auditedWrite(actor,tx=>tx.dashboardJob.upsert({where:{workspaceId_idempotencyKey:{workspaceId,idempotencyKey:key}},update:{},create:{workspaceId,kind:'DATASET_ANALYZE',payload,idempotencyKey:key}}));
 if(['FAILED','CANCELLED'].includes(job.status))await auditedWrite(actor,tx=>tx.dashboardJob.updateMany({where:{id:job.id,workspaceId,status:job.status},data:{status:'QUEUED',attempts:0,cancelRequestedAt:null,finishedAt:null,availableAt:new Date(),lastError:null}}));
 return {jobId:job.id,status:job.status};
}
export async function readDatasetAnalysis(actor:VerifiedDashboardActor,workspaceId:string,datasetId:string,versionId?:string,template?:string){
 await requireAnalysisAccess(actor,workspaceId,'VIEWER');
 const dataset=await dashboardDb.dashboardDataset.findFirst({where:{id:datasetId,workspaceId,status:'READY'},include:{activeVersion:true}});
 if(!dataset?.activeVersion)throw Error('DATASET_UNAVAILABLE');
 const v=dataset.activeVersion;
 if(versionId&&versionId!==v.id)throw Error('VERSION_CONFLICT');
 const selected=template?requireDashboardTemplate(template):undefined;
 const engineVersion=analysisEngineVersionForDashboard(dataset.dashboardType,selected);
 const run=await dashboardDb.dashboardAnalysisRun.findUnique({where:{versionId_semanticRevision_engineVersion:{versionId:v.id,semanticRevision:v.semanticRevision,engineVersion}}});
 const analysisKey=`analysis_${v.id}_${v.semanticRevision}_${engineVersion}${selected?'_auto_'+selected:''}`;
 const job=await dashboardDb.dashboardJob.findFirst({where:{workspaceId,idempotencyKey:analysisKey},select:{id:true,status:true,progress:true,result:true,payload:true}});
 const quality=await currentSourceQuality({workspaceId,datasetId,versionId:v.id,status:v.status,profile:v.profile,semanticRevision:v.semanticRevision,checksum:v.checksum,analysisStatus:run?.status});
 const publicResult=run?{...run.result as unknown as DashboardAnalysis}:null;
 if(publicResult)delete publicResult.frame;
 return {qualityAssessment:(await workspacePolicy(actor.userId,workspaceId))?.permissions.includes('datasets.read')?quality:redactSourceQuality(quality),analysis:run?{id:run.id,versionId:run.versionId,status:run.status,createdAt:run.createdAt,...publicResult}:null,job};
}
export async function currentAnalysis(workspaceId:string,datasetId:string,analysisId:string){
 const run=await dashboardDb.dashboardAnalysisRun.findFirst({where:{id:analysisId,workspaceId,datasetId,status:'READY'}});
 if(!run)throw Error('STALE_ANALYSIS');
 if(isSalesEngineVersion(run.engineVersion)){
  const {loadCurrentSalesAnalysis}=await import('../sales/preparation');
  return loadCurrentSalesAnalysis(workspaceId,datasetId,run as {id:string;versionId:string;semanticRevision:number;sourceChecksum:string;engineVersion:number;result:unknown});
 }
 const input=await loadAnalysisInput(workspaceId,datasetId);
 const expectedEngineVersion=input.dataset.dashboardType?analysisEngineVersionForDashboard(input.dataset.dashboardType):
  run.engineVersion===OPERATIONS_ANALYSIS_ENGINE_VERSION?OPERATIONS_ANALYSIS_ENGINE_VERSION:
  run.engineVersion===FINANCE_ANALYSIS_ENGINE_VERSION?FINANCE_ANALYSIS_ENGINE_VERSION:
  run.engineVersion===MARKETING_ANALYSIS_ENGINE_VERSION?MARKETING_ANALYSIS_ENGINE_VERSION:ANALYSIS_ENGINE_VERSION;
 if(run.engineVersion!==expectedEngineVersion||run.versionId!==input.version.id||run.semanticRevision!==input.version.semanticRevision||run.sourceChecksum!==input.version.checksum)throw Error('STALE_ANALYSIS');
 return {...input,run,result:run.result as unknown as DashboardAnalysis};
}
export async function calculateAnalysisQuery(actor:VerifiedDashboardActor,workspaceId:string,datasetId:string,analysisId:string,query:AnalysisQuery){
 await requireAnalysisAccess(actor,workspaceId,'VIEWER');
 const input=await currentAnalysis(workspaceId,datasetId,analysisId);
 const prepared=await prepareAnalysisInput(input);
 // The persisted result is the governed unfiltered analysis of this exact
 // version and confirmation. Do not recompute it from row arrays for each
 // read: DuckDB owns the derived core expression values.
 const reuseUnfiltered=columnarEnabled()&&input.result.frame?.formatVersion===3&&
  query.filters.length===0&&!query.compare&&!query.comparison;
 if(input.dataset.dashboardType==='OPERATIONS'||input.run.engineVersion===OPERATIONS_ANALYSIS_ENGINE_VERSION){
  const result=analyzeDashboardData(prepared,input.version.id,input.confirmation,query,undefined,'OPERATIONS');
  return {...input,prepared,result};
 }
 if(input.dataset.dashboardType==='MARKETING'||input.run.engineVersion===MARKETING_ANALYSIS_ENGINE_VERSION){
  const result=analyzeDashboardData(prepared,input.version.id,input.confirmation,query,undefined,'MARKETING');
  return {...input,prepared,result};
 }
 if(input.dataset.dashboardType==='FINANCIAL'||input.run.engineVersion===FINANCE_ANALYSIS_ENGINE_VERSION){
  const base=analyzeDashboardData(prepared,input.version.id,input.confirmation,query,undefined,'FINANCE');
  const financeConfirmation=prepareFinanceAnalysisConfirmation(input.version.semantics,input.version.id);
  const result={...base,outcomes:calculateFinanceFromContract({prepared,versionId:input.version.id,confirmation:financeConfirmation,qualityStatus:base.quality.status,query})};
  return {...input,prepared,result};
 }
 const reference=reuseUnfiltered
  ?{...input.result,frame:undefined}
  :analyzeDashboardData(prepared,input.version.id,input.confirmation,query);
 const result=await columnarMetricAnalysis(input.result.frame,{
  workspaceId,datasetId,versionId:input.version.id,
  semanticRevision:input.version.semanticRevision,sourceChecksum:input.version.checksum,
  engineVersion:input.run.engineVersion,projection:'salesProfile' in input?'SALES_PROJECTED':'SOURCE'
 },input.confirmation,query,reference);
 return {...input,prepared,result};
}
export async function assertCurrentAnalysis(tx:Prisma.TransactionClient,workspaceId:string,datasetId:string,versionId:string,revision:number){
 // A confirmation write, new active version or archive cannot race a published run/view.
 await tx.$queryRaw`SELECT id FROM "DashboardDataset" WHERE id=${datasetId} AND "workspaceId"=${workspaceId} FOR UPDATE`;
 await tx.$queryRaw`SELECT id FROM "DashboardDatasetVersion" WHERE id=${versionId} FOR UPDATE`;
 const current=await tx.dashboardDataset.findFirst({where:{id:datasetId,workspaceId,status:'READY',activeVersionId:versionId}});
 const version=await tx.dashboardDatasetVersion.findFirst({where:{id:versionId,datasetId,status:'READY',semanticRevision:revision}});
 if(!current||!version)throw Error('SUPERSEDED_ANALYSIS');
}
