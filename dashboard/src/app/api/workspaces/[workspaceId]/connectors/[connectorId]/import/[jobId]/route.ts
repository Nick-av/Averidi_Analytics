import {enforceWorkspacePermission} from '../../../../../../../../features/permissions/http';
import {NextResponse} from 'next/server';
import {connectorActor,connectorHttpError,connectorHeaders} from '../../../../../../../../features/connectors/http-api';
import {getConnectorImportStatus} from '../../../../../../../../features/connectors/service';
export async function GET(request:Request,context:{params:Promise<{workspaceId:string;connectorId:string;jobId:string}>}){
 const permissionDenied=await enforceWorkspacePermission(request,context,'connectors.manage');if(permissionDenied)return permissionDenied;
 try{const actor=await connectorActor(request);const {workspaceId,connectorId,jobId}=await context.params;return NextResponse.json(await getConnectorImportStatus(actor,workspaceId,connectorId,jobId),{headers:connectorHeaders});}
 catch(error){return connectorHttpError(error);}
}
