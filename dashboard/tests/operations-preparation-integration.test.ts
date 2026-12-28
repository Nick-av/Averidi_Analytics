import {test,after} from "node:test";
import assert from "node:assert/strict";
import {dashboardDb as db} from "../src/server/db";
import {OPERATIONS_ANALYSIS_ENGINE_VERSION} from "../src/engines/analysis/pipeline";
import {createDomainLifecycleFixture,uploadDomainVersion,confirmDomainVersion,analyzeDomainVersion,cleanupDomainLifecycleFixture,addGroupedDomainWidget} from "./fixtures/domain-lifecycle";
import {generateWorkspaceDashboard,readWorkspaceDashboardData,refreshWorkspaceDashboard} from "../src/features/analysis/views";
import {requestDatasetAnalysis} from "../src/features/analysis/service";
after(()=>db.$disconnect());

const mappings=[
 {sourceField:"department",canonicalConcept:"CATEGORY"},{sourceField:"completed_units",canonicalConcept:"OPERATIONS_COMPLETED"},
 {sourceField:"labor_hours",canonicalConcept:"OPERATIONS_HOURS"},{sourceField:"cycle_hours",canonicalConcept:"OPERATIONS_CYCLE_HOURS"},
 {sourceField:"defective_units",canonicalConcept:"OPERATIONS_ERRORS"},{sourceField:"inspected_units",canonicalConcept:"OPERATIONS_INSPECTED"},
 {sourceField:"production_date",canonicalConcept:"TIME"}
];
const rules={grain:"RECORD",currency:null,currencyMode:"UNSPECIFIED",revenueBasis:"UNKNOWN",costBasis:"UNKNOWN",
 refundsIncluded:null,discountsIncluded:null,taxIncluded:null,shippingIncluded:null,cancellationTreatment:"ALREADY_EXCLUDED",
 returnTreatment:"ALREADY_NETTED",operationsPeriodConfirmed:true,operationsHoursBasisConfirmed:true,
 operationsCycleTimeBasisConfirmed:true,operationsErrorsAreDefectiveUnits:true,timezone:"UTC"};
const first="department,completed_units,labor_hours,cycle_hours,defective_units,inspected_units,production_date\nAssembly,10,5,20,1,20,2026-01-01\nPackaging,20,10,40,2,30,2026-01-02\nAssembly,8,4,16,1,16,2025-12-30\nPackaging,12,6,24,1,20,2025-12-31\n";
const second="department,completed_units,labor_hours,cycle_hours,defective_units,inspected_units,production_date\nAssembly,12,5,20,1,20,2026-01-01\nPackaging,22,10,40,2,30,2026-01-02\nAssembly,9,4,16,1,16,2025-12-30\nPackaging,13,6,24,1,20,2025-12-31\n";

test("Operations lifecycle: upload, automatic preparation, scoped confirmation, Operations engine, comparisons, dashboard, filters, refresh and version isolation",async()=>{
 const oldWorker=process.env.DASHBOARD_WORKER_ENABLED,oldSecret=process.env.DASHBOARD_SESSION_SECRET;
 process.env.DASHBOARD_WORKER_ENABLED="true";process.env.DASHBOARD_SESSION_SECRET="phase4-operations-lifecycle-".repeat(3);
 const f=await createDomainLifecycleFixture("OPERATIONS");
 try{
  const versionId=await uploadDomainVersion(f,first,"operations-lifecycle.csv");
  await confirmDomainVersion(f,versionId,mappings,rules,"OPERATIONS");
  const stored=await db.dashboardDatasetVersion.findUniqueOrThrow({where:{id:versionId}});
  const semantics=stored.semantics as Record<string,unknown>;
  assert.equal((semantics.operations as Record<string,unknown>).versionId,versionId);
  assert.equal(semantics.finance,undefined);assert.equal(semantics.marketing,undefined);
  const {analysis}=await analyzeDomainVersion(f,versionId,"OPERATIONS");
  assert.equal(analysis.engineVersion,OPERATIONS_ANALYSIS_ENGINE_VERSION);
  assert.equal(analysis.outcomes.find(x=>x.key==="OPERATIONS_COMPLETED_TOTAL")?.value,30);
  assert.equal(analysis.outcomes.find(x=>x.key==="OPERATIONS_LABOR_HOURS")?.value,15);
  assert.equal(analysis.outcomes.find(x=>x.key==="OPERATIONS_PRODUCTIVITY")?.value,2);
  assert.equal(analysis.outcomes.some(x=>["REVENUE","COST","PROFIT","GROSS_MARGIN"].includes(x.key)||x.key.startsWith("MARKETING_")),false);
  const view=await generateWorkspaceDashboard(f.actor,f.workspace.id,{datasetId:f.dataset.id,analysisId:analysis.id,template:"OPERATIONS"});
  const updatedAt=await addGroupedDomainWidget(f,view.id,"OPERATIONS_COMPLETED_TOTAL","department",["department"],analysis.outcomes);\n  const query={filters:[{type:"CATEGORY" as const,field:"department",value:"Assembly"},{type:"DATE_RANGE" as const,field:"production_date",value:"2026-01-01",end:"2026-01-02"}],compare:true};
  const data=await readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,query);
  assert.equal(data.analysis.outcomes.find(x=>x.key==="OPERATIONS_COMPLETED_TOTAL")?.value,30);
  assert.equal(data.analysis.outcomes.find(x=>x.key==="OPERATIONS_LABOR_HOURS")?.value,15);
  assert.ok(data.analysis.comparison,"Operations comparison must be available for the selected period");
  assert.equal(data.analysis.outcomes.some(x=>["REVENUE","COST","PROFIT","GROSS_MARGIN"].includes(x.key)||x.key.startsWith("MARKETING_")),false);\n  assert.equal(data.analysis.comparison?.OPERATIONS_COMPLETED_TOTAL.previous,8);\n  const grouped=await readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,{filters:[{type:"DATE_RANGE",field:"production_date",value:"2026-01-01",end:"2026-01-02"}],compare:false});\n  const completedChart=grouped.widgets.find(w=>w.metricKey==="OPERATIONS_COMPLETED_TOTAL"&&w.kind==="BAR");\n  assert.deepEqual(completedChart?.series.map(point=>[point.label,point.value]),[["Assembly",10],["Packaging",20]]);
  assert.equal(grouped.analysis.outcomes.some(x=>["REVENUE","COST","PROFIT","GROSS_MARGIN"].includes(x.key)||x.key.startsWith("MARKETING_")),false);
  const nextVersion=await uploadDomainVersion(f,second,"operations-lifecycle-v2.csv");\n  await assert.rejects(()=>requestDatasetAnalysis(f.actor,f.workspace.id,f.dataset.id,versionId,"OPERATIONS"),/VERSION_CONFLICT|CONFIRMATION_REQUIRED/);\n  await assert.rejects(()=>readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,{filters:[],compare:false}),/STALE_ANALYSIS/);
  await confirmDomainVersion(f,nextVersion,mappings,rules,"OPERATIONS");
  const next=await analyzeDomainVersion(f,nextVersion,"OPERATIONS");
  const refreshed=await refreshWorkspaceDashboard(f.actor,f.workspace.id,view.id,updatedAt);
  const current=await readWorkspaceDashboardData(f.actor,f.workspace.id,view.id,{filters:[],compare:false});
  assert.equal(current.analysisId,next.analysis.id);assert.equal(current.versionId,nextVersion);assert.ok(refreshed.updatedAt);
 }finally{
  await cleanupDomainLifecycleFixture(f);
  if(oldWorker===undefined)delete process.env.DASHBOARD_WORKER_ENABLED;else process.env.DASHBOARD_WORKER_ENABLED=oldWorker;
  if(oldSecret===undefined)delete process.env.DASHBOARD_SESSION_SECRET;else process.env.DASHBOARD_SESSION_SECRET=oldSecret;
 }
});
