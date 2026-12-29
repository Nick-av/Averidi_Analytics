import {dashboardDb} from '../../server/db';
import {requireWorkspaceRole,type VerifiedDashboardActor} from '../../server/workspace-access';
import {loadPreparedDatasetVersion} from '../../engines/ingestion/load-prepared';
import {interpretFinance,FINANCE_FIELD_ROLES,type FinanceFieldRole} from '../../engines/finance/interpret';
import {readFinanceConfiguration} from '../../engines/finance/configuration';

export async function getFinanceDatasetInterpretation(actor:VerifiedDashboardActor,workspaceId:string,datasetId:string,versionId:string){
 if(!await requireWorkspaceRole(actor,workspaceId,'VIEWER'))return {ok:false as const,error:'FORBIDDEN' as const};
 const dataset=await dashboardDb.dashboardDataset.findFirst({
  where:{id:datasetId,workspaceId,status:'READY'},
  select:{id:true,workspaceId:true,dashboardType:true,activeVersionId:true,activeVersion:{
   select:{id:true,sourceFormat:true,sourceWorksheetName:true,storageKey:true,fileSize:true,checksum:true,profile:true,importSummary:true,status:true,profiledAt:true}
  }}
 });
 if(!dataset||(dataset.dashboardType!==null&&dataset.dashboardType!=='FINANCIAL'))return {ok:false as const,error:'DATASET_UNAVAILABLE' as const};
 const version=dataset.activeVersion;
 if(!version||version.id!==versionId||dataset.activeVersionId!==versionId||version.status!=='READY'||!version.profiledAt)return {ok:false as const,error:'VERSION_CONFLICT' as const};
 const settings=version.importSummary&&typeof version.importSummary==='object'&&!Array.isArray(version.importSummary)?version.importSummary as Record<string,unknown>:{};
 const preserveTextFields=Array.isArray(settings.preserveTextFields)?settings.preserveTextFields.filter((value):value is string=>typeof value==='string'):[];
 const prepared=await loadPreparedDatasetVersion({dataset:{id:dataset.id,workspaceId:dataset.workspaceId},version,preserveTextFields});
 const configuration=readFinanceConfiguration((await dashboardDb.dashboardDatasetVersion.findUnique({where:{id:version.id},select:{semantics:true}}))?.semantics);
 const saved=configuration.versionId===version.id&&Array.isArray(configuration.confirmedMappings)?configuration.confirmedMappings:[];
 const overrides:Record<string,FinanceFieldRole>={};
 const overrideSources:Record<string,'AUTO'|'USER'>={};
 for(const item of saved){
  if(!item||typeof item!=='object'||Array.isArray(item))continue;
  const mapping=item as Record<string,unknown>;
  if(typeof mapping.sourceField==='string'&&typeof mapping.canonicalConcept==='string'&&FINANCE_FIELD_ROLES.includes(mapping.canonicalConcept as FinanceFieldRole)){overrides[mapping.sourceField]=mapping.canonicalConcept as FinanceFieldRole;overrideSources[mapping.sourceField]=mapping.confirmationSource==='AUTO'?'AUTO':'USER';}
 }
 return {ok:true as const,versionId,interpretation:interpretFinance(prepared,overrides,overrideSources)};
}
