import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { executeAnalystPlan,type AnalystPlan } from "../lib/analyst/engine";

const fields=[
  {sourceName:"date",label:"Date",dataType:"DATE",role:"DATE",semanticKey:"transaction_date",approvedAt:new Date()},
  {sourceName:"product",label:"Product",dataType:"TEXT",role:"DIMENSION",semanticKey:"product",approvedAt:new Date()},
  {sourceName:"revenue",label:"Revenue",dataType:"NUMBER",role:"METRIC",semanticKey:"revenue",approvedAt:new Date()},
];
const rows=[
  {date:"2026-07-10",product:"A",revenue:100},
  {date:"2026-07-20",product:"B",revenue:50},
  {date:"2026-08-10",product:"A",revenue:120},
  {date:"2026-08-20",product:"B",revenue:30},
];

test("Analyst calculations are deterministic and use approved fields",()=>{
  const plan:AnalystPlan={canAnswer:true,reason:"",tool:"aggregate",metricField:"revenue",dimensionField:null,dateField:null,aggregation:"sum",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10};
  assert.equal((executeAnalystPlan(rows,plan,fields).result as any).value,300);
  assert.throws(()=>executeAnalystPlan(rows,{...plan,metricField:"secret"},fields),/not approved/);
  assert.throws(()=>executeAnalystPlan(rows,{...plan,metricField:"revenue"},fields.map(f=>f.sourceName==="revenue"?{...f,role:"IGNORE"}:f)),/not approved/);
});

test("Analyst group and period comparisons are server-calculated",()=>{
  const group:AnalystPlan={canAnswer:true,reason:"",tool:"group_by",metricField:"revenue",dimensionField:"product",dateField:null,aggregation:"sum",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10};
  const grouped=executeAnalystPlan(rows,group,fields).result as any;
  assert.deepEqual(grouped.values.map((x:any)=>[x.group,x.value]),[["A",220],["B",80]]);
  const compare:AnalystPlan={...group,tool:"compare_periods",dimensionField:null,dateField:"date",periodAStart:"2026-07-01",periodAEnd:"2026-07-31T23:59:59Z",periodBStart:"2026-08-01",periodBEnd:"2026-08-31T23:59:59Z"};
  const result=executeAnalystPlan(rows,compare,fields).result as any;
  assert.equal(result.periodA.value,150);assert.equal(result.periodB.value,150);assert.equal(result.percentChange,0);
});

test("Phase 1 keeps AI behind semantic approval, ownership, usage and evidence controls",()=>{
  const schema=readFileSync("prisma/schema.prisma","utf8");
  const intelligence=readFileSync("lib/analyst/intelligence.ts","utf8");
  const ask=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
  const ingest=readFileSync("app/api/analyst/datasets/route.ts","utf8");
  const admin=readFileSync("app/api/admin/analyst/route.ts","utf8");
  const retention=readFileSync("lib/data-retention.ts","utf8");
  assert.match(schema,/model AnalyticsDatasetVersion/);
  assert.match(schema,/model AnalystRun/);
  assert.match(schema,/model AnalystUsage/);
  assert.match(intelligence,/validatePlan/);
  assert.match(intelligence,/Never calculate results or invent fields/);
  assert.match(intelligence,/deterministicPlan/);
  assert.doesNotMatch(intelligence,/loadDatasetRows/);
  assert.match(ask,/requireAnalystWorkspace/);
  assert.match(ask,/analystMonthlyLimit/);
  assert.match(ask,/executeAnalystPlan/);
  assert.match(ask,/evidenceJson/);
  assert.match(ask,/latest dataset version is still being prepared/);
  assert.match(ingest,/formData\(\)/);
  assert.match(ingest,/applyAutonomousSemanticModel/);
  assert.match(readFileSync("lib/analyst/semantics.ts","utf8"),/ANALYST_AUTONOMOUS_SEMANTIC_MODEL_APPLIED/);
  assert.match(retention,/analyticsDatasetVersion\.deleteMany/);
  assert.doesNotMatch(readFileSync("app/account/analyst/page.tsx","utf8"),/Request analyst review/);
  assert.match(readFileSync("app/api/support/route.ts","utf8"),/supportTicket\.create/);
  assert.match(readFileSync("lib/analyst/ingest.ts","utf8"),/exceljs-hardened/);
  assert.doesNotMatch(readFileSync("package.json","utf8"),/"exceljs":/);
});

test("Analyst is linked from customer and admin portals and disclosed in legal pages",()=>{
  const account=readFileSync("components/account/AccountPortalShell.tsx","utf8");
  assert.match(account,/\["Averidi Analyst", "\/account\/analyst"\]/);
  assert.match(account,/nav\.map\(\(\[label, href\]\)/);
  assert.match(readFileSync("app/admin/page.tsx","utf8"),/href="\/admin\/analyst"/);
  assert.match(readFileSync("app/privacy/page.tsx","utf8"),/Averidi Analyst/);
  assert.match(readFileSync("app/terms/page.tsx","utf8"),/Averidi Analyst/);
});
