import {test,after} from "node:test";
import assert from "node:assert/strict";
import {dashboardDb as db} from "../src/server/db";
import {FINANCE_ANALYSIS_ENGINE_VERSION} from "../src/engines/analysis/pipeline";
import {createDomainLifecycleFixture,uploadDomainVersion,confirmDomainVersion,analyzeDomainVersion,cleanupDomainLifecycleFixture,addGroupedDomainWidget} from "./fixtures/domain-lifecycle";
after(()=>db.$disconnect());

const mappings=[
 {sourceField:"order_id",canonicalConcept:"ORDER"},{sourceField:"net_revenue",canonicalConcept:"REVENUE"},
 {sourceField:"cogs",canonicalConcept:"COST"},{sourceField:"department",canonicalConcept:"CATEGORY"},
 {sourceField:"order_date",canonicalConcept:"TIME"}
];
const rules={grain:"ORDER",currency:"USD",currencyMode:"SINGLE",revenueBasis:"NET",costBasis:"COGS",
 refundsIncluded:true,discountsIncluded:true,taxIncluded:false,shippingIncluded:false,
 cancellationTreatment:"ALREADY_EXCLUDED",returnTreatment:"ALREADY_NETTED",rowAmountsConfirmed:true,timezone:"UTC"};
const first="order_id,net_revenue,cogs,department,order_date\nP1,50,20,Assembly,2025-12-30\nP2,70,30,Packaging,2025-12-31\nC1,100,40,Assembly,2026-01-01\nC2,200,120,Packaging,2026-01-02\n";
const second="order_id,net_revenue,cogs,department,order_date\nP1,60,20,Assembly,2025-12-30\nP2,80,30,Packaging,2025-12-31\nC1,120,40,Assembly,2026-01-01\nC2,220,120,Packaging,2026-01-02\n";

test("Finance lifecycle: upload, automatic preparation, scoped confirmation, Finance engine, comparisons, dashboard, filters, refresh and version isolation",async()=>{
 const oldWorker=process.env.DASHBOARD_WORKER_ENABLED,oldSecret=process.env.DASHBOARD_SESSION_SECRET;
 process.env.DASHBOARD_WORKER_ENABLED="true";process.env.DASHBOARD_SESSION_SECRET="phase4-finance-lifecycle-".repeat(3);
 const f=await createDomainLifecycleFixture("FINANCIAL");
 try{
  const versionId=await uploadDomainVersion(f,first,"finance-lifecycle.csv");
  await confirmDomainVersion(f,versionId,mappings,rules,"FINANCE");
  const stored=await db.dashboardDatasetVersion.findUniqueOrThrow({where:{id:versionId}});
  const semantics=stored.semantics as Record<string,unknown>;
  assert.equal((semantics.finance as Record<string,unknown>).versionId,versionId);
  assert.equal(semantics.marketing,undefined);assert.equal(semantics.operations,undefined);
  const {analysis}=await analyzeDomainVersion(f,versionId,"FINANCIAL");
  assert.equal(analysis.engineVersion,FINANCE_ANALYSIS_ENGINE_VERSION);
  assert.equal(analysis.outcomes.find(x=>x.key==="REVENUE")?.value,300);
  assert.equal(analysis.outcomes.find(x=>x.key==="COST")?.value,160);
  assert.equal(analysis.outcomes.find(x=>x.key==="PROFIT")?.value,140);
  assert.equal(analysis.outcomes.some(x=>x.key.startsWith("MARKETING_")||x.key.startsWith("OPERATIONS_")),false);
  const view=await (await import("../src/features/analysis/views")).generateWorkspaceDashboard(f.actor,f.workspace.id,{datasetId:f.dataset.id,analysisId:analysis.id,template:"FINANCIAL"});
  const updatedAt=await addGroupedDomainWidget(f,view.id,"REVENUE","department",["department"],analysis.outcomes);\n  const query={filters:[{type:"CATEGORY" as const,field:"department",value:"Assembly"},{type:"DATE_RANGE" as const,field:"order_date",value:"2026-01-01",end:"2026-01-02"}],compare:true};
  const data=await (await import("../src/features/analysis/views")).readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,query);
  assert.equal(data.analysis.outcomes.find(x=>x.key==="REVENUE")?.value,100);
  assert.equal(data.analysis.outcomes.find(x=>x.key==="PROFIT")?.value,60);\n  assert.equal(data.analysis.comparison?.REVENUE.previous,50);
  assert.ok(data.analysis.comparison,"Finance-owned comparison results must be attached to the dashboard analysis");
  assert.equal(data.analysis.outcomes.some(x=>x.key.startsWith("MARKETING_")||x.key.startsWith("OPERATIONS_")),false);
  assert.equal(data.analysis.comparison.REVENUE.current,100);
  assert.equal(data.analysis.comparison.REVENUE.previous,50);\n  const grouped=await (await import("../src/features/analysis/views")).readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,{filters:[{type:"DATE_RANGE",field:"order_date",value:"2026-01-01",end:"2026-01-02"}],compare:false});\n  const revenueChart=grouped.widgets.find(w=>w.metricKey==="REVENUE"&&w.kind==="BAR");\n  assert.deepEqual(revenueChart?.series.map(point=>[point.label,point.value]),[["Assembly",100],["Packaging",200]]);
  assert.equal(grouped.analysis.outcomes.some(x=>x.key.startsWith("MARKETING_")||x.key.startsWith("OPERATIONS_")),false);
  const nextVersion=await uploadDomainVersion(f,second,"finance-lifecycle-v2.csv");\n  await assert.rejects(async ()=> (await import("../src/features/analysis/views")).readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,{filters:[],compare:false}),/STALE_ANALYSIS/);
  await assert.rejects(()=>import("../src/features/analysis/service").then(m=>m.requestDatasetAnalysis(f.actor,f.workspace.id,f.dataset.id,versionId)),/VERSION_CONFLICT|CONFIRMATION_REQUIRED/);
  await confirmDomainVersion(f,nextVersion,mappings,rules,"FINANCE");
  const next=await analyzeDomainVersion(f,nextVersion,"FINANCIAL");
  const refreshed=await (await import("../src/features/analysis/views")).refreshWorkspaceDashboard(f.actor,f.workspace.id,view.id,updatedAt);
  const current=await (await import("../src/features/analysis/views")).readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,{filters:[],compare:false});
  assert.equal(current.analysisId,next.analysis.id);
  assert.equal(current.versionId,nextVersion);
  assert.ok(refreshed.updatedAt);
 }finally{
  await cleanupDomainLifecycleFixture(f);
  if(oldWorker===undefined)delete process.env.DASHBOARD_WORKER_ENABLED;else process.env.DASHBOARD_WORKER_ENABLED=oldWorker;
  if(oldSecret===undefined)delete process.env.DASHBOARD_SESSION_SECRET;else process.env.DASHBOARD_SESSION_SECRET=oldSecret;
 }
});
