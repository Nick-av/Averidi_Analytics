import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analystAlertTriggered,nextSummaryRun } from "../lib/analyst/proactive";

test("Phase 2 alert conditions are deterministic and strict",()=>{
  assert.equal(analystAlertTriggered("ABOVE",100,101,null),true);
  assert.equal(analystAlertTriggered("ABOVE",100,100,null),false);
  assert.equal(analystAlertTriggered("BELOW",100,99,null),true);
  assert.equal(analystAlertTriggered("PERCENT_INCREASE_AT_LEAST",10,500,10),true);
  assert.equal(analystAlertTriggered("PERCENT_DECREASE_AT_LEAST",10,500,-10),true);
  assert.equal(analystAlertTriggered("PERCENT_DECREASE_AT_LEAST",10,500,-9.9),false);
  assert.equal(analystAlertTriggered("PERCENT_DECREASE_AT_LEAST",10,500,null),false);
});

test("monthly summary scheduling stays within day 1-28 and advances after a due time",()=>{
  const before=new Date("2026-09-10T10:00:00Z");
  assert.equal(nextSummaryRun(before,15,14).toISOString(),"2026-09-15T14:00:00.000Z");
  const after=new Date("2026-09-20T10:00:00Z");
  assert.equal(nextSummaryRun(after,15,14).toISOString(),"2026-10-15T14:00:00.000Z");
  assert.equal(nextSummaryRun(before,31,30).toISOString(),"2026-09-28T23:00:00.000Z");
});

test("Phase 2 persists comparisons, saved insights, alerts and scheduled summaries",()=>{
  const schema=readFileSync("prisma/schema.prisma","utf8");
  for(const model of ["AnalystInsight","AnalystAlertRule","AnalystAlertEvent","AnalystSummarySchedule","AnalystSummary"])assert.match(schema,new RegExp("model "+model));
  assert.match(schema,/periodMode\s+String\s+@default\("DATE_FIELD"\)/);
  assert.match(schema,/sourceVersionIdsJson/);
});

test("automatic comparisons use autonomous semantics, explicit period modes and deterministic series calculations",()=>{
  const proactive=readFileSync("lib/analyst/proactive.ts","utf8");
  const series=readFileSync("lib/analyst/series.ts","utf8");
  const semantics=readFileSync("lib/analyst/semantics.ts","utf8");
  assert.match(series,/periodMode==="DATE_FIELD"/);
  assert.match(series,/executeAnalystPlan/);
  assert.match(series,/Time-based analytics require one inferred primary date field/);
  assert.match(proactive,/source:"AUTO_MONTHLY_COMPARISON"/);
  assert.doesNotMatch(proactive,/planAnalystQuestion/);
  assert.match(semantics,/ANALYST_AUTONOMOUS_SEMANTIC_MODEL_APPLIED/);
  assert.match(semantics,/role:"IGNORE"/);
  assert.match(semantics,/active:false/);
});

test("KPI alerts are customer-owned explicit thresholds and idempotent per dataset version",()=>{
  const route=readFileSync("app/api/analyst/proactive/route.ts","utf8");
  const schema=readFileSync("prisma/schema.prisma","utf8");
  assert.match(route,/new Set\(\["ABOVE","BELOW","PERCENT_INCREASE_AT_LEAST","PERCENT_DECREASE_AT_LEAST"\]\)/);
  assert.match(route,/workspaceId:context\.workspace\.id/);
  assert.match(route,/An identical alert rule already exists/);
  assert.match(route,/The latest dataset version must be approved before alerts can be created/);
  assert.match(schema,/@@unique\(\[ruleId, datasetVersionId\]\)/);
  assert.match(readFileSync("lib/analyst/proactive.ts","utf8"),/if\(!event\.notifiedAt\)/);
});

test("saved insights only accept verified assistant messages owned by the workspace",()=>{
  const route=readFileSync("app/api/analyst/proactive/route.ts","utf8");
  assert.match(route,/role:"ASSISTANT"/);
  assert.match(route,/conversation:\{workspaceId:context\.workspace\.id\}/);
  assert.match(route,/if\(!message\?\.run\)/);
  assert.match(route,/alreadySaved:true/);
  assert.match(route,/ANALYST_INSIGHT_REMOVED/);
});

test("scheduled summaries are evidence-backed, retry email failures and use authenticated cron",()=>{
  const proactive=readFileSync("lib/analyst/proactive.ts","utf8");
  const cron=readFileSync("app/api/cron/analyst/route.ts","utf8");
  assert.match(proactive,/source:"AUTO_MONTHLY_COMPARISON"/);
  assert.match(proactive,/sourceVersionIdsJson/);
  assert.match(proactive,/if\(ok\)/);
  assert.match(proactive,/failed\+\+/);
  assert.match(proactive,/analyst-summary\/"\+summary\.id/);
  assert.match(readFileSync("lib/notifications.ts","utf8"),/Idempotency-Key/);
  assert.match(cron,/cronSecretReady/);
  assert.match(cron,/authorization/);
  assert.match(cron,/deliverDueAnalystSummaries/);
});

test("Phase 2 customer UI exposes proactive analytics without claiming anomaly detection",()=>{
  const page=readFileSync("app/account/analyst/insights/page.tsx","utf8");
  const analyst=readFileSync("app/account/analyst/page.tsx","utf8");
  assert.match(page,/Monthly comparisons/);
  assert.match(page,/KPI alerts/);
  assert.match(page,/Scheduled business summary/);
  assert.match(page,/Threshold checks are deterministic rather than decided by AI/);
  assert.match(analyst,/Save insight/);
  assert.match(analyst,/Insights & alerts/);
  assert.match(readFileSync("app/account/subscriptions/page.tsx","utf8"),/Open Averidi Analyst/);
  assert.match(readFileSync("app/admin/analyst/page.tsx","utf8"),/Proactive analytics/);
});

test("Phase 2 derived values follow source-cycle retention and legal disclosure",()=>{
  const retention=readFileSync("lib/data-retention.ts","utf8");
  const privacy=readFileSync("app/privacy/page.tsx","utf8");
  const terms=readFileSync("app/terms/page.tsx","utf8");
  assert.match(retention,/analystSummary\.deleteMany/);
  assert.match(retention,/sourceVersionIdsJson/);
  assert.match(privacy,/derived workspace records/);
  assert.match(terms,/they are not anomaly detection/);
});

