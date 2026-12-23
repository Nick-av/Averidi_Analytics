import {createWorkspaceDataset,listWorkspaceDatasets} from '../datasets/service';
import type {VerifiedDashboardActor} from '../../server/workspace-access';

/**
 * Backwards-compatible Sales source adapter.
 * Registration identity, validation, authorization and persistence are owned by
 * the shared dataset service so Sales and Studio cannot drift into separate paths.
 */
export async function registerSalesSource(actor:VerifiedDashboardActor,workspaceId:string,input:unknown){
 const result=await createWorkspaceDataset(actor,workspaceId,input);
 if(!result.ok)throw Error(result.error);
 return result.dataset;
}

/** Preserve the legacy Sales listing shape while using the shared dataset listing. */
export async function listSalesSources(actor:VerifiedDashboardActor,workspaceId:string){
 return listWorkspaceDatasets(actor,workspaceId);
}
