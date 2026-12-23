import path from "path";
import { mkdir,unlink,writeFile } from "fs/promises";
import { randomUUID } from "crypto";
import { db } from "@/lib/db/prisma";
import { ingestAnalystRows,storeNormalizedDataset } from "./ingest";
import { applyAutonomousSemanticModel,inferPeriodMode } from "./semantics";
import { resolveUploadPath } from "@/lib/storage";
import { refreshProactiveAnalytics } from "./proactive";
import { refreshAdvancedAnalytics } from "./advanced";

export async function ingestLiveSource(sourceId:string,input:unknown,idempotencyKeyHash:string,payloadHash:string,authenticatedSecretHash?:string){
  const source=await db.analystDataSource.findUnique({where:{id:sourceId},include:{workspace:{select:{id:true,userId:true}},dataset:true}});
  if(!source||!source.active||!source.dataset.active||source.dataset.workspaceId!==source.workspaceId)throw new Error("Live Analyst source is unavailable.");
  const ingested=ingestAnalystRows(input),now=new Date(),versionId=randomUUID(),sourceFileId=randomUUID();
  const rawRelative=path.join("uploads","analyst-live",source.workspaceId,source.id,sourceFileId+".json"),rawAbsolute=resolveUploadPath(rawRelative);
  let normalized="",created=false,prepared=false;
  try{
    await mkdir(path.dirname(rawAbsolute),{recursive:true});
    await writeFile(rawAbsolute,JSON.stringify({rows:input}),{encoding:"utf8",mode:0o600});
    normalized=await storeNormalizedDataset(source.workspaceId,versionId,ingested);
    const v=await db.$transaction(async tx=>{
      // Serialize ingestion against rotation/deactivation and other live payloads for this dataset.
      await tx.$queryRaw`SELECT "id" FROM "AnalystDataSource" WHERE "id" = ${source.id} FOR UPDATE`;
      const current=await tx.analystDataSource.findUnique({where:{id:source.id}});
      if(!current?.active||current.secretHash!==(authenticatedSecretHash??source.secretHash))throw new Error("Live Analyst source credentials changed. Retry with the current secret.");
      await tx.$queryRaw`SELECT "id" FROM "AnalyticsDataset" WHERE "id" = ${source.datasetId} FOR UPDATE`;
      const dataset=await tx.analyticsDataset.findUnique({where:{id:source.datasetId}});
      if(!dataset?.active||dataset.workspaceId!==source.workspaceId)throw new Error("Live Analyst dataset is unavailable.");
      const existing=await tx.analystDataReceipt.findUnique({where:{sourceId_idempotencyKeyHash:{sourceId:source.id,idempotencyKeyHash}}});
      if(existing)throw new Error("This live payload has already been received.");
      const receipt=await tx.analystDataReceipt.create({data:{sourceId:source.id,idempotencyKeyHash,payloadHash}});
      const latest=await tx.analyticsDatasetVersion.aggregate({where:{datasetId:source.datasetId},_max:{version:true}}),version=(latest._max.version||0)+1;
      const versionRow=await tx.analyticsDatasetVersion.create({data:{id:versionId,datasetId:source.datasetId,version,sourceCycleId:"ANALYST:"+sourceFileId,sourceFileId,sourceFileName:source.name+" live payload.json",sourcePath:rawRelative,path:normalized,rowCount:ingested.rows.length,columnsJson:JSON.stringify(ingested.columns),profileJson:JSON.stringify(ingested.profile),cleaningJson:JSON.stringify(ingested.transformations),status:"PREPARING"}});
      await tx.analystDataReceipt.update({where:{id:receipt.id},data:{datasetVersionId:versionRow.id}});
      await tx.analystDataSource.update({where:{id:source.id},data:{lastReceivedAt:now}});
      return versionRow;
    });
    created=true;
    const semantic=await applyAutonomousSemanticModel(source.workspaceId,source.datasetId,v.id,ingested);
    prepared=true;
    await db.analyticsDataset.update({where:{id:source.datasetId},data:{periodMode:inferPeriodMode(ingested,semantic)}});
    const version=await db.analyticsDatasetVersion.findUniqueOrThrow({where:{id:v.id}});
    prepared=version.status==="APPROVED";
    await db.auditLog.create({data:{userId:source.workspace.userId,actorRole:"SYSTEM",action:"ANALYST_LIVE_DATA_AUTONOMOUSLY_PREPARED",metadata:JSON.stringify({sourceId:source.id,datasetId:source.datasetId,versionId,rowCount:ingested.rows.length,transformations:ingested.transformations.length})}});
    const [proactive,advanced]=await Promise.all([refreshProactiveAnalytics(source.datasetId).catch(()=>null),refreshAdvancedAnalytics(source.datasetId).catch(()=>null)]);
    return {version,autoApproved:prepared,semantic,proactive,advanced};
  }catch(error){
    // A prepared version is committed; preserve it for idempotent retries if a later step fails.
    if(prepared)throw error;
    if(created)await db.$transaction(async tx=>{
      await tx.analystDataReceipt.deleteMany({where:{sourceId:source.id,idempotencyKeyHash,datasetVersionId:versionId}});
      await tx.analyticsDatasetVersion.delete({where:{id:versionId}});
    });
    await unlink(rawAbsolute).catch(()=>undefined);
    if(normalized)await unlink(resolveUploadPath(normalized)).catch(()=>undefined);
    throw error;
  }
}
