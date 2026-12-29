import {recordWorkerEffect,workerArtifactId} from './effects';
import {workspaceQuotaUsage} from '../features/quotas/service';
import {dashboardGenerationDecision} from '../features/quotas/contracts';
import {generateDashboardConfig,recommendDashboardTemplates} from '../engines/generation/dashboard-templates';
import {validateGovernedDefinition} from '../features/analysis/views';
import {z} from 'zod';
import {Prisma} from '@prisma/client';
import {dashboardDb} from '../server/db';
import {loadAnalysisInput,prepareAnalysisInput,assertCurrentAnalysis} from '../features/analysis/service';
import {ANALYSIS_ENGINE_VERSION,OPERATIONS_ANALYSIS_ENGINE_VERSION,FINANCE_ANALYSIS_ENGINE_VERSION,MARKETING_ANALYSIS_ENGINE_VERSION,analyzeDashboardData} from '../engines/analysis/pipeline';
import type {DashboardProcessorJob} from './processors';
import {queueDatasetAlerts} from '../features/monitoring/service';
import {columnarEnabled,publishColumnarFrame} from '../engines/columnar/engine';
import {reportDashboardJobProgress} from './job-claim';
import {requiredMarketingQuestions,optionalMarketingQuestions} from '../engines/marketing/questions';
import {requiredOperationsQuestions,optionalOperationsQuestions} from '../engines/operation/questions';
import {calculateFinanceFromContract} from '../engines/finance/metrics';
import {prepareFinanceAnalysisConfirmation} from '../features/finance/preparation';
export const datasetAnalysisPayloadSchema=z.object({datasetId:z.string().min(1).max(128),versionId:z.string().min(1).max(128),semanticRevision:z.number().int().nonnegative(),template:z.enum(['SALES','EXECUTIVE','CUSTOMER','FINANCIAL','PRODUCT','MARKETING','OPERATIONS','INVENTORY','CUSTOM']).optional()}).strict();
export async function processDatasetAnalysisJob(job:DashboardProcessorJob,signal?:AbortSignal){
 signal?.throwIfAborted();
 const parsed=datasetAnalysisPayloadSchema.safeParse(job.payload);
 if(!parsed.success||!job.leaseToken)throw Error('INVALID_JOB_PAYLOAD');
 const p=parsed.data,input=await loadAnalysisInput(job.workspaceId,p.datasetId,p.versionId);
 if(input.version.semanticRevision!==p.semanticRevision)throw Error('SUPERSEDED_ANALYSIS');
 await reportDashboardJobProgress(job.id,job.leaseToken,20);
 const prepared=await prepareAnalysisInput(input);
 signal?.throwIfAborted();
 await reportDashboardJobProgress(job.id,job.leaseToken,35);
 const financeOwned=input.dataset.dashboardType?input.dataset.dashboardType==='FINANCIAL':p.template==='FINANCIAL';
 const marketingOwned=input.dataset.dashboardType?input.dataset.dashboardType==='MARKETING':p.template==='MARKETING';
 const operationsOwned=input.dataset.dashboardType?input.dataset.dashboardType==='OPERATIONS':p.template==='OPERATIONS';
 const analysisEngineVersion=financeOwned?FINANCE_ANALYSIS_ENGINE_VERSION:marketingOwned?MARKETING_ANALYSIS_ENGINE_VERSION:operationsOwned?OPERATIONS_ANALYSIS_ENGINE_VERSION:ANALYSIS_ENGINE_VERSION;
 const baseResult=analyzeDashboardData(prepared,p.versionId,input.confirmation,undefined,undefined,financeOwned?'FINANCE':marketingOwned?'MARKETING':operationsOwned?'OPERATIONS':'ALL');
 const result=financeOwned?{...baseResult,outcomes:[...baseResult.outcomes.filter(metric=>!['REVENUE','COST','PROFIT','GROSS_MARGIN'].includes(metric.key)),...calculateFinanceFromContract({prepared,versionId:p.versionId,confirmation:prepareFinanceAnalysisConfirmation(input.version.semantics,p.versionId),qualityStatus:baseResult.quality.status})]}:baseResult;
 signal?.throwIfAborted();
 await reportDashboardJobProgress(job.id,job.leaseToken,75);
 // Frames are published by the existing worker, never by read-only requests.
 // The same guarded database transaction below prevents stale revisions being attached.
 const frame=columnarEnabled()&&!financeOwned&&!operationsOwned?await publishColumnarFrame({workspaceId:job.workspaceId,datasetId:p.datasetId,versionId:p.versionId,
  semanticRevision:p.semanticRevision,engineVersion:analysisEngineVersion,sourceChecksum:input.version.checksum,prepared,confirmation:input.confirmation,signal}):undefined;
 signal?.throwIfAborted();
 const publishedResult={...result,...(frame?{frame}:{})};
 if(p.template)await reportDashboardJobProgress(job.id,job.leaseToken,85);
 const run=await dashboardDb.$transaction(async tx=>{
  await assertCurrentAnalysis(tx,job.workspaceId,p.datasetId,p.versionId,p.semanticRevision);
  const held=await tx.dashboardJob.updateMany({where:{id:job.id,workspaceId:job.workspaceId,status:'RUNNING',leaseToken:job.leaseToken,cancelRequestedAt:null,leaseExpiresAt:{gt:new Date()}},data:{leaseExpiresAt:new Date(Date.now()+300000)}});
  if(held.count!==1)throw Error('JOB_CANCELLED_OR_LEASE_LOST');
  const run=await tx.dashboardAnalysisRun.upsert({where:{versionId_semanticRevision_engineVersion:{versionId:p.versionId,semanticRevision:p.semanticRevision,engineVersion:analysisEngineVersion}},update:frame||financeOwned||operationsOwned?{result:JSON.parse(JSON.stringify(publishedResult)) as Prisma.InputJsonValue}:{},create:{workspaceId:job.workspaceId,datasetId:p.datasetId,versionId:p.versionId,semanticRevision:p.semanticRevision,engineVersion:analysisEngineVersion,sourceChecksum:input.version.checksum,status:financeOwned?'READY':result.quality.status==='PASS'?'READY':'BLOCKED',result:JSON.parse(JSON.stringify(publishedResult)) as Prisma.InputJsonValue}});
  let viewId:string|undefined,upgradeRequired=false,dashboardLimitReached=false;
  const rules=input.confirmation.metricRules;
  const mappedConcepts=new Set(input.confirmation.confirmedMappings.map(mapping=>mapping.canonicalConcept));
  const requiredQuestions:string[]=[];
  const optionalQuestionsUnanswered:string[]=[];
  if(p.template==='MARKETING'){
   requiredQuestions.push(...requiredMarketingQuestions(mappedConcepts,rules as unknown as Record<string,unknown>));
   optionalQuestionsUnanswered.push(...optionalMarketingQuestions(mappedConcepts,rules as unknown as Record<string,unknown>));
  }
  if(p.template==='OPERATIONS'){
   requiredQuestions.push(...requiredOperationsQuestions(rules as unknown as Record<string,unknown>));
   optionalQuestionsUnanswered.push(...optionalOperationsQuestions(mappedConcepts,rules as unknown as Record<string,unknown>));
  }
  const requiredQuestionsUnanswered=[...new Set(requiredQuestions)];
  const templateUnavailable=Boolean(p.template&&run.status==='READY'&&(!recommendDashboardTemplates(result.outcomes).some(t=>t.key===p.template&&t.available)||(['MARKETING','OPERATIONS'].includes(p.template)&&requiredQuestionsUnanswered.length>0)));
  if(p.template&&p.template!=='FINANCIAL'&&run.status==='READY'&&!templateUnavailable){
   const definition=validateGovernedDefinition(generateDashboardConfig(p.template,result.outcomes,undefined,false,false,false,result.dimensions.filter(d=>d.role!=='DATE'||Boolean(input.confirmation.metricRules.timezone))),result);
   const usage=await workspaceQuotaUsage(job.workspaceId,tx);
   const quota=usage.resources.find(x=>x.key==='dashboards');
   const decision=dashboardGenerationDecision(usage.planCode,quota?.remaining??null);
   if(decision==='UPGRADE_REQUIRED')upgradeRequired=true;
   else if(decision==='LIMIT_REACHED')dashboardLimitReached=true;
   else{
    viewId=workerArtifactId(job.id,'auto-dashboard');
    await tx.dashboardView.upsert({where:{id:viewId},update:{},create:{id:viewId,workspaceId:job.workspaceId,datasetId:p.datasetId,analysisId:run.id,name:definition.name,definition:definition as Prisma.InputJsonValue}});
   }
  }
  if(run.status==='READY')await queueDatasetAlerts(tx,job.workspaceId,p.datasetId,run.id);
  await recordWorkerEffect(tx,job,{analysisId:run.id,status:run.status,readyMetrics:result.outcomes.filter(m=>m.status==='READY').length,...(viewId?{viewId}:{}),...(templateUnavailable?{templateUnavailable:true}:{}),...(requiredQuestionsUnanswered.length?{requiredQuestionsUnanswered}:{}),...(optionalQuestionsUnanswered.length?{optionalQuestionsUnanswered}:{}),...(upgradeRequired?{upgradeRequired:true}:{}),...(dashboardLimitReached?{dashboardLimitReached:true}:{})},signal);
  return {run,viewId,templateUnavailable,requiredQuestionsUnanswered,optionalQuestionsUnanswered,upgradeRequired,dashboardLimitReached};
 });
 return {analysisId:run.run.id,status:run.run.status,readyMetrics:result.outcomes.filter(m=>m.status==='READY').length,...(run.viewId?{viewId:run.viewId}:{}),...(run.templateUnavailable?{templateUnavailable:true}:{}),...(run.requiredQuestionsUnanswered.length?{requiredQuestionsUnanswered:run.requiredQuestionsUnanswered}:{}),...(run.optionalQuestionsUnanswered.length?{optionalQuestionsUnanswered:run.optionalQuestionsUnanswered}:{}),...(run.upgradeRequired?{upgradeRequired:true}:{}),...(run.dashboardLimitReached?{dashboardLimitReached:true}:{})};
}
