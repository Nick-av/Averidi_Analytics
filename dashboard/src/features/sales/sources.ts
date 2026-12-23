import {createWorkspaceDataset,datasetNameSchema,listWorkspaceDatasets} from '../datasets/service';
import {z} from 'zod';
import type {VerifiedDashboardActor} from '../../server/workspace-access';

const salesSourceRequest=z.object({name:datasetNameSchema,requestId:z.string().uuid()}).strict();

/**
 * Backwards-compatible Sales source adapter.
 * Registration identity, validation, authorization and persistence are owned by
 * the shared dataset service so Sales and Studio cannot drift into separate paths.
 */
export async function registerSalesSource(actor:VerifiedDashboardActor,workspaceId:string,input:unknown){
 const parsed=salesSourceRequest.safeParse(input);
 if(!parsed.success)throw Error('INVALID_NAME');
 const result=await createWorkspaceDataset(actor,workspaceId,{...parsed.data,dashboardType:"SALES"});
 if(!result.ok)throw Error(result.error);
 return result.dataset;
}

/** Preserve the legacy Sales listing shape while using the shared dataset listing. */
export async function listSalesSources(actor:VerifiedDashboardActor,workspaceId:string){
 return listWorkspaceDatasets(actor,workspaceId);
}
