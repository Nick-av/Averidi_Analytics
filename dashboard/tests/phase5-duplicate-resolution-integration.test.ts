import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {writeFile} from "node:fs/promises";
import {dashboardDb} from "../src/server/db";
import {dashboardStorageKey,writeDashboardObject,dashboardWorkspaceArtifactKey,dashboardStoragePath} from "../src/server/storage";
import {runDashboardWorkerOnce} from "../src/worker/run-once";
import {processDatasetProfileJob} from "../src/worker/dataset-profile";
import {loadPreparedDatasetVersion} from "../src/engines/ingestion/load-prepared";

async function fixture(label:string){
 const suffix=randomUUID();
 const user=await dashboardDb.dashboardUser.create({data:{externalSubject:"phase5-duplicate|"+suffix}});
 const workspace=await dashboardDb.dashboardWorkspace.create({data:{name:"Phase 5 duplicate "+label}});
 await dashboardDb.dashboardMembership.create({data:{userId:user.id,workspaceId:workspace.id,role:"OWNER"}});
 await dashboardDb.dashboardSubscription.create({data:{workspaceId:workspace.id,planCode:"STARTER",status:"ACTIVE",currentPeriodEnd:new Date(Date.now()+86400_000)}});
 const dataset=await dashboardDb.dashboardDataset.create({data:{workspaceId:workspace.id,name:"Duplicate fixture"}});
 return {user,workspace,dataset};
}

test("Phase 5: worker prepares safe row-key duplicates, preserves raw rows, and rejects corrupted decision artifacts",async()=>{
 const old=process.env.DASHBOARD_WORKER_ENABLED;
 process.env.DASHBOARD_WORKER_ENABLED="true";
 const {user,workspace,dataset}=await fixture("safe resolution");
 try{
  const bytes=Buffer.from("record_key,sku,quantity\\nR1,A,1\\nR1,A,1\\nR2,A,1\\n");
  const versionId=randomUUID(),storageKey=dashboardStorageKey(workspace.id,dataset.id,versionId);
  await writeDashboardObject(storageKey,bytes);
  await dashboardDb.dashboardDatasetVersion.create({data:{id:versionId,datasetId:dataset.id,version:1,status:"PENDING",sourceFormat:"CSV",importMode:"REPLACE",storageKey,fileSize:BigInt(bytes.length),checksum:createHash("sha256").update(bytes).digest("hex")}});
  await dashboardDb.dashboardJob.create({data:{workspaceId:workspace.id,kind:"DATASET_PROFILE",status:"QUEUED",idempotencyKey:"profile_"+versionId,payload:{datasetId:dataset.id,versionId,format:"csv"}}});
  const finished=await runDashboardWorkerOnce();
  assert.equal(finished.status,"COMPLETED");
  const version=await dashboardDb.dashboardDatasetVersion.findUniqueOrThrow({where:{id:versionId}});
  const prepared=await loadPreparedDatasetVersion({dataset:{id:dataset.id,workspaceId:workspace.id},version:{
   id:version.id,sourceFormat:version.sourceFormat,sourceWorksheetName:version.sourceWorksheetName,
   storageKey:version.storageKey,fileSize:version.fileSize,checksum:version.checksum,
   profile:version.profile,importSummary:version.importSummary
  }});
  assert.equal(prepared.rows.length,2);
  assert.equal(prepared.rawRows.length,3);
  assert.deepEqual(prepared.duplicateResolution,{detected:1,removed:1,retained:0,unresolved:0,identityField:"record_key",sourceRowCount:3});
  assert.equal(prepared.duplicateDecisions?.[0]?.decision,"REMOVED");
  const duplicateKey=dashboardWorkspaceArtifactKey("processed",workspace.id,versionId+"-duplicates");
  await writeFile(dashboardStoragePath(duplicateKey),Buffer.from('{"corrupt":true}'));
  await assert.rejects(()=>loadPreparedDatasetVersion({dataset:{id:dataset.id,workspaceId:workspace.id},version:{
   id:version.id,sourceFormat:version.sourceFormat,sourceWorksheetName:version.sourceWorksheetName,
   storageKey:version.storageKey,fileSize:version.fileSize,checksum:version.checksum,
   profile:version.profile,importSummary:version.importSummary
  }}),/PREPARED_ARTIFACT_INTEGRITY_FAILURE/);
 }finally{
  await dashboardDb.dashboardWorkspace.delete({where:{id:workspace.id}});
  await dashboardDb.dashboardUser.delete({where:{id:user.id}});
  if(old===undefined)delete process.env.DASHBOARD_WORKER_ENABLED;else process.env.DASHBOARD_WORKER_ENABLED=old;
 }
});

test("Phase 5: worker revalidates explicit APPEND/SYNCHRONIZE identity without auto-removing rows",async()=>{
 const {user,workspace,dataset}=await fixture("explicit identity");
 try{
  const bytes=Buffer.from(JSON.stringify([{external_key:"001",amount:10},{external_key:"001",amount:10}]));
  const versionId=randomUUID(),storageKey=dashboardStorageKey(workspace.id,dataset.id,versionId);
  await writeDashboardObject(storageKey,bytes);
  await dashboardDb.dashboardDatasetVersion.create({data:{id:versionId,datasetId:dataset.id,version:1,status:"PENDING",sourceFormat:"JSON",importMode:"APPEND",recordIdentityField:"external_key",storageKey,fileSize:BigInt(bytes.length),checksum:createHash("sha256").update(bytes).digest("hex")}});
  await assert.rejects(()=>processDatasetProfileJob({
   id:"unpersisted-job",workspaceId:workspace.id,leaseToken:"test-lease",
   payload:{datasetId:dataset.id,versionId,format:"json"}
  }),/selected row identity field must be unique/);
  const version=await dashboardDb.dashboardDatasetVersion.findUniqueOrThrow({where:{id:versionId}});
  assert.equal(version.status,"PENDING");
 }finally{
  await dashboardDb.dashboardWorkspace.delete({where:{id:workspace.id}});
  await dashboardDb.dashboardUser.delete({where:{id:user.id}});
 }
});
