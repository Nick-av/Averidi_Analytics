import {enforceWorkspacePermission} from '../../../../../../../features/permissions/http';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {getAuthenticatedDashboardActor} from '../../../../../../../server/auth-boundary';
import {requireDashboardEntitlement} from '../../../../../../../features/subscriptions/entitlements';
import {getOperationsDatasetInterpretation} from '../../../../../../../features/operation/interpretation-service';

type Context={params:Promise<{workspaceId:string;datasetId:string}>};
const headers={'Cache-Control':'no-store'};
export async function GET(request:Request,context:Context){
 const permissionDenied=await enforceWorkspacePermission(request,context,'analysis.read');if(permissionDenied)return permissionDenied;
 const actor=await getAuthenticatedDashboardActor(request);if(!actor)return NextResponse.json({error:'UNAUTHORIZED'},{status:401,headers});
 const {workspaceId,datasetId}=await context.params;
 if(!await requireDashboardEntitlement(actor,workspaceId))return NextResponse.json({error:'SUBSCRIPTION_REQUIRED'},{status:402,headers});
 const query=z.object({versionId:z.string().min(1).max(128)}).strict().safeParse({versionId:new URL(request.url).searchParams.get('versionId')});
 if(!query.success)return NextResponse.json({error:'INVALID_QUERY'},{status:400,headers});
 try{
  const result=await getOperationsDatasetInterpretation(actor,workspaceId,datasetId,query.data.versionId);
  if(!result.ok)return NextResponse.json({error:result.error},{status:result.error==='FORBIDDEN'?403:result.error==='VERSION_CONFLICT'?409:404,headers});
  return NextResponse.json(result,{headers});
 }catch{return NextResponse.json({error:'OPERATIONS_INTERPRETATION_FAILED'},{status:422,headers});}
}
