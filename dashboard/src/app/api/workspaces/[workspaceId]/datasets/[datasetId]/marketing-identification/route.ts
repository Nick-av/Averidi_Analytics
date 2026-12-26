import {NextResponse} from 'next/server';
import {enforceWorkspacePermission} from '../../../../../../../features/permissions/http';
import {getAuthenticatedDashboardActor} from '../../../../../../../server/auth-boundary';
import {dashboardSameOrigin} from '../../../../../../../server/request-origin';
import {analysisHttpError} from '../../../../../../../features/analysis/http';
import {requireAnalysisAccess} from '../../../../../../../features/analysis/service';
import {assertCustomPermission} from '../../../../../../../features/permissions/policy';
import {dashboardDb} from '../../../../../../../server/db';
import {loadPreparedDatasetVersion} from '../../../../../../../engines/ingestion/load-prepared';
import {interpretMarketing} from '../../../../../../../engines/marketing/interpret';
import {MARKETING_BASE_FIELD_CONCEPTS,MARKETING_FIELD_CONCEPTS,type MarketingConcept} from '../../../../../../../engines/marketing/contracts';

type Ctx={params:Promise<{workspaceId:string;datasetId:string}>};
const noStore={'Cache-Control':'private, no-store'};
export async function GET(request:Request,context:Ctx){
 const denied=await enforceWorkspacePermission(request,context,'analysis.manage');if(denied)return denied;
 if(!dashboardSameOrigin(request))return NextResponse.json({error:'CROSS_ORIGIN_REQUEST'},{status:403,headers:noStore});
 const actor=await getAuthenticatedDashboardActor(request);if(!actor)return NextResponse.json({error:'UNAUTHORIZED'},{status:401,headers:noStore});
 try{
  const {workspaceId,datasetId}=await context.params;
  await requireAnalysisAccess(actor,workspaceId,'EDITOR');
  await assertCustomPermission(actor,workspaceId,'datasets.read');
  const dataset=await dashboardDb.dashboardDataset.findFirst({where:{id:datasetId,workspaceId,status:'READY'},include:{activeVersion:true}});
  const version=dataset?.activeVersion;
  if(!dataset||!version||version.status!=='READY'||!version.profiledAt)throw Error('DATASET_UNAVAILABLE');
  const requested=new URL(request.url).searchParams.get('versionId');
  if(requested&&requested!==version.id)throw Error('VERSION_CONFLICT');
  const prepared=await loadPreparedDatasetVersion({dataset,version});
  const allowedConcepts=new Set<string>([...MARKETING_BASE_FIELD_CONCEPTS,...MARKETING_FIELD_CONCEPTS]);
  const semantics=version.semantics;
  const recorded=semantics&&typeof semantics==='object'&&!Array.isArray(semantics)&&'confirmedMappings' in semantics&&Array.isArray((semantics as Record<string,unknown>).confirmedMappings)
   ?(semantics as Record<string,unknown>).confirmedMappings as unknown[]:[];
  const sourceFields=new Set(prepared.columns.map(column=>column.name));
  const overrides:Record<string,MarketingConcept>={};
  for(const entry of recorded){
   if(!entry||typeof entry!=='object'||Array.isArray(entry))continue;
   const mapping=entry as Record<string,unknown>;
   if(typeof mapping.sourceField!=='string'||typeof mapping.canonicalConcept!=='string'||!sourceFields.has(mapping.sourceField)||!allowedConcepts.has(mapping.canonicalConcept))continue;
   overrides[mapping.sourceField]=(mapping.canonicalConcept==='IGNORE'?'UNKNOWN':mapping.canonicalConcept) as MarketingConcept;
  }
  const interpretation=interpretMarketing(prepared,overrides);
  return NextResponse.json({datasetId,versionId:version.id,interpretation},{headers:noStore});
 }catch(error){return analysisHttpError(error);}
}
