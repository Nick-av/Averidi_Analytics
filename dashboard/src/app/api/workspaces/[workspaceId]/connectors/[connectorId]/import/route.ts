import {enforceWorkspacePermission} from '../../../../../../../features/permissions/http';
import {NextResponse} from 'next/server';
import {connectorActor,connectorJson,connectorHttpError,connectorHeaders} from '../../../../../../../features/connectors/http-api';
import {queueConnectorImport} from '../../../../../../../features/connectors/service';
export async function POST(request:Request,context:{params:Promise<{workspaceId:string;connectorId:string}>}){
 const permissionDenied=await enforceWorkspacePermission(request,context,'connectors.manage');if(permissionDenied)return permissionDenied;
 try{const actor=await connectorActor(request,true);const {workspaceId,connectorId}=await context.params;const body=await connectorJson(request) as {connectorRevision?:unknown};if(typeof body.connectorRevision!=='string')throw Error('CONNECTOR_CHANGED');const result=await queueConnectorImport(actor,workspaceId,connectorId,request.headers.get('Idempotency-Key')??'',body.connectorRevision);return NextResponse.json(result,{status:202,headers:connectorHeaders});}
 catch(error){return connectorHttpError(error);}
}
