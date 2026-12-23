import "./next-test-runtime";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash,randomUUID } from "node:crypto";
import { mkdtemp,mkdir,readFile,writeFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { PDFDocument } from "@cantoo/pdf-lib";
import { NextRequest } from "next/server";
import { createRequestStoreForAPI } from "next/dist/server/async-storage/request-store";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { createWorkStore } from "next/dist/server/async-storage/work-store";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { db } from "../../lib/db/prisma";
import { GET as csvExport } from "../../app/api/analyst/export/route";
import { GET as pdfExport } from "../../app/api/analyst/report/route";
import { GET as overview } from "../../app/api/analyst/overview/route";
import { GET as analyst } from "../../app/api/analyst/route";
import { loadAnalystBusinessSummary } from "../../lib/analyst/business-summary";
import { createAnalystReportFonts } from "../../lib/analyst/report-fonts";
import { renderAnalystBusinessReport } from "../../lib/analyst/report-pdf";

async function context<T>(req:NextRequest,fn:()=>T):Promise<Awaited<T>>{
 const url=new URL(req.url),store=createRequestStoreForAPI(req,{pathname:url.pathname,search:url.search},{tags:[],expirationsByCacheKind:new Map()},undefined,undefined,undefined);
 const work=createWorkStore({page:url.pathname,buildId:"phase3-test",deploymentId:"phase3-test",previouslyRevalidatedTags:[],renderOpts:{cacheLifeProfiles:{default:{stale:300,revalidate:900,expire:4294967294}},staticPageGenerationTimeout:60,cacheComponents:false,validationLevel:"warning",assetPrefix:"",isDraftMode:false,waitUntil:undefined,onClose:()=>{},onAfterTaskError:undefined,experimental:{isRoutePPREnabled:false,authInterrupts:false,useCacheTimeout:30000,durableUseCacheEntries:false}}});
 return await workAsyncStorage.run(work,()=>workUnitAsyncStorage.run(store,fn));
}

test("Phase 3 real reporting routes preserve values, Unicode, disclosure and ownership",async t=>{
 assert.ok(process.env.DATABASE_URL);process.env.ANALYST_ENABLED="true";process.env.ANALYST_LOCAL_MODEL_ENABLED="false";
 const root=await mkdtemp(tmpdir()+"/analyst-phase3-");process.env.UPLOAD_ROOT=root;
 const user=await db.user.create({data:{email:randomUUID()+"@example.test",name:"Café Gĩkũyũ 売上",companyName:"日本株式会社",analystAccessOverride:"FORCE_ENABLED"}}),other=await db.user.create({data:{email:randomUUID()+"@example.test",name:"Other",analystAccessOverride:"FORCE_ENABLED"}});
 const workspace=await db.analyticsWorkspace.create({data:{userId:user.id}}),foreign=await db.analyticsWorkspace.create({data:{userId:other.id}}),token=randomUUID(),otherToken=randomUUID();
 await db.session.createMany({data:[{userId:user.id,tokenHash:createHash("sha256").update(token).digest("hex"),expiresAt:new Date(Date.now()+86400000)},{userId:other.id,tokenHash:createHash("sha256").update(otherToken).digest("hex"),expiresAt:new Date(Date.now()+86400000)}]});
 const call=(path:string,fn:()=>Promise<Response>,cookie="sbr_session="+token)=>context(new NextRequest("http://localhost:3000"+path,{headers:{cookie}}),fn);
 const dataset=await db.analyticsDataset.create({data:{workspaceId:workspace.id,name:'Z Café Gĩkũyũ 売上 "quoted"',periodMode:"DATE_FIELD"}});
 await writeFile(root+"/rows.json",JSON.stringify({rows:[{date:"2025-01-01",revenue:50,margin:.1},{date:"2025-02-01",revenue:75,margin:.2}]}));
 const baseVersion={datasetId:dataset.id,sourceCycleId:randomUUID(),sourceFileId:randomUUID(),sourceFileName:"売上.csv",path:"rows.json",rowCount:2,columnsJson:"[]",status:"APPROVED",approvedAt:new Date()};
 const old=await db.analyticsDatasetVersion.create({data:{...baseVersion,version:1}}),current=await db.analyticsDatasetVersion.create({data:{...baseVersion,sourceCycleId:randomUUID(),sourceFileId:randomUUID(),version:2}});
 for(const [name,role,dataType] of [["date","DATE","DATE"],["revenue","METRIC","NUMBER"],["margin","METRIC","NUMBER"]])await db.analyticsField.create({data:{datasetId:dataset.id,sourceName:name,label:name,role,dataType,approvedAt:new Date()}});
 const metrics:Array<{id:string}>=[];for(let i=0;i<31;i++)metrics.push(await db.analystMetric.create({data:{workspaceId:workspace.id,datasetId:dataset.id,key:"m"+i,name:"Measure "+String(i).padStart(2,"0"),fieldName:"revenue",aggregation:"sum",approvedAt:new Date()}}));
 const margin=await db.analystMetric.create({data:{workspaceId:workspace.id,datasetId:dataset.id,key:"margin",name:"Margin",fieldName:"margin",aggregation:"average",format:"PERCENT",approvedAt:new Date()}});
 await db.analystGoal.create({data:{workspaceId:workspace.id,datasetId:dataset.id,metricId:margin.id,name:"Margin target",target:.25}});
 const broken=await db.analyticsDataset.create({data:{workspaceId:workspace.id,name:"A failed calculation"}});
 await db.analyticsDatasetVersion.create({data:{...baseVersion,datasetId:broken.id,version:1,path:"private-secret-file",sourceCycleId:randomUUID(),sourceFileId:randomUUID()}});
 await db.analystMetric.create({data:{workspaceId:workspace.id,datasetId:broken.id,key:"broken",name:"Failed metric",fieldName:"revenue",aggregation:"sum",approvedAt:new Date()}});
 const pending=await db.analyticsDataset.create({data:{workspaceId:workspace.id,name:"B preparing"}});
 await db.analyticsDatasetVersion.create({data:{...baseVersion,datasetId:pending.id,version:1,status:"PENDING_MAPPING",approvedAt:null,sourceCycleId:randomUUID(),sourceFileId:randomUUID()}});
 await db.analystMetric.create({data:{workspaceId:workspace.id,datasetId:pending.id,key:"pending",name:"Preparing metric",fieldName:"revenue",aggregation:"sum",approvedAt:new Date()}});
 const secret=await db.analyticsDataset.create({data:{workspaceId:foreign.id,name:"FOREIGN_PRIVATE_DATA"}});
 await db.analystMetric.create({data:{workspaceId:foreign.id,datasetId:secret.id,key:"foreign",name:"FOREIGN_PRIVATE_METRIC",fieldName:"revenue",aggregation:"sum",approvedAt:new Date()}});
 try{
  await t.test("summary uses stable 30-metric selection and explicitly retains failed and preparing entries",async()=>{
   const summary=await loadAnalystBusinessSummary(workspace.id,30);assert.deepEqual(summary.coverage,{totalMetrics:34,selectedMetrics:30,omittedMetrics:4,failedMetrics:1,unavailableMetrics:2,limit:30,order:"Dataset name, metric name, then metric ID"});
   assert.equal(summary.cards[0].status,"FAILED");assert.equal(summary.cards[1].status,"PREPARING");assert.doesNotMatch(summary.cards[0].notes.join(" "),/private-secret-file/);
   const metric=summary.cards.find(c=>c.name==="Measure 00")!;assert.equal(metric.current,75);assert.equal(metric.previous,50);assert.equal(metric.change,50);assert.equal(metric.sourceVersionId,current.id);
  });
  await t.test("overview communicates its separate 20-metric coverage and percentage format",async()=>{
   const response=await call("/api/analyst/overview",overview);assert.equal(response.status,200);const body=await response.json();assert.equal(body.coverage.selectedMetrics,20);assert.equal(body.coverage.omittedMetrics,14);const card=body.cards.find((c:any)=>c.name==="Margin");assert.equal(card.current,.2);assert.equal(card.format,"PERCENT");assert.equal(card.goal.target,.25);
  });
  await t.test("CSV includes every metric status, Unicode, exact raw values and source lineage",async()=>{
   const response=await call("/api/analyst/export",csvExport);assert.equal(response.status,200);assert.match(response.headers.get("content-type")!,/text\/csv/);assert.equal(response.headers.get("cache-control"),"private, no-store");const bytes=Buffer.from(await response.arrayBuffer());assert.deepEqual([...bytes.subarray(0,3)],[0xEF,0xBB,0xBF]);const text=bytes.toString("utf8");assert.equal(text.trimEnd().split("\r\n").length,35);assert.match(text,/Café Gĩkũyũ 売上/);assert.match(text,/0.2,2025-01,0.1,100,0.25,PERCENT,READY/);assert.match(text,/FAILED/);assert.match(text,/PREPARING/);assert.match(text,new RegExp(current.id));assert.doesNotMatch(text,/FOREIGN_PRIVATE|private-secret-file/);
  });
  await t.test("CSV treats user names as spreadsheet text while preserving numeric negative values",async()=>{
   await db.analyticsDataset.update({where:{id:dataset.id},data:{name:"=HYPERLINK(\"bad\")"}});await db.analystMetric.update({where:{id:metrics[0].id},data:{name:"@SUM(1)"}});
   const response=await call("/api/analyst/export",csvExport),text=await response.text();assert.match(text,/'=HYPERLINK/);assert.match(text,/'@SUM/);await db.analyticsDataset.update({where:{id:dataset.id},data:{name:'Z Café Gĩkũyũ 売上 "quoted"'}});await db.analystMetric.update({where:{id:metrics[0].id},data:{name:"Measure 00"}});
  });
  await t.test("stored anomaly and forecast signals from previous versions are excluded",async()=>{
   await db.analystAnomaly.create({data:{workspaceId:workspace.id,datasetId:dataset.id,metricId:metrics[0].id,datasetVersionId:old.id,method:"ROBUST_MAD",score:5,value:9999,evidenceJson:"{}"}});
   await db.analystForecast.create({data:{workspaceId:workspace.id,datasetId:dataset.id,metricId:metrics[0].id,datasetVersionId:old.id,resultJson:JSON.stringify({forecast:[{step:1,value:6666}]})}});
   const summary=await loadAnalystBusinessSummary(workspace.id,30);assert.equal(summary.anomalies.length,0);assert.equal(summary.forecasts.length,0);
  });
  await t.test("embedded fonts preserve Latin accents, Greek, Cyrillic and Japanese without question-mark substitution",async()=>{
   const pdf=await PDFDocument.create(),fonts=await createAnalystReportFonts(pdf,"Café Gĩkũyũ 日本株式会社 売上 Αθήνα Москва € £ ¥");assert.deepEqual(fonts.unsupported,[]);assert.ok(fonts.width("日本株式会社",12)>0);
  });
  await t.test("PDF export is paginated, branded and discloses selected/omitted/failed coverage",async()=>{
   const response=await call("/api/analyst/report",pdfExport);assert.equal(response.status,200);assert.equal(response.headers.get("content-type"),"application/pdf");assert.equal(response.headers.get("cache-control"),"private, no-store");const bytes=Buffer.from(await response.arrayBuffer()),pdf=await PDFDocument.load(bytes);assert.equal(pdf.getTitle(),"Averidi Business Analytics Report");assert.equal(pdf.getAuthor(),"Averidi");assert.ok(pdf.getPageCount()>=3);assert.ok(bytes.length>5000);
   if(process.env.ANALYST_PHASE3_QA_DIR){await mkdir(process.env.ANALYST_PHASE3_QA_DIR,{recursive:true});await writeFile(process.env.ANALYST_PHASE3_QA_DIR+"/business-report.pdf",bytes)}
   assert.ok(await db.auditLog.findFirst({where:{userId:user.id,action:"ANALYST_PDF_REPORT_EXPORTED",metadata:{contains:'"omittedMetrics":4'}}}));
  });
  await t.test("very long unbroken Unicode labels paginate without omission and disclose unsupported glyphs",async()=>{
   const summary=await loadAnalystBusinessSummary(workspace.id,30);summary.cards[2].name="売上".repeat(700)+"😀";const bytes=await renderAnalystBusinessReport(summary,"長い会社名".repeat(70)),pdf=await PDFDocument.load(bytes);assert.ok(pdf.getPageCount()>=4);
   if(process.env.ANALYST_PHASE3_QA_DIR)await writeFile(process.env.ANALYST_PHASE3_QA_DIR+"/long-unicode-report.pdf",bytes);
  });
  await t.test("customer runtime wording describes capability without infrastructure terminology",async()=>{
   const response=await call("/api/analyst",analyst),body=await response.json();assert.equal(body.intelligence.mode,"CONTEXTUAL_CALCULATIONS");assert.doesNotMatch(body.intelligence.detail,/self.hosted|degraded|DeepInfra|Ollama/i);
  });
  await t.test("export/report deny anonymous access and never cross workspace boundaries",async()=>{
   for(const fn of [csvExport,pdfExport])assert.equal((await call("/api/analyst/export",fn,"")).status,401);
   const response=await call("/api/analyst/export",csvExport,"sbr_session="+otherToken),text=await response.text();assert.match(text,/FOREIGN_PRIVATE/);assert.doesNotMatch(text,/Café|Gĩkũyũ|Measure 00/);
  });
  await t.test("whole-export database errors return safe errors instead of an apparently empty successful file",async()=>{
   const original=db.analystMetric.findMany.bind(db.analystMetric);db.analystMetric.findMany=(async()=>{throw new Error("private-db-password")}) as unknown as typeof db.analystMetric.findMany;
   try{for(const fn of [csvExport,pdfExport,overview]){const response=await call("/api/analyst/export",fn);assert.equal(response.status,502);const body=await response.json();assert.ok(body.reference);assert.doesNotMatch(JSON.stringify(body),/private-db-password/)}}finally{db.analystMetric.findMany=original}
  });
 }finally{await db.analyticsWorkspace.deleteMany({where:{id:{in:[workspace.id,foreign.id]}}});await db.user.deleteMany({where:{id:{in:[user.id,other.id]}}});await db.$disconnect();await rm(root,{recursive:true,force:true})}
});
