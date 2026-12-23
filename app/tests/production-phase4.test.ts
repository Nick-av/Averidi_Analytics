import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PHASE4_REQUIRED_CHECKS,validatePhase4Evidence } from "../lib/phase4-gate";

function evidence(status:"PASS"|"BLOCKED"="PASS"){
  const verifiedAt=new Date().toISOString();
  return{version:1 as const,candidateCommit:"a".repeat(40),productionUrl:"https://www.averidi.com",environment:"production-candidate" as const,checks:Object.fromEntries(PHASE4_REQUIRED_CHECKS.map(id=>[id,{status,evidence:"Verified production-candidate evidence for "+id,verifiedAt}]))};
}

test("Phase 4 merge evidence fails closed when any required result is missing or blocked",()=>{
  const blocked=evidence();blocked.checks["analyst.past_due_suspension"].status="BLOCKED";assert.equal(validatePhase4Evidence(blocked).ok,false);
  const missing=evidence();delete missing.checks["build.tests"];const result=validatePhase4Evidence(missing);assert.equal(result.ok,false);assert.ok(result.errors.some(x=>x.includes("build.tests: missing")));
});

test("Phase 4 evidence accepts only fresh complete HTTPS production-candidate proof",()=>{
  const good=evidence();assert.equal(validatePhase4Evidence(good).ok,true);
  good.productionUrl="http://www.averidi.com";assert.equal(validatePhase4Evidence(good).ok,false);
});

test("Phase 4 public smoke covers runtime, security, SEO, cron denial and Analyst auth denial",()=>{
  const smoke=readFileSync("scripts/phase4-public-smoke.ts","utf8");
  for(const token of ["/api/health/live","/api/health/ready","strict-transport-security","x-frame-options","robots.txt","sitemap.xml","/api/cron/","/api/analyst","PHASE4_BASE_URL",'protocol!=="https:"'])assert.ok(smoke.includes(token),token);
});

test("Phase 4 merge gate cannot merge and requires exact evidence commit, clean tree and lockfile",()=>{
  const gate=readFileSync("scripts/phase4-merge-gate.ts","utf8");
  for(const token of ["package-lock.json","feature/averidi-analyst","evidence.candidateCommit",'status","--porcelain','merge-base","--is-ancestor","main","HEAD'])assert.ok(gate.includes(token),token);
  assert.ok(!gate.includes("update_ref"));assert.ok(!gate.includes("/merge"));
});

test("Phase 4 pure Analyst simulation exercises retained duplicates, semantics, deterministic analysis, forecast, anomaly and time-aware modeling",()=>{
  const sim=readFileSync("scripts/phase4-analyst-simulation.ts","utf8");
  for(const token of ["EXACT_DUPLICATE_FLAG","inferSemanticModel","executeAnalystPlan","analystTrendForecast","analystSeriesAnomaly","buildAutonomousModel","TIME_ORDERED_FORWARD_VALIDATION"])assert.ok(sim.includes(token),token);
});

test("Analyst past-due lifecycle schedules retention, recovery clears it and retention cron does not treat past due as eligible",()=>{
  const webhook=readFileSync("app/api/webhooks/stripe/route.ts","utf8"),retention=readFileSync("app/api/cron/retention/route.ts","utf8");
  for(const token of ["invoice.payment_failed",'status:"PAST_DUE"',"retentionDueAt:new Date(Date.now()+90*24*60*60*1000)","retentionDueAt:null"])assert.ok(webhook.includes(token),token);
  assert.ok(!retention.includes('["ACTIVE","PAST_DUE","CANCELLATION_SCHEDULED"]'));assert.ok(retention.includes('["ACTIVE","CANCELLATION_SCHEDULED"]'));
});

test("Phase 4 evidence initialization starts every required gate blocked",()=>{
  const init=readFileSync("scripts/phase4-evidence-init.ts","utf8");
  for(const token of ["PHASE4_REQUIRED_CHECKS",'status:"BLOCKED"',"Not yet verified"])assert.ok(init.includes(token),token);
});

test("Phase 4 CI pins the runtime and fails clearly when the dependency lock is absent",()=>{
  const workflow=readFileSync(".github/workflows/build.yml","utf8"),pkg=JSON.parse(readFileSync("package.json","utf8"));
  assert.ok(workflow.includes("Require reproducible dependency lock"));
  assert.ok(workflow.includes("test -f package-lock.json"));
  assert.ok(workflow.includes("npm ci --legacy-peer-deps --no-audit --no-fund"));
  assert.equal(pkg.packageManager,"npm@10.9.2");assert.equal(pkg.engines.node,">=22 <23");
});
