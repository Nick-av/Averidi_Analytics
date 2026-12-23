import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PHASE4_REQUIRED_CHECKS,validatePhase4Evidence } from "../lib/phase4-gate";

test("Phase 4 evidence requires Averidi intelligence, not an external paid AI provider",()=>{
 assert.ok(PHASE4_REQUIRED_CHECKS.includes("external.analyst_intelligence" as any));
 assert.ok(!PHASE4_REQUIRED_CHECKS.some(x=>String(x).includes("openai")));
});

test("Phase 4 deterministic simulation covers the current autonomous architecture",()=>{
 const sim=readFileSync("scripts/phase4-analyst-simulation.ts","utf8");
 for(const token of ["ingestAnalystRows","inferSemanticModel","deterministicPlan","detectAdvancedIntent","validatePlan","executeAnalystPlan","analystTrendForecast","analystSeriesAnomaly","buildAutonomousModel"])assert.match(sim,new RegExp(token));
 assert.match(sim,/inventedFieldRejected/);
 assert.match(sim,/TIME_ORDERED_FORWARD_VALIDATION/);
});

test("Phase 4 merge gate accepts the integration branch but never performs a merge",()=>{
 const gate=readFileSync("scripts/phase4-merge-gate.ts","utf8");
 assert.match(gate,/integration\/averidi-analyst/);
 assert.doesNotMatch(gate,/git",\["merge"|git",\["push"|pulls.*merge/);
});

test("Phase 4 evidence remains fail closed",()=>{
 const checks=Object.fromEntries(PHASE4_REQUIRED_CHECKS.map(id=>[id,{status:"BLOCKED",evidence:"Not verified yet.",verifiedAt:new Date().toISOString()}]));
 const result=validatePhase4Evidence({version:1,candidateCommit:"a".repeat(40),productionUrl:"https://www.averidi.com",environment:"production-candidate",checks});
 assert.equal(result.ok,false);assert.ok(result.errors.length>=PHASE4_REQUIRED_CHECKS.length);
});

test("legacy OpenAI Analyst adapter is not referenced by current regression or Phase 4 tests",()=>{
 const sources=["tests/averidi-analyst.test.ts","scripts/phase4-analyst-simulation.ts","lib/phase4-gate.ts","docs/phase4-production-simulation.md"].map(x=>readFileSync(x,"utf8")).join("\n");
 assert.doesNotMatch(sources,/lib\/analyst\/ai\.ts|OPENAI_API_KEY|OPENAI_ANALYST_MODEL|external\.openai_model/);
});
