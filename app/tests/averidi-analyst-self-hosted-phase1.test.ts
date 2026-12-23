import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deterministicPlan,deterministicInterpretation,validatePlan,localIntelligenceConfiguration } from "../lib/analyst/intelligence";

const fields=[
  {sourceName:"order_date",label:"Order Date",semanticKey:"transaction_date",dataType:"DATE",role:"DATE"},
  {sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"},
  {sourceName:"cost",label:"Cost",semanticKey:"cost",dataType:"NUMBER",role:"METRIC"},
  {sourceName:"region",label:"Region",semanticKey:"geography",dataType:"TEXT",role:"DIMENSION"},
];
const metrics=[{key:"revenue",name:"Revenue",fieldName:"revenue",aggregation:"sum",format:"NUMBER"}];

test("Analyst source contains no OpenAI or paid AI runtime dependency",()=>{
  const files=["lib/analyst/intelligence.ts","lib/server-secrets.ts","lib/integration-verification.ts","app/api/analyst/conversations/[id]/messages/route.ts","app/api/analyst/route.ts",".env.example"];
  const joined=files.map(x=>readFileSync(x,"utf8")).join("\n");
  assert.doesNotMatch(joined,/OPENAI_API_KEY|OPENAI_ANALYST_MODEL|api\.openai\.com/i);
});

test("deterministic planner handles summary, aggregate, grouping and distribution",()=>{
  assert.equal(deterministicPlan("What data is available?",fields,metrics).tool,"summary");
  const total=deterministicPlan("What is total revenue?",fields,metrics);assert.equal(total.tool,"aggregate");assert.equal(total.metricField,"revenue");assert.equal(total.aggregation,"sum");
  const grouped=deterministicPlan("Show revenue by region",fields,metrics);assert.equal(grouped.tool,"group_by");assert.equal(grouped.dimensionField,"region");
  const distribution=deterministicPlan("Show the distribution of revenue",fields,metrics);assert.equal(distribution.tool,"distribution");assert.equal(distribution.metricField,"revenue");
});

test("deterministic planner requires explicit evidence for comparisons and drivers",()=>{
  const missing=deterministicPlan("Compare revenue by region",fields,metrics);assert.equal(missing.canAnswer,false);
  const compared=deterministicPlan("Compare revenue 2026-01-01 to 2026-03-31 versus 2026-04-01 to 2026-06-30",fields,metrics);assert.equal(compared.canAnswer,true);assert.equal(compared.tool,"compare_periods");
  const drivers=deterministicPlan("Which region contributed to the revenue change 2026-01-01 to 2026-03-31 versus 2026-04-01 to 2026-06-30?",fields,metrics);assert.equal(drivers.tool,"drivers");assert.equal(drivers.dimensionField,"region");
});

test("local model plans cannot invent fields or invalid tools",()=>{
  const good=validatePlan({canAnswer:true,reason:"ok",tool:"group_by",metricField:"revenue",dimensionField:"region",dateField:null,aggregation:"sum",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10},fields);
  assert.ok(good);
  assert.equal(validatePlan({...good,metricField:"invented_revenue"},fields),null);
  assert.equal(validatePlan({...good,tool:"run_sql"},fields),null);
});

test("deterministic interpretation reports verified values and preserves causation guard",()=>{
  assert.match(deterministicInterpretation({tool:"aggregate",field:"revenue",aggregation:"sum",value:1250,rowsConsidered:20},[]),/1,250/);
  const correlation=deterministicInterpretation({tool:"correlation",fieldA:"revenue",fieldB:"cost",pearsonCorrelation:.8,completePairs:20},[]);
  assert.match(correlation,/does not establish causation/);
});

test("local model configuration defaults to the self-hosted language layer",()=>{
  const old=process.env.ANALYST_LOCAL_MODEL_ENABLED;delete process.env.ANALYST_LOCAL_MODEL_ENABLED;
  const c=localIntelligenceConfiguration();assert.equal(c.valid,true);assert.equal(c.enabled,true);
  if(old===undefined)delete process.env.ANALYST_LOCAL_MODEL_ENABLED;else process.env.ANALYST_LOCAL_MODEL_ENABLED=old;
});

test("customer question route records planning source and performs calculations only in engine",()=>{
  const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
  assert.match(route,/executeAnalystPlan/);assert.match(route,/planningSource/);assert.match(route,/modelTelemetry\.promptTokens/);assert.match(route,/modelTelemetry\.completionTokens/);assert.match(route,/modelUsage/);
});
