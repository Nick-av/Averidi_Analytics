import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deterministicPlan } from "../lib/analyst/intelligence";
import { nextSummaryRun } from "../lib/analyst/proactive";

const fields:any[]=[
 {sourceName:"date",label:"Date",semanticKey:"transaction_date",dataType:"DATE",role:"DATE"},
 {sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"},
 {sourceName:"region",label:"Region",semanticKey:"geography",dataType:"TEXT",role:"DIMENSION"},
];
const metrics:any[]=[{key:"revenue",name:"Revenue",fieldName:"revenue",aggregation:"sum",format:"CURRENCY"}];

test("business-language relative periods produce bounded comparison plans",()=>{
 for(const q of [
  "How did revenue change last month compared with the previous month?",
  "Compare revenue this month vs last month",
  "How did revenue change last quarter compared with the previous quarter?",
  "Compare revenue this quarter vs last quarter",
  "Compare revenue YTD vs last year",
 ]){
  const plan=deterministicPlan(q,fields,metrics);
  assert.equal(plan.canAnswer,true,q);
  assert.equal(plan.tool,"compare_periods",q);
  assert.equal(plan.metricField,"revenue",q);
  assert.equal(plan.dateField,"date",q);
  for(const key of ["periodAStart","periodAEnd","periodBStart","periodBEnd"] as const)assert.match(String(plan[key]),/^20\d\d-\d\d-\d\d$/,q+" "+key);
 }
});

test("unsupported relative comparison asks for business periods rather than technical setup",()=>{
 const plan=deterministicPlan("Compare revenue over time",fields,metrics);
 assert.equal(plan.canAnswer,false);
 assert.match(plan.reason,/periods/i);
 assert.match(plan.reason,/last month/i);
});

test("attention questions route through the autonomous business pulse",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(route,/buildBusinessPulse/);
 assert.match(route,/language\.kind==="ATTENTION"/);
 assert.match(route,/business_pulse/);
});

test("customer overview exposes branded PDF report and CSV evidence export",()=>{
 const page=readFileSync("app/account/analyst/overview/page.tsx","utf8");
 const route=readFileSync("app/api/analyst/report/route.ts","utf8"),report=readFileSync("lib/analyst/report-pdf.ts","utf8"),downloads=readFileSync("components/account/AnalystDownloads.tsx","utf8");
 assert.match(page,/AnalystDownloads/);assert.match(downloads,/\/api\/analyst\//);
 assert.match(downloads,/Export verified CSV/);
 assert.match(report,/Business Analytics Report/);
 assert.match(report,/deterministic analytics engine/);
 assert.match(route,/ANALYST_PDF_REPORT_EXPORTED/);
});

test("standalone conversation copy never claims Monthly Analytics is required",()=>{
 const route=readFileSync("app/api/analyst/conversations/route.ts","utf8");
 assert.doesNotMatch(route,/Monthly Analytics subscription is required/);
 assert.match(route,/Averidi Analyst subscription is required/);
});


test("summary scheduler supports daily weekly and monthly cadences",()=>{
 const now=new Date("2026-09-29T12:00:00Z");
 assert.equal(nextSummaryRun(now,1,14,"DAILY",1).toISOString(),"2026-09-29T14:00:00.000Z");
 assert.equal(nextSummaryRun(now,1,14,"WEEKLY",3).toISOString(),"2026-09-30T14:00:00.000Z");
 assert.equal(nextSummaryRun(now,1,14,"MONTHLY",1).toISOString(),"2026-10-01T14:00:00.000Z");
 const schema=readFileSync("prisma/schema.prisma","utf8");
 assert.match(schema,/cadence\s+String\s+@default\("MONTHLY"\)/);
 assert.match(schema,/dayOfWeek\s+Int\s+@default\(1\)/);
});


test("completed predictive models are surfaced automatically to the customer",()=>{
 const advanced=readFileSync("lib/analyst/advanced.ts","utf8");
 assert.match(advanced,/ANALYST_MODEL_READY/);
 assert.match(advanced,/notifyUser\(workspace\.userId/);
 assert.match(advanced,/analyst-model-ready\//);
 const api=readFileSync("app/api/analyst/route.ts","utf8");
 const page=readFileSync("app/account/analyst/page.tsx","utf8");
 assert.match(api,/modelJobs/);
 assert.match(page,/Predictive modeling/);
 assert.match(page,/Completed\. Your validated model is ready to review/);
});

test("defined-scope acceptance benchmark is a mandatory CI gate",()=>{
 const pkg=JSON.parse(readFileSync("package.json","utf8"));
 const workflow=readFileSync(".github/workflows/build.yml","utf8");
 const benchmark=readFileSync("scripts/analyst-scope-acceptance.ts","utf8");
 assert.equal(pkg.scripts["analyst:acceptance"],"tsx scripts/analyst-scope-acceptance.ts");
 assert.match(workflow,/npm run analyst:acceptance/);
 assert.match(benchmark,/numericalTruth:"PASS"/);
 assert.match(benchmark,/safeRefusal:"PASS"/);
 assert.match(benchmark,/intentRouting:"PASS"/);
});


test("governed multi-dataset analysis requires verified safe relationships",()=>{
 const relationships=readFileSync("lib/analyst/relationships.ts","utf8");
 const multi=readFileSync("lib/analyst/multi-dataset.ts","utf8");
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 const page=readFileSync("app/account/analyst/page.tsx","utf8");
 assert.match(relationships,/Many-to-many dataset relationships are not safe/);
 assert.match(relationships,/unexpectedly multiply business records/);
 assert.match(multi,/confidence<\.8/);
 assert.match(multi,/status:"STALE"/);
 assert.match(multi,/selected metric dataset/);
 assert.match(route,/executeCrossDatasetPlan/);
 assert.match(route,/choose the dataset containing the metric as the primary dataset/);
 assert.match(page,/Also use/);
});
