import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analystSeriesAnomaly,analystSimpleRegression,analystTrendForecast } from "../lib/analyst/advanced";
import { detectAdvancedIntent } from "../lib/analyst/intelligence";

test("Phase 3 trend forecast is deterministic and backtested when history is sufficient",()=>{
  const r=analystTrendForecast([100,110,120,130,140,150,160,170],3);
  assert.equal(r.forecast.length,3);
  assert.ok(Math.abs(r.forecast[0]-180)<1e-9);
  assert.ok(Math.abs(r.slopePerPeriod-10)<1e-9);
  assert.equal(r.backtest.available,true);
  assert.ok(r.backtest.mae<1e-9);
});

test("Phase 3 forecast enforces history and horizon boundaries",()=>{
  assert.throws(()=>analystTrendForecast([1,2,3,4,5],3),/at least 6 prepared monthly periods/);
  assert.equal(analystTrendForecast([1,2,3,4,5,6],99).forecast.length,6);
  assert.equal(analystTrendForecast([1,2,3,4,5,6],0).forecast.length,1);
  assert.equal(analystTrendForecast([1,2,3,4,5,6],Number.NaN).forecast.length,3);
});

test("robust anomaly detection flags an extreme latest month without calling normal variation anomalous",()=>{
  assert.equal(analystSeriesAnomaly([100,101,99,100,102,200]).flagged,true);
  assert.equal(analystSeriesAnomaly([100,101,99,100,102,101]).flagged,false);
  const fallback=analystSeriesAnomaly([100,100,100,100,100,120]);
  assert.equal(fallback.method,"STANDARD_Z_FALLBACK");
  assert.equal(fallback.flagged,true);
});

test("bounded predictive relationship uses deterministic holdout evaluation",()=>{
  const pairs=Array.from({length:50},(_,i)=>({x:i+1,y:2*(i+1)+5}));
  const r=analystSimpleRegression(pairs);
  assert.ok(Math.abs(r.result.coefficient-2)<1e-9);
  assert.equal(r.result.holdoutRows,10);
  assert.ok((r.evaluation.r2??0)>.999999);
  assert.ok(r.evaluation.mae<1e-9);
  assert.throws(()=>analystSimpleRegression(pairs.slice(0,29)),/at least 30 complete numeric rows/);
});

test("advanced intent recognizes metric-qualified unexpected spikes",()=>{
  const fields:any[]=[{sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"}];
  const metrics:any[]=[{key:"revenue",name:"Revenue",fieldName:"revenue",aggregation:"sum",format:"CURRENCY"}];
  const intent=detectAdvancedIntent("unexpected revenue spike",fields,metrics);
  assert.equal(intent?.kind,"ANOMALY");
  assert.equal(intent?.metricId,"revenue");
});

test("advanced intent resolves generic predict phrasing only to an approved target",()=>{
  const fields:any[]=[
    {sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"},
    {sourceName:"churned",label:"Churned",semanticKey:"churn",dataType:"NUMBER",role:"METRIC"},
  ];
  const metrics:any[]=[{key:"revenue",name:"Revenue",fieldName:"revenue",aggregation:"sum",format:"CURRENCY"}];
  const intent=detectAdvancedIntent("predict churned",fields,metrics);
  assert.equal(intent?.kind,"MODEL");
  assert.equal(intent?.targetField,"churned");
  assert.equal(detectAdvancedIntent("predict invented outcome",fields,metrics),null);
});

test("Phase 3 schema persists forecasts, scenarios, anomalies, bounded models and hashed live sources",()=>{
  const schema=readFileSync("prisma/schema.prisma","utf8");
  for(const model of ["AnalystForecast","AnalystScenario","AnalystAnomaly","AnalystPredictiveModel","AnalystDataSource","AnalystDataReceipt"])assert.match(schema,new RegExp("model "+model));
  assert.match(schema,/sourceVersionIdsJson/);
  assert.match(schema,/secretHash\s+String/);
  assert.doesNotMatch(schema,/^\s+secret\s+String/m);
});

test("advanced API preserves customer ownership and approved metric boundaries",()=>{
  const route=readFileSync("app/api/analyst/advanced/route.ts","utf8");
  assert.match(route,/sameOrigin\(req\)/);
  assert.match(route,/workspaceId:context\.workspace\.id/);
  assert.match(route,/approvedAt:\{not:null\}/);
  assert.match(route,/runForecast/);
  assert.match(route,/runAnomalyDetection/);
  assert.match(route,/queueAnalystModel/);
 assert.match(readFileSync("lib/analyst/model-queue.ts","utf8"),/analystModelJob\.create/);
  assert.match(route,/createScenario/);
  assert.match(route,/latest dataset version is still being prepared/);
});

test("live source secrets are one-way hashed and ingestion is bearer-authenticated, bounded and rate limited",()=>{
  const sources=readFileSync("app/api/analyst/sources/route.ts","utf8");
  const ingest=readFileSync("app/api/analyst/sources/[id]/ingest/route.ts","utf8");
  assert.match(sources,/createHash\("sha256"\)/);
  assert.match(sources,/randomBytes\(32\)/);
  assert.match(sources,/secretHash:hashSecret\(secret\)/);
  assert.match(sources,/dataset\.versions\[0\]\.status!=="APPROVED"/);
  assert.match(sources,/ANALYST_DATA_SOURCE_DELETED/);
  assert.match(sources,/analystSourceLimit/);
  assert.match(ingest,/timingSafeEqual/);
  assert.match(ingest,/Bearer /);
  assert.match(ingest,/idempotency-key/);
  assert.match(ingest,/Idempotency-Key must be 8 to 200 characters/);
  assert.match(ingest,/analystDataReceipt\.findUnique/);
  assert.match(ingest,/payloadHash/);
  assert.match(ingest,/already used with a different payload/);
  assert.match(ingest,/5\*1024\*1024/);
  assert.match(ingest,/consumeRateLimit\("analyst:live:"/);
  assert.doesNotMatch(ingest,/sameOrigin\(/);
});

test("live ingestion autonomously prepares schema changes and refreshes proactive layers",()=>{
  const live=readFileSync("lib/analyst/live.ts","utf8");
  assert.match(live,/applyAutonomousSemanticModel/);
  assert.match(live,/status:"PREPARING"/);
  assert.match(live,/refreshProactiveAnalytics/);
  assert.match(live,/refreshAdvancedAnalytics/);
  assert.doesNotMatch(live,/ANALYST_MAPPING_REQUIRED|notifyAdmin/);
  assert.match(live,/analystDataReceipt\.create/);
  assert.match(live,/analyticsDatasetVersion\.aggregate/);
});

test("advanced refresh does not deploy models and automatically refreshes only configured forecasts plus anomaly checks",()=>{
  const advanced=readFileSync("lib/analyst/advanced.ts","utf8");
  assert.match(advanced,/analystForecast\.findMany/);
  assert.match(advanced,/analystMetric\.findMany/);
  assert.match(advanced,/buildAutonomousModel/);
  assert.match(readFileSync("lib/analyst/modeling.ts","utf8"),/RANDOM_FOREST/);
  assert.doesNotMatch(advanced,/deployModel|productionScoring|scoreEndpoint/);
});

test("forecast scenarios refresh with their baseline and anomaly notifications are idempotent",()=>{
  const advanced=readFileSync("lib/analyst/advanced.ts","utf8");
  assert.match(advanced,/analystScenario\.findMany/);
  assert.match(advanced,/analystScenario\.update/);
  assert.match(advanced,/if\(r\.anomaly&&!r\.anomaly\.notifiedAt\)/);
  assert.match(advanced,/analyst-anomaly\/"\+r\.anomaly\.id/);
});

test("source-cycle retention removes multi-version advanced derived values",()=>{
  const retention=readFileSync("lib/data-retention.ts","utf8");
  assert.match(retention,/analystForecast\.findMany/);
  assert.match(retention,/analystAnomaly\.findMany/);
  assert.match(retention,/sourceVersionIdsJson/);
  assert.match(retention,/analystForecast\.deleteMany/);
  assert.match(retention,/analystAnomaly\.deleteMany/);
  assert.match(retention,/analystDataReceipt\.deleteMany/);
});

test("Phase 3 customer and admin surfaces expose advanced tools with explicit limitations",()=>{
  const page=readFileSync("app/account/analyst/advanced/page.tsx","utf8");
  const admin=readFileSync("app/admin/analyst/page.tsx","utf8");
  assert.match(page,/Generate forecast/);
  assert.match(page,/Anomaly detection/);
  assert.match(page,/Build predictive model/);
  assert.match(page,/Live data source/);
  assert.match(page,/Predictive relationships do not establish causation/);
  assert.match(admin,/Advanced intelligence/);
});

test("Phase 3 legal and deployment documentation matches implemented boundaries",()=>{
  const privacy=readFileSync("app/privacy/page.tsx","utf8");
  const terms=readFileSync("app/terms/page.tsx","utf8");
  const readme=readFileSync("README.md","utf8");
  const checklist=readFileSync("docs/production-launch-checklist.md","utf8");
  assert.match(privacy,/one-way hash of the webhook secret/);
  assert.match(privacy,/standalone subscription/);
  assert.match(terms,/predictive association does not establish causation/);
  assert.match(terms,/do not include custom API engineering or third-party integrations/);
  assert.match(readme,/Predictive modeling is an autonomous, bounded structured-data workflow/);
  assert.match(readme,/50,000 rows and 100 columns/);
  assert.match(checklist,/live webhook creation/);
});

test("Phase 3 migration covers every advanced intelligence model and source lineage",()=>{
  const migration=readFileSync("prisma/migrations/20260930050000_postgresql_baseline/migration.sql","utf8");
  for(const table of ["AnalystForecast","AnalystScenario","AnalystAnomaly","AnalystPredictiveModel","AnalystDataSource","AnalystDataReceipt"])assert.match(migration,new RegExp('CREATE TABLE "'+table+'"'));
  assert.match(migration,/sourceVersionIdsJson/);
  assert.match(migration,/secretHash/);
  assert.match(migration,/payloadHash/);
});


test("local Analyst development enables the bounded local language model and keeps deterministic fallback",()=>{
  const env=readFileSync(".env.development","utf8");
  const preflight=readFileSync("scripts/analyst-development-preflight.ts","utf8");
  const pkg=JSON.parse(readFileSync("package.json","utf8"));
  for(const key of ["ANALYST_MONTHLY_QUESTION_LIMIT","ANALYST_MONTHLY_MODEL_RUN_LIMIT","ANALYST_DATASET_LIMIT","ANALYST_SOURCE_LIMIT"])assert.match(env,new RegExp("^"+key+"=\\\"[1-9]\\d*\\\"$","m"));
  assert.match(env,/^ANALYST_LOCAL_MODEL_ENABLED="true"$/m);
  assert.match(env,/^ANALYST_LOCAL_MODEL_CONTEXT_TOKENS="8192"$/m);
  assert.match(env,/^ANALYST_LOCAL_MODEL_MAX_INPUT_CHARS="24000"$/m);
  assert.match(env,/^ANALYST_LOCAL_MODEL_THINKING="false"$/m);
  assert.match(preflight,/loadDevelopmentEnvironment\(\)/);
  assert.match(preflight,/process\.env\[key\]=/);
  assert.match(preflight,/!intelligence\.enabled\|\|health\.ok/);
  assert.match(preflight,/deterministic Analyst mode is available/);
  assert.equal(pkg.scripts["db:dev:setup"],"npm run db:dev:up && npm run db:dev:migrate && npm run db:dev:seed");
});
