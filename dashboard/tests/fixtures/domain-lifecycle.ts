import {randomUUID} from "node:crypto";
import {dashboardDb as db} from "../../src/server/db";
import {createWorkspaceDataset,confirmWorkspaceDatasetFields,confirmWorkspaceDatasetMetricRules} from "../../src/features/datasets/service";
import {issueDashboardBrowserSession} from "../../src/server/browser-session";
import {POST as upload} from "../../src/app/api/workspaces/[workspaceId]/datasets/[datasetId]/versions/route";
import {runDashboardWorkerOnce} from "../../src/worker/run-once";
import {requestDatasetAnalysis,readDatasetAnalysis} from "../../src/features/analysis/service";
import {generateWorkspaceDashboard,readWorkspaceDashboardData,refreshWorkspaceDashboard} from "../../src/features/analysis/views";
import {addDashboardWidget,type DashboardConfig} from "../../src/engines/generation/dashboard-templates";
import type {MetricKey,MetricOutcome} from "../../src/engines/metrics/metric-engine";
import {updateWorkspaceView} from "../../src/features/views/service";

export async function createDomainLifecycleFixture(dashboardType:"FINANCIAL"|"MARKETING"|"OPERATIONS"){
 const user=await db.dashboardUser.create({data:{externalSubject:"phase4|"+dashboardType+"|"+randomUUID()}});
 const workspace=await db.dashboardWorkspace.create({data:{name:"Phase 4 "+dashboardType+" lifecycle"}});
 await db.dashboardUser.update({where:{id:user.id},data:{externalSubject:"phase4|"+user.id}});
 const actor={userId:user.id,issuer:"phase4",subject:user.id};
 await db.dashboardMembership.create({data:{userId:user.id,workspaceId:workspace.id,role:"OWNER"}});
 await db.dashboardSubscription.create({data:{workspaceId:workspace.id,planCode:"STARTER",status:"ACTIVE",currentPeriodEnd:new Date(Date.now()+86400_000)}});
 const created=await createWorkspaceDataset(actor,workspace.id,{name:dashboardType+" lifecycle source",dashboardType});
 if(!created.ok)throw Error("DATASET_CREATE_FAILED");
 const session=await issueDashboardBrowserSession(actor);
 return {user,workspace,actor,dataset:created.dataset,cookie:"__Secure-averidi-dashboard="+session};
}

export async function uploadDomainVersion(fixture:Awaited<ReturnType<typeof createDomainLifecycleFixture>>,csv:string,filename:string){
 const form=new FormData();form.set("file",new File([csv],filename,{type:"text/csv"}));
 const request=new Request("https://dashboard.test/dashboard/app/api/workspaces/"+fixture.workspace.id+"/datasets/"+fixture.dataset.id+"/versions",{
  method:"POST",headers:{cookie:fixture.cookie,origin:"https://dashboard.test"},body:form
 });
 const response=await upload(request,{params:Promise.resolve({workspaceId:fixture.workspace.id,datasetId:fixture.dataset.id})});
 if(response.status!==202)throw Error("UPLOAD_FAILED:"+response.status+":"+await response.text());
 const versionId=(await response.json()).version.id as string;
 const processed=await runDashboardWorkerOnce();
 if(processed.status!=="COMPLETED")throw Error("PROFILE_WORKER_FAILED:"+processed.status);
 const version=await db.dashboardDatasetVersion.findUniqueOrThrow({where:{id:versionId}});
 if(version.status!=="READY"||version.profiledAt===null)throw Error("PREPARATION_NOT_READY");
 return versionId;
}

export async function confirmDomainVersion(fixture:Awaited<ReturnType<typeof createDomainLifecycleFixture>>,versionId:string,mappings:{sourceField:string;canonicalConcept:string;confirmationSource?:"AUTO"|"USER"}[],rules:Record<string,unknown>,scope:"FINANCE"|"MARKETING"|"OPERATIONS"){
 const fields=await confirmWorkspaceDatasetFields(fixture.actor,fixture.workspace.id,fixture.dataset.id,{scope,versionId,mappings});
 if(!fields.ok)throw Error("FIELD_CONFIRMATION_FAILED:"+fields.error);
 const metric=await confirmWorkspaceDatasetMetricRules(fixture.actor,fixture.workspace.id,fixture.dataset.id,{scope,rules:{...rules,versionId}});
 if(!metric.ok)throw Error("METRIC_CONFIRMATION_FAILED:"+metric.error);
}

export async function analyzeDomainVersion(fixture:Awaited<ReturnType<typeof createDomainLifecycleFixture>>,versionId:string){
 // The dataset type selects the independent engine; dashboard generation is a separate lifecycle step.
 const queued=await requestDatasetAnalysis(fixture.actor,fixture.workspace.id,fixture.dataset.id,versionId);
 const processed=await runDashboardWorkerOnce();
 if(processed.status!=="COMPLETED")throw Error("ANALYSIS_WORKER_FAILED:"+processed.status);
 const read=await readDatasetAnalysis(fixture.actor,fixture.workspace.id,fixture.dataset.id,versionId);
 if(!read.analysis||read.analysis.status!=="READY")throw Error("ANALYSIS_NOT_READY:"+read.analysis?.status);
 return {analysis:read.analysis,jobId:queued.jobId};
}

export async function addGroupedDomainWidget(fixture:Awaited<ReturnType<typeof createDomainLifecycleFixture>>,viewId:string,metricKey:MetricKey,dimensionField:string,approvedDimensions:string[],outcomes:MetricOutcome[]){
 const current=await db.dashboardView.findFirstOrThrow({where:{id:viewId,workspaceId:fixture.workspace.id},select:{definition:true,updatedAt:true}});
 const definition=addDashboardWidget(current.definition as DashboardConfig,metricKey,"BAR",dimensionField,outcomes,approvedDimensions);
 const updated=await updateWorkspaceView(fixture.actor,fixture.workspace.id,viewId,definition,current.updatedAt.toISOString());
 if(!updated.ok)throw Error("GROUPED_WIDGET_UPDATE_FAILED:"+updated.error);
 return updated.updatedAt!;
}

export async function verifyDomainDashboardLifecycle(fixture:Awaited<ReturnType<typeof createDomainLifecycleFixture>>,analysisId:string,template:"FINANCIAL"|"MARKETING"|"OPERATIONS"){
 const view=await generateWorkspaceDashboard(fixture.actor,fixture.workspace.id,{datasetId:fixture.dataset.id,analysisId,template});
 const initial=await readWorkspaceDashboardData(fixture.actor,fixture.workspace.id,view.id,{filters:[],compare:false});
 if(initial.analysisId!==analysisId)throw Error("DASHBOARD_ANALYSIS_MISMATCH");
 const refreshed=await refreshWorkspaceDashboard(fixture.actor,fixture.workspace.id,view.id,view.updatedAt.toISOString());
 const after=await readWorkspaceDashboardData(fixture.actor,fixture.workspace.id,view.id,{filters:[],compare:false});
 if(after.analysisId!==analysisId)throw Error("DASHBOARD_REFRESH_MISMATCH");
 return {view,initial,refreshed,after};
}

export async function cleanupDomainLifecycleFixture(fixture:Awaited<ReturnType<typeof createDomainLifecycleFixture>>){
 await db.dashboardWorkspace.deleteMany({where:{id:fixture.workspace.id}});
 await db.dashboardUser.deleteMany({where:{id:fixture.user.id}});
}
