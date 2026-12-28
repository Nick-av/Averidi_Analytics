import {test,after} from "node:test";
import assert from "node:assert/strict";
import {dashboardDb as db} from "../src/server/db";
import {MARKETING_ANALYSIS_ENGINE_VERSION} from "../src/engines/analysis/pipeline";
import {createDomainLifecycleFixture,uploadDomainVersion,confirmDomainVersion,analyzeDomainVersion,cleanupDomainLifecycleFixture,addGroupedDomainWidget} from "./fixtures/domain-lifecycle";
import {generateWorkspaceDashboard,readWorkspaceDashboardData,refreshWorkspaceDashboard} from "../src/features/analysis/views";
import {requestDatasetAnalysis} from "../src/features/analysis/service";
after(()=>db.$disconnect());

const mappings=[
 {sourceField:"campaign",canonicalConcept:"CHANNEL"},{sourceField:"spend",canonicalConcept:"MARKETING_SPEND"},
 {sourceField:"leads",canonicalConcept:"MARKETING_LEADS"},{sourceField:"conversions",canonicalConcept:"MARKETING_CONVERSIONS"},
 {sourceField:"attributed_revenue",canonicalConcept:"ATTRIBUTED_REVENUE"},{sourceField:"report_date",canonicalConcept:"TIME"}
];
const rules={grain:"RECORD",currency:"USD",currencyMode:"SINGLE",revenueBasis:"NET",costBasis:"UNKNOWN",
 refundsIncluded:null,discountsIncluded:null,taxIncluded:null,shippingIncluded:null,cancellationTreatment:"ALREADY_EXCLUDED",
 returnTreatment:"ALREADY_NETTED",marketingAttribution:"SOURCE_REPORTED",marketingSpendDeduplicated:true,timezone:"UTC"};
const first="campaign,spend,leads,conversions,attributed_revenue,report_date\nSearch,100,20,4,400,2026-01-01\nSocial,50,10,2,100,2026-01-02\nSearch,80,16,3,300,2025-12-30\nSocial,40,8,1,80,2025-12-31\n";
const second="campaign,spend,leads,conversions,attributed_revenue,report_date\nSearch,120,20,4,480,2026-01-01\nSocial,60,10,2,120,2026-01-02\nSearch,90,16,3,330,2025-12-30\nSocial,50,8,1,100,2025-12-31\n";

test("Marketing lifecycle: upload, automatic preparation, scoped confirmation, Marketing engine, comparisons, dashboard, filters, refresh and version isolation",async()=>{
 const oldWorker=process.env.DASHBOARD_WORKER_ENABLED,oldSecret=process.env.DASHBOARD_SESSION_SECRET;
 process.env.DASHBOARD_WORKER_ENABLED="true";process.env.DASHBOARD_SESSION_SECRET="phase4-marketing-lifecycle-".repeat(3);
 const f=await createDomainLifecycleFixture("MARKETING");
 try{
  const versionId=await uploadDomainVersion(f,first,"marketing-lifecycle.csv");
  await confirmDomainVersion(f,versionId,mappings,rules,"MARKETING");
  const stored=await db.dashboardDatasetVersion.findUniqueOrThrow({where:{id:versionId}});
  const semantics=stored.semantics as Record<string,unknown>;
  assert.equal((semantics.marketing as Record<string,unknown>).versionId,versionId);
  assert.equal(semantics.finance,undefined);assert.equal(semantics.operations,undefined);
  const {analysis}=await analyzeDomainVersion(f,versionId,"MARKETING");
  assert.equal(analysis.engineVersion,MARKETING_ANALYSIS_ENGINE_VERSION);
  assert.equal(analysis.outcomes.find(x=>x.key==="MARKETING_SPEND")?.value,150);
  assert.equal(analysis.outcomes.find(x=>x.key==="ATTRIBUTED_REVENUE")?.value,500);
  assert.equal(analysis.outcomes.find(x=>x.key==="MARKETING_ROAS")?.value,500/150);
  assert.equal(analysis.outcomes.some(x=>["REVENUE","COST","PROFIT","GROSS_MARGIN"].includes(x.key)||x.key.startsWith("OPERATIONS_")),false);
  const view=await generateWorkspaceDashboard(f.actor,f.workspace.id,{datasetId:f.dataset.id,analysisId:analysis.id,template:"MARKETING"});
  const updatedAt=await addGroupedDomainWidget(f,view.id,"MARKETING_SPEND","campaign",["campaign"],analysis.outcomes);\n  const query={filters:[{type:"CATEGORY" as const,field:"campaign",value:"Search"},{type:"DATE_RANGE" as const,field:"report_date",value:"2026-01-01",end:"2026-01-02"}],compare:true};
  const data=await readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,query);
  assert.equal(data.analysis.outcomes.find(x=>x.key==="MARKETING_SPEND")?.value,100);\n  assert.equal(data.analysis.comparison?.MARKETING_SPEND.previous,80);
  assert.equal(data.analysis.outcomes.find(x=>x.key==="ATTRIBUTED_REVENUE")?.value,400);
  assert.ok(data.analysis.comparison,"Marketing-owned comparison result should be exposed");
  assert.equal(data.analysis.outcomes.some(x=>["REVENUE","COST","PROFIT","GROSS_MARGIN"].includes(x.key)||x.key.startsWith("OPERATIONS_")),false);\n  const grouped=await readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,{filters:[{type:"DATE_RANGE",field:"report_date",value:"2026-01-01",end:"2026-01-02"}],compare:false});\n  const spendChart=grouped.widgets.find(w=>w.metricKey==="MARKETING_SPEND"&&w.kind==="BAR");\n  assert.deepEqual(spendChart?.series.map(point=>[point.label,point.value]),[["Search",100],["Social",50]]);
  assert.equal(grouped.analysis.outcomes.some(x=>["REVENUE","COST","PROFIT","GROSS_MARGIN"].includes(x.key)||x.key.startsWith("OPERATIONS_")),false);
  const nextVersion=await uploadDomainVersion(f,second,"marketing-lifecycle-v2.csv");\n  await assert.rejects(()=>requestDatasetAnalysis(f.actor,f.workspace.id,f.dataset.id,versionId,"MARKETING"),/VERSION_CONFLICT|CONFIRMATION_REQUIRED/);\n  await assert.rejects(()=>readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,{filters:[],compare:false}),/STALE_ANALYSIS/);
  await confirmDomainVersion(f,nextVersion,mappings,rules,"MARKETING");
  const next=await analyzeDomainVersion(f,nextVersion,"MARKETING");
  const refreshed=await refreshWorkspaceDashboard(f.actor,f.workspace.id,view.id,updatedAt);
  const current=await readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,{filters:[],compare:false});
  assert.equal(current.analysisId,next.analysis.id);assert.equal(current.versionId,nextVersion);assert.ok(refreshed.updatedAt);
 }finally{
  await cleanupDomainLifecycleFixture(f);
  if(oldWorker===undefined)delete process.env.DASHBOARD_WORKER_ENABLED;else process.env.DASHBOARD_WORKER_ENABLED=oldWorker;
  if(oldSecret===undefined)delete process.env.DASHBOARD_SESSION_SECRET;else process.env.DASHBOARD_SESSION_SECRET=oldSecret;
 }
});
