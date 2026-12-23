import "./next-test-runtime";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash,randomUUID } from "node:crypto";
import { mkdtemp,rm,readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import ExcelJS from "exceljs-hardened";
import { NextRequest } from "next/server";
import { createRequestStoreForAPI } from "next/dist/server/async-storage/request-store";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { createWorkStore } from "next/dist/server/async-storage/work-store";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { db } from "../../lib/db/prisma";
import { POST as upload } from "../../app/api/analyst/datasets/route";
import { POST as ask } from "../../app/api/analyst/conversations/[id]/messages/route";
import { POST as advanced } from "../../app/api/analyst/advanced/route";
import { executeCrossDatasetPlan } from "../../lib/analyst/multi-dataset";
import { queueAnalystModel } from "../../lib/analyst/model-queue";
import { processNextAnalystModelJob,runPredictiveModel } from "../../lib/analyst/advanced";
import { consumeAnalystQuestionRateLimit,reserveAnalystAllowance } from "../../lib/analyst/usage";
import { resolveUploadPath } from "../../lib/storage";
import { analystFailure } from "../../lib/analyst/failure";
import { AnalystInputError } from "../../lib/analyst/input-error";
import { analystAllowanceReset } from "../../lib/analyst/limits";

async function context<T>(req:NextRequest,fn:()=>T):Promise<Awaited<T>>{
 const url=new URL(req.url),store=createRequestStoreForAPI(req,{pathname:url.pathname,search:url.search},{tags:[],expirationsByCacheKind:new Map()},undefined,undefined,undefined);
 const work=createWorkStore({page:url.pathname,buildId:"phase2-test",deploymentId:"phase2-test",previouslyRevalidatedTags:[],renderOpts:{cacheLifeProfiles:{default:{stale:300,revalidate:900,expire:4294967294}},staticPageGenerationTimeout:60,cacheComponents:false,validationLevel:"warning",assetPrefix:"",isDraftMode:false,waitUntil:undefined,onClose:()=>{},onAfterTaskError:undefined,experimental:{isRoutePPREnabled:false,authInterrupts:false,useCacheTimeout:30000,durableUseCacheEntries:false}}});
 return await workAsyncStorage.run(work,()=>workUnitAsyncStorage.run(store,fn));
}

test("Phase 2 analytical reliability through database and real route handlers",async t=>{
 assert.ok(process.env.DATABASE_URL,"Use an isolated migrated test database.");
 process.env.ANALYST_ENABLED="true";process.env.ANALYST_LOCAL_MODEL_ENABLED="false";
 process.env.ANALYST_MONTHLY_QUESTION_LIMIT="100";process.env.ANALYST_MONTHLY_MODEL_RUN_LIMIT="10";process.env.ANALYST_DATASET_LIMIT="20";
 const root=await mkdtemp(tmpdir()+"/analyst-phase2-");process.env.UPLOAD_ROOT=root;
 const user=await db.user.create({data:{name:"Phase 2 test",email:randomUUID()+"@example.test",analystAccessOverride:"FORCE_ENABLED"}}),workspace=await db.analyticsWorkspace.create({data:{userId:user.id}});
 const token=randomUUID(),cookie="sbr_session="+token,period=new Date().toISOString().slice(0,7);
 await db.session.create({data:{userId:user.id,tokenHash:createHash("sha256").update(token).digest("hex"),expiresAt:new Date(Date.now()+86400000)}});
 const req=(path:string,body:unknown)=>new NextRequest("http://localhost:3000"+path,{method:"POST",headers:{cookie,origin:"http://localhost:3000","content-type":"application/json"},body:JSON.stringify(body)});
 async function importFile(name:string,contents:string|Uint8Array,datasetId?:string,fileName="test.csv"){
  const form=new FormData();form.set("name",name);if(datasetId)form.set("datasetId",datasetId);form.set("file",new File([contents as BlobPart],fileName));
  const request=new NextRequest("http://localhost:3000/api/analyst/datasets",{method:"POST",headers:{cookie,origin:"http://localhost:3000"},body:form});
  const response=await context(request,()=>upload(request));return{response,body:await response.json()};
 }
 const csv="date,customer_id,revenue\n"+Array.from({length:6},(_,i)=>`2025-0${i+1}-01,c1,${10*(i+1)}\n2025-0${i+1}-02,c2,${20*(i+1)}`).join("\n");
 let datasetId="",versionId="",conversationId="",metricId="";
 const clearRate=()=>db.authRateLimit.deleteMany({where:{key:"analyst:ask:"+user.id}});
 const usage=()=>db.analystUsage.findUniqueOrThrow({where:{workspaceId_period:{workspaceId:workspace.id,period}}});
 const question=async(q:string,id=datasetId)=>{const r=req("/api/analyst/conversations/"+conversationId+"/messages",{question:q,datasetId:id});const response=await context(r,()=>ask(r,{params:Promise.resolve({id:conversationId})}));return{response,body:await response.json()}};
 const advance=async(body:unknown)=>{const r=req("/api/analyst/advanced",body);const response=await context(r,()=>advanced(r));return{response,body:await response.json()}};
 try{
  await t.test("CSV upload commits approved version, semantics and independent monthly totals",async()=>{
   const imported=await importFile("Monthly sales",csv);assert.equal(imported.response.status,200,JSON.stringify(imported.body));datasetId=imported.body.dataset.id;versionId=imported.body.version.id;
   const version=await db.analyticsDatasetVersion.findUniqueOrThrow({where:{id:versionId}});assert.equal(version.status,"APPROVED");assert.ok(version.approvedAt);assert.equal(version.rowCount,12);
   metricId=(await db.analystMetric.findFirstOrThrow({where:{datasetId,key:"revenue"}})).id;
   conversationId=(await db.analystConversation.create({data:{workspaceId:workspace.id}})).id;
   const result=await question("Total revenue");assert.equal(result.response.status,200);assert.equal(result.body.evidence.result.value,630);assert.equal((await usage()).questions,1);
   const forecast=await advance({action:"FORECAST",datasetId,metricId,horizon:2});assert.equal(forecast.response.status,200);assert.deepEqual(JSON.parse(forecast.body.forecast.resultJson).forecast.map((x:{value:number})=>x.value),[210,240]);
   const anomaly=await advance({action:"ANOMALY",datasetId,metricId});assert.equal(anomaly.response.status,200);assert.equal(anomaly.body.result.flagged,false);assert.ok(Math.abs(anomaly.body.result.score-2.0235)<1e-10);
  });
  await t.test("XLSX preparation retains exact duplicates and normalizes numbers without inventing missing values",async()=>{
   const book=new ExcelJS.Workbook(),sheet=book.addWorksheet("Sales");sheet.addRow(["revenue","region"]);sheet.addRow(["$1,000","West"]);sheet.addRow(["$1,000","West"]);sheet.addRow([null,"East"]);
   const result=await importFile("Workbook",new Uint8Array(await book.xlsx.writeBuffer()),undefined,"sales.xlsx");assert.equal(result.response.status,200,JSON.stringify(result.body));
   const v=await db.analyticsDatasetVersion.findUniqueOrThrow({where:{id:result.body.version.id}});const normalized=JSON.parse(await readFile(resolveUploadPath(v.path),"utf8"));assert.deepEqual(normalized.rows.map((r:{revenue:unknown})=>r.revenue),[1000,1000,null]);assert.equal(result.body.preparation.profile.exactDuplicateRowsRetained,1);
  });
  await t.test("invalid upload cleans its empty dataset and files",async()=>{
   const result=await importFile("Broken CSV","revenue\n\u0000");assert.equal(result.response.status,400);assert.equal(await db.analyticsDataset.count({where:{workspaceId:workspace.id,name:"Broken CSV"}}),0);
  });
  await t.test("semantic transaction failure preserves prior approved fields/version and retry works",async()=>{
   const original=db.$transaction.bind(db);let injected=false;
   db.$transaction=(async(fn:any,options:any)=>original(typeof fn==="function"?async(tx:any)=>{const method=tx.auditLog.create.bind(tx.auditLog);tx.auditLog.create=async(args:any)=>{if(args.data.action==="ANALYST_AUTONOMOUS_SEMANTIC_MODEL_APPLIED"){injected=true;throw new Error("private-db-credential")}return method(args)};return fn(tx)}:fn,options)) as typeof db.$transaction;
   try{const result=await importFile("", "date,cost\n2025-01-01,50",datasetId);assert.equal(result.response.status,502);assert.doesNotMatch(JSON.stringify(result.body),/private-db-credential/);assert.ok(result.body.reference)}finally{db.$transaction=original}
   assert.ok(injected);assert.equal(await db.analyticsDatasetVersion.count({where:{datasetId}}),1);assert.ok(await db.analyticsField.findFirst({where:{datasetId,sourceName:"revenue",approvedAt:{not:null}}}));
   const retry=await importFile("",csv,datasetId);assert.equal(retry.response.status,200);assert.equal(retry.body.version.version,2);versionId=retry.body.version.id;
  });
  await t.test("concurrent upload allocation produces unique consecutive approved versions",async()=>{
   const results=await Promise.all([importFile("",csv,datasetId),importFile("",csv,datasetId)]);assert.ok(results.every(r=>r.response.status===200));assert.deepEqual(results.map(r=>r.body.version.version).sort(),[3,4]);versionId=(await db.analyticsDatasetVersion.findFirstOrThrow({where:{datasetId},orderBy:{version:"desc"}})).id;
  });
  await t.test("question length and unavailable versions do not spend monthly allowance",async()=>{
   const before=(await usage()).questions;assert.equal((await question("x".repeat(1001))).response.status,400);
   await db.analyticsDatasetVersion.update({where:{id:versionId},data:{status:"PENDING_MAPPING"}});assert.equal((await question("Total revenue")).response.status,409);assert.equal((await usage()).questions,before);await db.analyticsDatasetVersion.update({where:{id:versionId},data:{status:"APPROVED"}});
  });
  await t.test("missing prepared data returns traceable private-safe error and refunds allowance",async()=>{
   const version=await db.analyticsDatasetVersion.findUniqueOrThrow({where:{id:versionId}}),before=(await usage()).questions;
   await db.analyticsDatasetVersion.update({where:{id:versionId},data:{path:"private-secret-path"}});
   try{const result=await question("Total revenue");assert.equal(result.response.status,502);assert.match(result.body.reference,/^[a-f0-9-]{36}$/);assert.doesNotMatch(JSON.stringify(result.body),/private-secret-path/);assert.equal((await usage()).questions,before)}finally{await db.analyticsDatasetVersion.update({where:{id:versionId},data:{path:version.path}})}
  });
  await t.test("monthly limit identifies UTC reset and retry time",async()=>{
   const before=(await usage()).questions;process.env.ANALYST_MONTHLY_QUESTION_LIMIT=String(before);const result=await question("Total revenue");assert.equal(result.response.status,429);assert.equal(result.body.code,"ANALYST_MONTHLY_LIMIT");assert.equal(result.body.usage.resetsAt,analystAllowanceReset(period));assert.ok(Number(result.response.headers.get("Retry-After"))>0);process.env.ANALYST_MONTHLY_QUESTION_LIMIT="100";
  });
  await t.test("hourly admission is atomic and isolated by signed-in account",async()=>{
   await clearRate();const results=await Promise.all(Array.from({length:23},()=>consumeAnalystQuestionRateLimit(user.id)));assert.equal(results.filter(r=>r.allowed).length,20);
   const response=await question("Total revenue");assert.equal(response.response.status,429);assert.ok(Number(response.response.headers.get("Retry-After"))>0);await clearRate();
  });
  await t.test("monthly reservations cannot exceed a limit under simultaneous requests",async()=>{
   const p="2099-01",results=await Promise.all(Array.from({length:8},()=>reserveAnalystAllowance(workspace.id,p,"questions",3)));assert.equal(results.filter(Boolean).length,3);assert.equal((await db.analystUsage.findUniqueOrThrow({where:{workspaceId_period:{workspaceId:workspace.id,period:p}}})).questions,3);
  });
  await t.test("cross-dataset join reconciles exact totals and rejects changed approved keys safely",async()=>{
   const imported=await importFile("Customers","customer_id,region\nc1,West\nc2,East");assert.equal(imported.response.status,200);const second=imported.body.dataset.id;
   const plan={canAnswer:true,reason:"test",tool:"group_by" as const,metricField:"revenue",dimensionField:"region",dateField:null,aggregation:"sum" as const,periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10};
   const joined=await executeCrossDatasetPlan(workspace.id,datasetId,second,plan);assert.deepEqual((joined.result as any).values.map((x:any)=>[x.group,x.value]),[["East",420],["West",210]]);assert.equal(joined.reconciliation.unmatchedRows,0);
   await db.analyticsField.updateMany({where:{datasetId:second,sourceName:"customer_id"},data:{approvedAt:null}});await assert.rejects(()=>executeCrossDatasetPlan(workspace.id,datasetId,second,plan),AnalystInputError);
  });
  const queue=()=>queueAnalystModel({workspaceId:workspace.id,datasetId,datasetVersionId:versionId,targetField:"revenue",period,limit:10,userId:user.id,action:"ANALYST_PREDICTIVE_MODEL_QUEUED"});
  await t.test("DeepInfra contract completes a customer question with verified calculations and token accounting",async()=>{
   const original=globalThis.fetch,previous={NODE_ENV:process.env.NODE_ENV,ANALYST_MODEL_ENABLED:process.env.ANALYST_MODEL_ENABLED,ANALYST_MODEL:process.env.ANALYST_MODEL,DEEPINFRA_API_KEY:process.env.DEEPINFRA_API_KEY};let calls=0;
   Object.assign(process.env,{NODE_ENV:"production",ANALYST_MODEL_ENABLED:"true",ANALYST_MODEL:"phase2-contract-success",DEEPINFRA_API_KEY:"test-only-key"});
   const response={kind:"STANDARD",reason:"Revenue total",metricId:"revenue",targetField:null,horizon:3,objective:"MEASURE",resolvedQuestion:"Total revenue",metricKeys:["revenue"],fieldNames:["revenue"],subquestions:["Total revenue"],requiredEvidence:["AGGREGATE"],ambiguity:{needsClarification:false,reason:null},canAnswer:true,tool:"aggregate",metricField:"revenue",dimensionField:null,dateField:null,aggregation:"sum",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10,explanation:"This sums the prepared revenue records."};
   globalThis.fetch=async(url,init)=>{calls++;assert.equal(String(url),"https://api.deepinfra.com/v1/openai/chat/completions");const payload=JSON.parse(String(init?.body));assert.equal(payload.stream,false);assert.equal(payload.chat_template_kwargs.enable_thinking,false);return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(response)}}],usage:{prompt_tokens:11,completion_tokens:7}}))};
   try{const result=await question("Total revenue");assert.equal(result.response.status,200);assert.equal(result.body.evidence.result.value,630);assert.equal(result.body.evidence.planningSource,"local-model");assert.ok(calls>=3);assert.equal(result.body.evidence.modelUsage.promptTokens,calls*11);assert.equal(result.body.evidence.modelUsage.completionTokens,calls*7)}finally{globalThis.fetch=original;for(const [name,value] of Object.entries(previous)){if(value===undefined)delete process.env[name];else process.env[name]=value}}
  });
  await t.test("DeepInfra unavailability and malformed responses fall back safely for supported customer questions",async()=>{
   const original=globalThis.fetch,previous={NODE_ENV:process.env.NODE_ENV,ANALYST_MODEL_ENABLED:process.env.ANALYST_MODEL_ENABLED,ANALYST_MODEL:process.env.ANALYST_MODEL,DEEPINFRA_API_KEY:process.env.DEEPINFRA_API_KEY};
   Object.assign(process.env,{NODE_ENV:"production",ANALYST_MODEL_ENABLED:"true",DEEPINFRA_API_KEY:"test-only-key"});
   try{for(const outcome of ["unavailable","invalid"]){process.env.ANALYST_MODEL="phase2-contract-"+outcome;globalThis.fetch=async()=>outcome==="unavailable"?new Response("private-provider-response",{status:503}):new Response(JSON.stringify({choices:[{message:{content:"invalid-json"}}]}));const result=await question("Total revenue");assert.equal(result.response.status,200);assert.equal(result.body.evidence.result.value,630);assert.doesNotMatch(JSON.stringify(result.body),/private-provider-response|invalid-json/)}}finally{globalThis.fetch=original;for(const [name,value] of Object.entries(previous)){if(value===undefined)delete process.env[name];else process.env[name]=value}}
  });
  await t.test("model admission deduplicates across parallel requests and charges once",async()=>{
   const jobs=await Promise.all([queue(),queue(),queue()]);assert.equal(new Set(jobs.map(j=>j?.id)).size,1);assert.equal((await usage()).modelRuns,1);
  });
  await t.test("worker validation failure refunds exactly once and exposes actionable data requirement",async()=>{
   const result=await processNextAnalystModelJob();assert.equal(result.failed,1);assert.equal((await usage()).modelRuns,0);const job=await db.analystModelJob.findFirstOrThrow({where:{workspaceId:workspace.id}});assert.equal(job.status,"FAILED");assert.match(job.error!,/50|predictor/);await processNextAnalystModelJob();assert.equal((await usage()).modelRuns,0);
  });
  await t.test("audit failure rolls back model job and allowance together",async()=>{
   const original=db.$transaction.bind(db);
   db.$transaction=(async(fn:any,options:any)=>original(typeof fn==="function"?async(tx:any)=>{tx.auditLog.create=async()=>{throw new Error("private-queue-error")};return fn(tx)}:fn,options)) as typeof db.$transaction;
   try{await assert.rejects(queue,/private-queue-error/)}finally{db.$transaction=original}
   assert.equal((await usage()).modelRuns,0);assert.equal(await db.analystModelJob.count({where:{workspaceId:workspace.id,status:"QUEUED"}}),0);
  });
  await t.test("expired worker admission refunds once; stopped worker cannot persist a model",async()=>{
   const job=(await queue())!;await db.analystModelJob.update({where:{id:job.id},data:{status:"PROCESSING",startedAt:new Date(Date.now()-31*60000)}});const result=await processNextAnalystModelJob();assert.equal(result.failed,1);assert.equal((await usage()).modelRuns,0);await processNextAnalystModelJob();assert.equal((await usage()).modelRuns,0);
   await assert.rejects(()=>runPredictiveModel(datasetId,"revenue","old-version",job.id),/changed/);
  });
  await t.test("successful worker persists model and completion together despite later audit failure",async()=>{
   const csv="date,revenue,ad_spend,region\n"+Array.from({length:160},(_,i)=>[new Date(Date.UTC(2024,0,1+i)).toISOString(),100+i*2+(i%5),20+i*.4,i%2?"East":"West"].join(",")).join("\n");
   const imported=await importFile("Model history",csv);assert.equal(imported.response.status,200);const modelDataset=imported.body.dataset.id,modelVersion=imported.body.version.id;
   const job=(await queueAnalystModel({workspaceId:workspace.id,datasetId:modelDataset,datasetVersionId:modelVersion,targetField:"revenue",period,limit:10,userId:user.id,action:"ANALYST_PREDICTIVE_MODEL_QUEUED"}))!;
   const original=db.auditLog.create.bind(db.auditLog);db.auditLog.create=(async(args:any)=>{if(args.data.action==="ANALYST_AUTONOMOUS_PREDICTIVE_MODEL_COMPLETED")throw new Error("private-audit-error");return original(args)}) as unknown as typeof db.auditLog.create;
   try{const result=await processNextAnalystModelJob();assert.equal(result.completed,1);assert.equal(result.failed,0)}finally{db.auditLog.create=original}
   assert.equal((await db.analystModelJob.findUniqueOrThrow({where:{id:job.id}})).status,"COMPLETED");assert.equal((await usage()).modelRuns,1);
   const model=await db.analystPredictiveModel.findFirstOrThrow({where:{datasetId:modelDataset}});assert.equal(model.datasetVersionId,modelVersion);assert.ok(JSON.parse(model.evaluationJson).holdout.r2>.9);
   await assert.rejects(()=>runPredictiveModel(modelDataset,"revenue",modelVersion,job.id),/no longer processing/);
  });
  await t.test("expected data errors stay actionable; unexpected error logs contain only classification and reference",()=>{
   const logs:unknown[]=[];const original=console.error;console.error=(...args)=>logs.push(args);
   try{const known=analystFailure(new AnalystInputError("Choose an approved metric."),"question","planning");assert.equal(known.status,422);assert.equal(logs.length,0);const result=analystFailure(new Error("private-password"),"question","persistence");assert.equal(result.status,502);assert.doesNotMatch(JSON.stringify([result,logs]),/private-password/);assert.ok(JSON.stringify(logs).includes(result.body.reference!))}finally{console.error=original}
  });
 }finally{await db.authRateLimit.deleteMany({where:{key:{endsWith:user.id}}});await db.analyticsWorkspace.delete({where:{id:workspace.id}});await db.user.delete({where:{id:user.id}});await db.$disconnect();await rm(root,{recursive:true,force:true})}
});
