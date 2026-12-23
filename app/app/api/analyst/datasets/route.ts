import { analystFailure } from "@/lib/analyst/failure";
import { NextResponse } from "next/server";
import { mkdir,writeFile,unlink } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { db } from "@/lib/db/prisma";
import { consumeRateLimit,getSessionUser,sameOrigin } from "@/lib/auth";
import { analystDatasetLimit,analystEnabled,requireAnalystWorkspace } from "@/lib/analyst/access";
import { AnalystIngestValidationError,ingestAnalystFile,storeNormalizedDataset } from "@/lib/analyst/ingest";
import { applyAutonomousSemanticModel,inferBusinessOntology,inferPeriodMode } from "@/lib/analyst/semantics";
import { resolveUploadPath } from "@/lib/storage";
import { refreshProactiveAnalytics } from "@/lib/analyst/proactive";
import { refreshAdvancedAnalytics } from "@/lib/analyst/advanced";
import { discoverWorkspaceRelationships } from "@/lib/analyst/multi-dataset";
import { inferValidatedDerivedMetrics } from "@/lib/analyst/derived-metrics";

const MAX_BYTES=25*1024*1024;
function safeName(name:string){return path.basename(name).replace(/[^a-zA-Z0-9._ -]/g,"_").slice(0,120)||"dataset.csv"}
async function remove(pathname:string|null|undefined){if(!pathname)return;try{await unlink(resolveUploadPath(pathname))}catch{}}

export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:"Forbidden."},{status:403});
  if(!analystEnabled())return NextResponse.json({error:"Averidi Analyst is not enabled."},{status:503});
  const user=await getSessionUser();if(!user)return NextResponse.json({error:"Unauthorized."},{status:401});
  const context=await requireAnalystWorkspace(user.id);if(!context)return NextResponse.json({error:"An active Averidi Analyst subscription is required."},{status:403});
  const rate=await consumeRateLimit("analyst:dataset-upload:"+user.id,12,60*60*1000);if(!rate.allowed)return NextResponse.json({error:"Dataset upload limit reached. Please try again later."},{status:429,headers:{"Retry-After":String(rate.retryAfter)}});
  const form=await req.formData().catch(()=>null);if(!form)return NextResponse.json({error:"Use multipart form data."},{status:400});
  const file=form.get("file"),datasetId=String(form.get("datasetId")??"").trim(),name=String(form.get("name")??"").trim().slice(0,80);
  if(!(file instanceof File))return NextResponse.json({error:"Choose a CSV or XLSX file."},{status:400});
  const fileName=safeName(file.name),ext=path.extname(fileName).toLowerCase();if(![".csv",".xlsx"].includes(ext))return NextResponse.json({error:"Averidi Analyst accepts CSV or XLSX files."},{status:400});
  if(file.size<1||file.size>MAX_BYTES)return NextResponse.json({error:"Dataset files must be between 1 byte and 25 MB."},{status:400});
  let dataset=datasetId?await db.analyticsDataset.findFirst({where:{id:datasetId,workspaceId:context.workspace.id,active:true}}):null;
  if(datasetId&&!dataset)return NextResponse.json({error:"Dataset not found."},{status:404});
  if(!dataset){
    const count=await db.analyticsDataset.count({where:{workspaceId:context.workspace.id,active:true}});
    if(count>=analystDatasetLimit())return NextResponse.json({error:"Your Analyst plan has reached its active dataset limit."},{status:409});
    if(!name)return NextResponse.json({error:"Give the dataset a name."},{status:400});
    const duplicate=await db.analyticsDataset.findFirst({where:{workspaceId:context.workspace.id,name}});
    if(duplicate)return NextResponse.json({error:"A dataset with that name already exists. Upload a new version to it instead."},{status:409});
    dataset=await db.analyticsDataset.create({data:{workspaceId:context.workspace.id,name,periodMode:"DATE_FIELD"}});
  }
  const token=randomUUID(),rawRelative=path.join("uploads","analyst-source",context.workspace.id,token+"-"+fileName),rawAbsolute=resolveUploadPath(rawRelative);
  let normalized:string|null=null,createdVersionId:string|null=null,approved=false;
  try{
    await mkdir(path.dirname(rawAbsolute),{recursive:true});await writeFile(rawAbsolute,Buffer.from(await file.arrayBuffer()),{mode:0o600});
    const worksheetName=String(form.get("worksheetName")||"").trim();const prepared=await ingestAnalystFile(rawRelative,fileName,worksheetName||undefined),versionId=randomUUID();
    normalized=await storeNormalizedDataset(context.workspace.id,versionId,prepared);
    const {version,fields}=await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM "AnalyticsDataset" WHERE id=${dataset.id} FOR UPDATE`;
    const latest=await tx.analyticsDatasetVersion.findFirst({where:{datasetId:dataset.id},orderBy:{version:"desc"},select:{version:true}}),versionNumber=(latest?.version??0)+1;
    const version=await tx.analyticsDatasetVersion.create({data:{id:versionId,datasetId:dataset.id,version:versionNumber,sourceCycleId:"ANALYST:"+token,sourceFileId:"ANALYST:"+token,sourceFileName:fileName,sourcePath:rawRelative,path:normalized!,rowCount:prepared.rows.length,columnsJson:JSON.stringify(prepared.columns),profileJson:JSON.stringify(prepared.profile),cleaningJson:JSON.stringify(prepared.transformations),status:"PENDING_MAPPING"}});
    const fields=await applyAutonomousSemanticModel(context.workspace.id,dataset.id,version.id,prepared,tx);await tx.analyticsDataset.update({where:{id:dataset.id},data:{periodMode:inferPeriodMode(prepared,fields)}});
    await tx.auditLog.create({data:{userId:user.id,actorRole:"CUSTOMER",action:"ANALYST_DATASET_AUTONOMOUSLY_PREPARED",metadata:JSON.stringify({datasetId:dataset.id,versionId:version.id,fileName,rowCount:prepared.rows.length,transformations:prepared.transformations.length})}});
    return {version,fields};
    });createdVersionId=version.id;approved=true;
    const [proactiveResult,advancedResult]=await Promise.allSettled([refreshProactiveAnalytics(dataset.id),refreshAdvancedAnalytics(dataset.id)]);
    const relationshipResult=await discoverWorkspaceRelationships(context.workspace.id).catch(()=>({verified:0}));
    const autonomy={
      proactive:proactiveResult.status==="fulfilled"?proactiveResult.value:{insights:0,alerts:0,warning:"Proactive refresh will retry after ingestion."},
      advanced:advancedResult.status==="fulfilled"?advancedResult.value:{forecasted:0,anomalies:0,warnings:["Advanced refresh will retry after ingestion."]},
      relationships:relationshipResult,
    };
    const ontology=inferBusinessOntology(prepared,fields),derivedMetrics=inferValidatedDerivedMetrics(prepared,fields);return NextResponse.json({ok:true,dataset:{id:dataset.id,name:dataset.name},version:{id:version.id,version:version.version,rowCount:version.rowCount,status:"APPROVED"},preparation:{transformations:prepared.transformations,profile:prepared.profile},semanticFields:fields,businessUnderstanding:{grain:ontology.datasetGrain,primaryDate:ontology.primaryDate,entities:ontology.entities,measures:ontology.measures,relationships:ontology.relationships,warnings:ontology.warnings,derivedMetrics},autonomy});
  }catch(error){
    if(!approved&&createdVersionId)await db.analyticsDatasetVersion.delete({where:{id:createdVersionId}}).catch(()=>undefined);if(!approved){await remove(rawRelative);await remove(normalized);}
    const hasVersions=await db.analyticsDatasetVersion.count({where:{datasetId:dataset.id}}).catch(()=>1);if(!hasVersions)await db.analyticsDataset.delete({where:{id:dataset.id}}).catch(()=>{});
    if(error instanceof AnalystIngestValidationError)return NextResponse.json({error:error.message},{status:400});
    const failure=analystFailure(error,"dataset-upload",approved?"refresh":"preparation");
    return NextResponse.json(failure.body,{status:failure.status});
  }
}

