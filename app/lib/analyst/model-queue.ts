import { db } from "@/lib/db/prisma";

export async function queueAnalystModel(input:{workspaceId:string;datasetId:string;datasetVersionId:string;targetField:string;period:string;limit:number;userId:string;action:string}){
 return db.$transaction(async tx=>{
  // Serialize admission and deduplication for both conversation and Advanced.
  await tx.$queryRaw`SELECT id FROM "AnalyticsWorkspace" WHERE id=${input.workspaceId} FOR UPDATE`;
  const existing=await tx.analystModelJob.findFirst({where:{workspaceId:input.workspaceId,datasetId:input.datasetId,datasetVersionId:input.datasetVersionId,targetField:input.targetField,status:{in:["QUEUED","PROCESSING"]}},orderBy:{createdAt:"desc"}});
  if(existing)return existing;
  await tx.analystUsage.upsert({where:{workspaceId_period:{workspaceId:input.workspaceId,period:input.period}},create:{workspaceId:input.workspaceId,period:input.period},update:{}});
  const reserved=await tx.analystUsage.updateMany({where:{workspaceId:input.workspaceId,period:input.period,modelRuns:{lt:input.limit}},data:{modelRuns:{increment:1}}});
  if(!reserved.count)return null;
  const job=await tx.analystModelJob.create({data:{workspaceId:input.workspaceId,datasetId:input.datasetId,datasetVersionId:input.datasetVersionId,targetField:input.targetField,usagePeriod:input.period}});
  await tx.auditLog.create({data:{userId:input.userId,actorRole:"CUSTOMER",action:input.action,metadata:JSON.stringify({jobId:job.id,datasetId:input.datasetId,targetField:input.targetField,datasetVersionId:input.datasetVersionId})}});
  return job;
 });
}
