import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildAutonomousModel } from "../lib/analyst/modeling";

test("numeric outcomes with any two values are autonomous binary classification",()=>{
  const rows=Array.from({length:220},(_,i)=>({outcome:i<110?2:5,signal:i,segment:i%3?"SMB":"Mid"}));
  const fields=[{sourceName:"outcome",dataType:"NUMBER",role:"METRIC"},{sourceName:"signal",dataType:"NUMBER",role:"METRIC"},{sourceName:"segment",dataType:"TEXT",role:"DIMENSION"}];
  const model=buildAutonomousModel(rows,"outcome",fields);
  assert.equal(model.problemType,"BINARY_CLASSIFICATION");
  assert.equal(model.positiveLabel,"5");
});

test("reliable dates automatically select time-ordered validation and latest holdout",()=>{
  const rows=Array.from({length:180},(_,i)=>({date:new Date(Date.UTC(2025,0,1+i)).toISOString(),revenue:100+i*3+(i%7),region:i%2?"East":"West"}));
  const fields=[{sourceName:"date",dataType:"DATE",role:"DATE"},{sourceName:"revenue",dataType:"NUMBER",role:"METRIC"},{sourceName:"region",dataType:"TEXT",role:"DIMENSION"}];
  const model=buildAutonomousModel(rows,"revenue",fields);
  assert.equal(model.modelCard.crossValidationStrategy,"TIME_ORDERED_FORWARD_VALIDATION");
  assert.equal(model.modelCard.holdoutStrategy,"LATEST_20_PERCENT_BY_TIME");
  assert.equal(model.modelCard.timeField,"date");
  assert.equal(model.robustnessChecks.temporalValidation.used,true);
});

test("data-driven leakage safeguards exclude copied outcomes without relying on the field name",()=>{
  const rows=Array.from({length:220},(_,i)=>({churn:i<110?"no":"yes",mystery:i<110?"no":"yes",tenure:i+1}));
  const fields=[{sourceName:"churn",dataType:"TEXT",role:"DIMENSION"},{sourceName:"mystery",dataType:"TEXT",role:"DIMENSION"},{sourceName:"tenure",dataType:"NUMBER",role:"METRIC"}];
  const model=buildAutonomousModel(rows,"churn",fields);
  assert.ok(model.modelCard.excludedFeatures.some((x:string)=>x.startsWith("mystery: data-driven target duplicate")));
});

test("commercial allowances are atomically reserved before expensive Analyst work",()=>{
  const usage=readFileSync("lib/analyst/usage.ts","utf8");
  const questions=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
  const advanced=readFileSync("app/api/analyst/advanced/route.ts","utf8");
  assert.match(usage,/updateMany/);
  assert.match(usage,/questions:\{lt:limit\}/);
  assert.match(usage,/questions:\{increment:1\}/);
  assert.match(usage,/modelRuns:\{lt:limit\}/);
  assert.match(usage,/modelRuns:\{increment:1\}/);
  assert.match(questions,/reserveAnalystAllowance\(context\.workspace\.id,period,"questions",limit\)/);
  assert.match(questions,/releaseAnalystAllowance\(context\.workspace\.id,period,"questions"\)/);
  assert.match(advanced,/queueAnalystModel/);
});

test("past-due subscriptions do not grant Analyst access and elapsed cancellations reconcile locally",()=>{
  const access=readFileSync("lib/analyst/access.ts","utf8");
  assert.match(access,/ANALYST_ACTIVE_STATUSES=\["ACTIVE","CANCELLATION_SCHEDULED"\]/);
  assert.doesNotMatch(access,/ANALYST_ACTIVE_STATUSES=\[[^\]]*"PAST_DUE"/);
  assert.match(access,/ANALYST_BILLING_OPEN_STATUSES=\["ACTIVE","PAST_DUE","CANCELLATION_SCHEDULED"\]/);
  assert.match(readFileSync("app/api/analyst/subscription/route.ts","utf8"),/status:\{in:ANALYST_BILLING_OPEN_STATUSES\}/);
  assert.match(access,/ANALYST_SUBSCRIPTION_RECONCILED_ENDED/);
  assert.match(access,/retentionDueAt/);
});

test("scheduled summaries recheck entitlement before creating or emailing an output",()=>{
  const proactive=readFileSync("lib/analyst/proactive.ts","utf8");
  const entitlement=proactive.indexOf("getAnalystAccess(schedule.workspace.user.id)");
  const insightQuery=proactive.indexOf("analystInsight.findMany");
  assert.ok(entitlement>=0&&insightQuery>entitlement);
});

test("predictive modeling is queued and processed outside the interactive request path",()=>{
  const route=readFileSync("app/api/analyst/advanced/route.ts","utf8");
  const worker=readFileSync("lib/analyst/advanced.ts","utf8");
  const cron=readFileSync("app/api/cron/analyst/route.ts","utf8");
  assert.match(route,/queueAnalystModel/);
 assert.match(readFileSync("lib/analyst/model-queue.ts","utf8"),/analystModelJob\.create/);
  assert.doesNotMatch(route,/runPredictiveModel\(/);
  assert.match(worker,/processNextAnalystModelJob/);
  assert.match(worker,/status:"PROCESSING"/);
  assert.match(worker,/getAnalystAccess/);
  assert.match(worker,/getAnalystAccess\(workspace.userId\)\)\.allowed/);
  assert.match(worker,/expectedVersionId/);
  assert.match(cron,/processNextAnalystModelJob/);
});

test("modeling workload and scope are explicitly bounded",()=>{
  const modeling=readFileSync("lib/analyst/modeling.ts","utf8");
  const page=readFileSync("app/account/analyst/advanced/page.tsx","utf8");
  const ask=readFileSync("app/account/analyst/page.tsx","utf8");
  assert.match(modeling,/rows\.length>5000/);
  assert.match(modeling,/names\.length>120/);
  const route=readFileSync("app/api/analyst/advanced/route.ts","utf8");
  assert.match(route,/datasetId/);
  assert.doesNotMatch(route,/secondaryDatasetId/);
  assert.match(page,/selected prepared dataset/);
  assert.match(page,/does not silently join separate datasets/);
  assert.match(ask,/only combines a second dataset when it can verify a safe relationship/);
});

test("advanced model results provide business-readable explanation before technical evidence",()=>{
  const advanced=readFileSync("lib/analyst/advanced.ts","utf8");
  const page=readFileSync("app/account/analyst/advanced/page.tsx","utf8");
  assert.match(advanced,/explanation:built\.explanation/);
  assert.match(page,/Why this model:/);
  assert.match(page,/Validation:/);
  assert.match(page,/Leakage safeguards:/);
  assert.match(page,/Technical evidence/);
});

test("Phase 2 migration adds only the isolated model-job queue",()=>{
  const migration=readFileSync("prisma/migrations/20260930050000_postgresql_baseline/migration.sql","utf8");
  assert.match(migration,/CREATE TABLE "AnalystModelJob"/);
  assert.doesNotMatch(migration,/DROP TABLE|DROP COLUMN|DELETE FROM/i);
});

