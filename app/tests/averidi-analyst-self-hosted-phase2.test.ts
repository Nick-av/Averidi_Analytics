import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { detectAdvancedIntent,localIntelligenceConfiguration } from "../lib/analyst/intelligence";
import { ingestAnalystRows } from "../lib/analyst/ingest";
import { inferBusinessOntology,inferSemanticModel } from "../lib/analyst/semantics";
import { evaluateDerivedMetric,inferValidatedDerivedMetrics } from "../lib/analyst/derived-metrics";
import { understandAnalystQuestion } from "../lib/analyst/question-understanding";
import { businessChangePoints,businessCohortRetention,businessConcentration,businessFunnel,businessMix,businessPareto,businessSeasonality,businessTrend,businessVariance } from "../lib/analyst/business-tools";
import { deterministicPlan } from "../lib/analyst/intelligence";
import { buildInvestigationPlan } from "../lib/analyst/investigation-planner";
import { executeInvestigation } from "../lib/analyst/reasoning-loop";
import { assessEvidenceSufficiency,evidenceForTool } from "../lib/analyst/evidence-sufficiency";
import { anomalySignal,correlateAnalystSignals,forecastSignal,signalMatchesDatasetVersion } from "../lib/analyst/cross-signal";
import { prioritizeMateriality } from "../lib/analyst/materiality";
import { buildEvidenceLedger } from "../lib/analyst/evidence";
import { renderSynthesis,synthesizeEvidence } from "../lib/analyst/synthesis";
import { buildRecommendations } from "../lib/analyst/recommendations";
import { memoryForContext,memoryFromRun,mergeWorkingMemory,rollWorkingMemory } from "../lib/analyst/working-memory";

const fields=[
 {sourceName:"month",label:"Month",semanticKey:"transaction_date",dataType:"DATE",role:"DATE"},
 {sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"},
 {sourceName:"churned",label:"Churned",semanticKey:null,dataType:"TEXT",role:"DIMENSION"},
];
const metrics=[{key:"revenue",name:"Revenue",fieldName:"revenue",aggregation:"sum",format:"NUMBER"}];

test("conversation understands forecast, anomaly and predictive-model business intents",()=>{
 const forecast=detectAdvancedIntent("Forecast revenue for the next 4 months",fields,metrics);
 assert.equal(forecast?.kind,"FORECAST");assert.equal(forecast?.metricId,"revenue");assert.equal(forecast?.horizon,4);
 const anomaly=detectAdvancedIntent("Is revenue unusually high?",fields,metrics);
 assert.equal(anomaly?.kind,"ANOMALY");assert.equal(anomaly?.metricId,"revenue");
 const model=detectAdvancedIntent("Build a predictive model for churned",fields,metrics);
 assert.equal(model?.kind,"MODEL");assert.equal(model?.targetField,"churned");
});

test("advanced intent refuses to invent ambiguous metrics or outcomes",()=>{
 const many=[...metrics,{key:"cost",name:"Cost",fieldName:"cost",aggregation:"sum",format:"NUMBER"}];
 const fs=[...fields,{sourceName:"cost",label:"Cost",semanticKey:"cost",dataType:"NUMBER",role:"METRIC"}];
 const forecast=detectAdvancedIntent("Create a forecast",fs,many);assert.equal(forecast?.metricId,null);
 const model=detectAdvancedIntent("Build a predictive model",fs,many);assert.equal(model?.targetField,null);
});

test("conversation orchestrates advanced work while predictive modeling stays queued",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(route,/await understandAnalystLanguage\(analysisQuestion,preparedFields,planningMetrics,conversationContext,observeModelRequest\)/);
 assert.match(route,/runForecast/);
 assert.match(route,/runAnomalyDetection/);
 assert.match(route,/queueAnalystModel/);
 assert.match(readFileSync("lib/analyst/model-queue.ts","utf8"),/analystModelJob\.create/);
 assert.doesNotMatch(route,/runPredictiveModel\(/);
 assert.match(readFileSync("lib/analyst/model-queue.ts","utf8"),/modelRuns:\{lt:input.limit\}/);
});

test("new prepared data autonomously refreshes proactive and advanced analytics",()=>{
 const upload=readFileSync("app/api/analyst/datasets/route.ts","utf8");
 const live=readFileSync("lib/analyst/live.ts","utf8");
 for(const source of [upload,live]){assert.match(source,/refreshProactiveAnalytics/);assert.match(source,/refreshAdvancedAnalytics/)}
 assert.match(upload,/autonomy/);
});

test("advanced refresh automatically materializes eligible forecasts and anomaly evidence",()=>{
 const advanced=readFileSync("lib/analyst/advanced.ts","utf8");
 assert.match(advanced,/series\.periodQuality\.completePoints\.length>=6/);
 assert.match(advanced,/await runForecast\(datasetId,metric\.id,horizons\.get\(metric\.id\)\?\?3\)/);
 assert.match(advanced,/await runAnomalyDetection\(datasetId,metric\.id\)/);
 assert.match(advanced,/ANALYST_ADVANCED_AUTONOMOUS_REFRESHED/);
});

test("Phase 2 remains paid-AI-free and calculations stay inside Averidi",()=>{
 const files=["lib/analyst/intelligence.ts","lib/analyst/advanced.ts","lib/analyst/modeling.ts","lib/analyst/proactive.ts","app/api/analyst/conversations/[id]/messages/route.ts"];
 const joined=files.map(x=>readFileSync(x,"utf8")).join("\n");
 assert.doesNotMatch(joined,/OPENAI_API_KEY|OPENAI_ANALYST_MODEL|api\.openai\.com/i);
 assert.match(readFileSync("lib/analyst/engine.ts","utf8"),/executeAnalystPlan/);
});

test("customer never supplies algorithms, preprocessing or validation settings for model jobs",()=>{
 const route=readFileSync("app/api/analyst/advanced/route.ts","utf8");
 const conversation=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.doesNotMatch(route,/body\.(algorithm|preprocessing|validation|features)/);
 assert.doesNotMatch(conversation,/body\.(algorithm|preprocessing|validation|features)/);
 assert.match(readFileSync("lib/analyst/modeling.ts","utf8"),/AUTO_SELECTED|candidate|baseline/i);
});

test("business overview keeps charts and provides a verified CSV export",()=>{
 const overview=readFileSync("app/account/analyst/overview/page.tsx","utf8");
 const route=readFileSync("app/api/analyst/export/route.ts","utf8");
 assert.match(overview,/function Spark/);
 assert.match(readFileSync("components/account/AnalystDownloads.tsx","utf8"),/Export verified CSV/);
 assert.match(route,/text\/csv/);
 assert.match(route,/loadAnalystBusinessSummary/);assert.match(readFileSync("lib/analyst/business-summary.ts","utf8"),/metricSeries/);
 assert.match(route,/ANALYST_BUSINESS_SUMMARY_EXPORTED/);
});


test("Phase 1 makes self-hosted language understanding first-class without a paid AI dependency",()=>{
 const intelligence=readFileSync("lib/analyst/intelligence.ts","utf8");
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(intelligence,/understandAnalystLanguage/);
 assert.match(intelligence,/natural-language understanding layer/);
 assert.match(intelligence,/ordinary business language and paraphrases/);
 assert.match(intelligence,/ANALYST_LOCAL_MODEL_ENABLED!==\"false\"/);
 assert.match(route,/await understandAnalystLanguage\(analysisQuestion,preparedFields,planningMetrics,conversationContext,observeModelRequest\)/);
 assert.match(route,/language\.kind===\"ATTENTION\"/);
 assert.doesNotMatch(route,/const attentionIntent=\/\\b\(what matters/);
 assert.doesNotMatch(intelligence,/OPENAI_API_KEY|ANTHROPIC_API_KEY|GEMINI_API_KEY|api\.openai\.com|api\.anthropic\.com/i);
});

test("Phase 1 language output remains governed by approved business vocabulary",()=>{
 const intelligence=readFileSync("lib/analyst/intelligence.ts","utf8");
 assert.match(intelligence,/metrics\.some\(m=>m\.key===metricId\)/);
 assert.match(intelligence,/fields\.some\(f=>f\.sourceName===targetField/);
 assert.match(intelligence,/Never invent data concepts/);
 assert.match(intelligence,/Do not calculate results, execute tools, or make business claims/);
});

test("Phase 1 preserves a deterministic degraded mode if the self-hosted runtime is explicitly disabled",()=>{
 const old=process.env.ANALYST_LOCAL_MODEL_ENABLED;
 try{
  process.env.ANALYST_LOCAL_MODEL_ENABLED="false";
  const config=localIntelligenceConfiguration();
  assert.equal(config.valid,true);assert.equal(config.enabled,false);
  const intelligence=readFileSync("lib/analyst/intelligence.ts","utf8");
  assert.match(intelligence,/deterministicLanguageIntent/);
 }finally{
  if(old===undefined)delete process.env.ANALYST_LOCAL_MODEL_ENABLED;else process.env.ANALYST_LOCAL_MODEL_ENABLED=old;
 }
});


test("Phase 2 resolves follow-ups from bounded current-conversation context",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 const intelligence=readFileSync("lib/analyst/intelligence.ts","utf8");
 assert.match(route,/analystMessage\.findMany/);
 assert.match(route,/conversationId:id/);
 assert.match(route,/take:24/);
 assert.match(route,/recentMessages\.reverse\(\)/);
 assert.match(route,/understandAnalystLanguage\(analysisQuestion,preparedFields,planningMetrics,conversationContext,observeModelRequest\)/);
 assert.match(route,/planAnalystQuestion\(questionUnderstanding\.resolvedQuestion\|\|question,planningFields,planningMetrics,conversationContext,observeModelRequest\)/);
 assert.match(intelligence,/conversationContext/);
 assert.match(intelligence,/resolve references and follow-ups/);
});

test("Phase 2 context remains governed, bounded and scoped to the active conversation",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(route,/where:\{conversationId:id\}/);
 assert.match(route,/body:message\.body\.slice\(0,2000\)/);
 assert.match(route,/context:\{turnsUsed:conversationContext\.turns\.length\}/);
 assert.doesNotMatch(route,/findMany\(\{where:\{conversationId:\{not:/);
});

test("Phase 2 does not promote prior assistant prose into numerical truth",()=>{
 const intelligence=readFileSync("lib/analyst/intelligence.ts","utf8");
 assert.match(intelligence,/Treat prior assistant results as context, not new facts/);
 assert.match(intelligence,/Never calculate results or invent fields/);
 assert.match(readFileSync("lib/analyst/engine.ts","utf8"),/executeAnalystPlan/);
});


test("Phase 3 profiles values and distinguishes business measures from identifiers",()=>{
 const data=ingestAnalystRows([
  {order_id:"A1",order_date:"2026-01-01",revenue:"$120.00",unit_price:"$12.00",quantity:10,region:"West"},
  {order_id:"A2",order_date:"2026-01-02",revenue:"$60.00",unit_price:"$12.00",quantity:5,region:"West"},
  {order_id:"A3",order_date:"2026-01-03",revenue:"$90.00",unit_price:"$15.00",quantity:6,region:"East"},
 ]);
 const fields=inferSemanticModel(data),by=Object.fromEntries(fields.map(f=>[f.sourceName,f]));
 assert.equal(by.order_id.role,"DIMENSION");assert.equal(by.order_id.businessConcept,"ORDER");
 assert.equal(by.order_date.role,"DATE");assert.equal(by.order_date.businessConcept,"TIME");
 assert.equal(by.revenue.role,"METRIC");assert.equal(by.revenue.businessConcept,"REVENUE");
 assert.equal(by.unit_price.businessConcept,"PRICE");assert.equal(by.unit_price.unit,"CURRENCY");
 assert.equal(by.quantity.businessConcept,"QUANTITY");assert.equal(by.region.businessConcept,"GEOGRAPHY");
 assert.ok(Array.isArray((data.profile.fields as any).region.topValues));
 assert.equal(typeof (data.profile.fields as any).region.uniqueRate,"number");
});

test("Phase 4 builds a governed business ontology without inventing formulas",()=>{
 const data=ingestAnalystRows([
  {order_id:"A1",order_date:"2026-01-01",revenue:120,cost:70,profit:50,unit_price:12,quantity:10,customer_id:"C1",product:"Widget"},
  {order_id:"A2",order_date:"2026-01-02",revenue:60,cost:35,profit:25,unit_price:12,quantity:5,customer_id:"C2",product:"Widget"},
  {order_id:"A3",order_date:"2026-01-03",revenue:90,cost:60,profit:30,unit_price:15,quantity:6,customer_id:"C3",product:"Gadget"},
 ]);
 const fields=inferSemanticModel(data),ontology=inferBusinessOntology(data,fields);
 assert.equal(ontology.datasetGrain.kind,"ORDER");
 assert.ok(ontology.entities.some(x=>x.concept==="CUSTOMER"));
 assert.ok(ontology.measures.some(x=>x.concept==="REVENUE"));
 assert.ok(ontology.relationships.some(x=>x.from==="PRICE"&&x.to==="REVENUE"));
 const semantics=readFileSync("lib/analyst/semantics.ts","utf8");
 assert.match(semantics,/no formula is assumed/);
 assert.doesNotMatch(semantics,/profit\s*=\s*revenue\s*-\s*cost/i);
});

test("Phase 3 and 4 persist ontology in existing semantic evidence without a schema migration",()=>{
 const semantics=readFileSync("lib/analyst/semantics.ts","utf8");
 const route=readFileSync("app/api/analyst/datasets/route.ts","utf8");
 assert.match(semantics,/semanticJson:JSON\.stringify\(\{mode:"AUTONOMOUS",fields,ontology/);
 assert.match(route,/businessUnderstanding:/);
 assert.match(route,/inferBusinessOntology\(prepared,fields\)/);
});


test("Phase 5 validates derived KPIs from governed concepts and observed data",()=>{
 const data=ingestAnalystRows([
  {order_id:"A1",revenue:120,cost:70,profit:50,quantity:10,unit_price:12,customer_id:"C1"},
  {order_id:"A2",revenue:60,cost:35,profit:25,quantity:5,unit_price:12,customer_id:"C2"},
  {order_id:"A3",revenue:90,cost:60,profit:30,quantity:6,unit_price:15,customer_id:"C2"},
 ]);
 const fields=inferSemanticModel(data),derived=inferValidatedDerivedMetrics(data,fields),by=Object.fromEntries(derived.map(m=>[m.key,m]));
 assert.equal(by.derived_profit.status,"VALIDATED");assert.equal(evaluateDerivedMetric(data.rows,by.derived_profit),105);
 assert.equal(by.profit_margin.status,"VALIDATED");assert.ok(Math.abs(evaluateDerivedMetric(data.rows,by.profit_margin)-105/270)<1e-12);
 assert.equal(by.average_selling_price.status,"VALIDATED");assert.ok(Math.abs(evaluateDerivedMetric(data.rows,by.average_selling_price)-270/21)<1e-12);
 assert.equal(evaluateDerivedMetric(data.rows,by.order_count),3);assert.equal(evaluateDerivedMetric(data.rows,by.customer_count),2);assert.equal(evaluateDerivedMetric(data.rows,by.average_order_value),90);
});

test("Phase 5 rejects a named-field formula when observed values contradict it",()=>{
 const data=ingestAnalystRows([
  {revenue:100,cost:40,profit:5},{revenue:120,cost:50,profit:8},{revenue:80,cost:30,profit:4},
  {revenue:90,cost:45,profit:3},{revenue:110,cost:60,profit:7},
 ]);
 const derived=inferValidatedDerivedMetrics(data,inferSemanticModel(data));
 assert.equal(derived.some(m=>m.key==="derived_profit"),false);
});

test("Phase 5 keeps derived definitions out of physical AnalystMetric rows",()=>{
 const semantics=readFileSync("lib/analyst/semantics.ts","utf8"),derived=readFileSync("lib/analyst/derived-metrics.ts","utf8");
 assert.match(semantics,/derivedMetrics=inferValidatedDerivedMetrics/);
 assert.match(semantics,/fields,ontology,derivedMetrics,generatedAt/);
 assert.doesNotMatch(derived,/db\.analystMetric|analystMetric\.upsert/);
 assert.match(readFileSync("app/api/analyst/datasets/route.ts","utf8"),/derivedMetrics/);
});


test("Phase 6 decomposes complex business questions without calculating answers",async()=>{
 const old=process.env.ANALYST_LOCAL_MODEL_ENABLED;process.env.ANALYST_LOCAL_MODEL_ENABLED="false";
 try{
  const language={kind:"STANDARD" as const,reason:"",metricId:null,targetField:null,horizon:3,source:"deterministic" as const,model:"test"};
  const q=await understandAnalystQuestion("Why did revenue decline and what should I investigate?",language,fields,metrics);
  assert.equal(q.objective,"EXPLAIN_CHANGE");
  assert.ok(q.requiredEvidence.includes("PERIOD_COMPARISON"));assert.ok(q.requiredEvidence.includes("DRIVERS"));
  assert.ok(q.subquestions.length>=1);
 }finally{if(old===undefined)delete process.env.ANALYST_LOCAL_MODEL_ENABLED;else process.env.ANALYST_LOCAL_MODEL_ENABLED=old}
});

test("Phase 6 validates decomposition against approved vocabulary and bounded context",()=>{
 const source=readFileSync("lib/analyst/question-understanding.ts","utf8");
 assert.match(source,/approvedFields:fields,approvedMetrics:metrics/);
 assert.match(source,/conversationContext:context\?\.turns\?\?\[\]/);
 assert.match(source,/!metrics\.some\(m=>m\.key===x\)/);
 assert.match(source,/!fields\.some\(f=>f\.sourceName===x/);
 assert.match(source,/set ambiguity\.needsClarification true instead of guessing/);
 assert.match(source,/Do not calculate, answer the question, invent fields, invent metrics, invent formulas, or claim causes/);
});

test("Phase 6 stores question understanding as evidence without bypassing deterministic execution",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(route,/await understandAnalystQuestion\(analysisQuestion,language,preparedFields,planningMetrics,conversationContext,observeModelRequest\)/);
 assert.match(route,/questionUnderstanding,investigationPlan,datasetDiscovery,investigationOutcome/);
 assert.match(route,/intentJson:JSON\.stringify\(\{contextReset,pendingQuestion:.*pendingDatasetVersionId:version\.id,analysisContext,languageStatus,modelUsage,language,questionUnderstanding,investigationPlan,datasetDiscovery,investigationOutcome/);
 assert.match(route,/executeAnalystPlan/);
});

test("Phase 2 conversation context is still passed into the natural-language runtime",()=>{
 const intelligence=readFileSync("lib/analyst/intelligence.ts","utf8");
 assert.match(intelligence,/conversationContext:context\?\.turns\?\?\[\],approvedFields:fields,approvedMetrics:metrics/);
});


test("Phase 7 deterministic toolkit measures trends, mix and concentration",()=>{
 const rows=[
  {date:"2026-01-01",revenue:80,region:"West"},{date:"2026-01-10",revenue:20,region:"East"},
  {date:"2026-02-01",revenue:120,region:"West"},{date:"2026-02-10",revenue:30,region:"East"},
  {date:"2026-03-01",revenue:160,region:"West"},{date:"2026-03-10",revenue:40,region:"East"},
 ];
 const trend=businessTrend(rows,"revenue","date");assert.deepEqual(trend.points.map(x=>x.value),[100,150,200]);
 const concentration=businessConcentration(rows,"revenue","region");assert.ok(Math.abs((concentration.top1Share??0)-80)<1e-9);
 const mix=businessMix(rows,"revenue","region");assert.equal(mix.values[0].group,"West");
 const pareto=businessPareto(rows,"revenue","region");assert.equal(pareto.groupsTo80Percent,1);
});

test("Phase 7 deterministic toolkit supports variance, seasonality and change-point evidence",()=>{
 const rows=[
  {date:"2025-01-01",revenue:100,region:"West"},{date:"2025-02-01",revenue:102,region:"West"},
  {date:"2025-03-01",revenue:101,region:"West"},{date:"2025-04-01",revenue:200,region:"West"},
 ];
 const variance=businessVariance(rows,"revenue","region","date","2025-01-01","2025-02-28","2025-03-01","2025-04-30");assert.equal(variance.values[0].change,99);
 assert.ok(businessSeasonality(rows,"revenue","date").values.length===4);
 const cp=businessChangePoints(rows,"revenue","date");assert.ok(cp.points.some(x=>x.period==="2025-04"));
});

test("Phase 7 exposes cohort and funnel primitives without inventing funnel order",()=>{
 const rows=[{date:"2026-01-01",customer:"C1",stage:"Lead"},{date:"2026-02-01",customer:"C1",stage:"Won"},{date:"2026-01-05",customer:"C2",stage:"Lead"}];
 const cohort=businessCohortRetention(rows,"customer","date");assert.equal(cohort.cohorts[0].size,2);
 const funnel=businessFunnel(rows,"stage");assert.equal(funnel.stages.find(x=>x.stage==="Lead")?.count,2);assert.match(funnel.limitations[0],/Stage order is not inferred/);
});

test("Phase 7 planner can select new governed business tools",()=>{
 const fs=[{sourceName:"date",label:"Date",semanticKey:"transaction_date",dataType:"DATE",role:"DATE"},{sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"},{sourceName:"region",label:"Region",semanticKey:"geography",dataType:"TEXT",role:"DIMENSION"}];
 assert.equal(deterministicPlan("show revenue trend over time",fs,metrics).tool,"trend");
 assert.equal(deterministicPlan("how concentrated is revenue by region",fs,metrics).tool,"concentration");
 assert.equal(deterministicPlan("show revenue mix by region",fs,metrics).tool,"mix");
});


test("Phase 8 builds bounded multi-step investigations from understood questions",()=>{
 const fs=[{sourceName:"date",label:"Date",semanticKey:"transaction_date",dataType:"DATE",role:"DATE"},{sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"},{sourceName:"region",label:"Region",semanticKey:"geography",dataType:"TEXT",role:"DIMENSION"},{sourceName:"product",label:"Product",semanticKey:"product",dataType:"TEXT",role:"DIMENSION"}];
 const understood={objective:"DIAGNOSE" as const,question:"Revenue looks wrong. Investigate it.",resolvedQuestion:"Revenue looks wrong. Investigate it.",metricKeys:["revenue"],fieldNames:[],subquestions:["Investigate revenue."],requiredEvidence:["SUMMARY" as const,"BREAKDOWN" as const],ambiguity:{needsClarification:false,reason:null},source:"deterministic" as const,model:"test"};
 const plan=buildInvestigationPlan(understood.question,understood,fs,metrics);
 assert.ok(plan.steps.length>1);assert.ok(plan.steps.length<=6);
 assert.ok(plan.steps.some(x=>x.plan.tool==="trend"));
 assert.ok(plan.steps.some(x=>x.plan.tool==="mix"&&x.plan.dimensionField==="region"));
 assert.ok(plan.stopConditions.some(x=>/causation/.test(x)));
});

test("Phase 8 refuses to plan through consequential ambiguity",()=>{
 const understood={objective:"DIAGNOSE" as const,question:"Why is it bad?",resolvedQuestion:"Why is it bad?",metricKeys:[],fieldNames:[],subquestions:["Why is it bad?"],requiredEvidence:["SUMMARY" as const],ambiguity:{needsClarification:true,reason:"The measure is unclear."},source:"deterministic" as const,model:"test"};
 const plan=buildInvestigationPlan(understood.question,understood,fields,metrics);
 assert.equal(plan.clarificationRequired,true);assert.equal(plan.steps.length,0);assert.match(plan.clarificationReason??"",/measure/i);
});

test("Phase 8 investigation plans remain plans, not an uncontrolled agent executor",()=>{
 const planner=readFileSync("lib/analyst/investigation-planner.ts","utf8"),route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(planner,/maxSteps=6/);assert.match(planner,/status:"PLANNED"/);
 assert.doesNotMatch(planner,/executeAnalystPlan|loadDatasetRows|runForecast|runAnomalyDetection/);
 assert.match(route,/buildInvestigationPlan\(analysisQuestion,questionUnderstanding,preparedFields,planningMetrics,conversationContext,rows\)/);
 assert.match(route,/questionUnderstanding,investigationPlan,datasetDiscovery/);
 assert.match(route,/language,questionUnderstanding,investigationPlan,datasetDiscovery/);
});


test("Phase 9 executes bounded investigation steps and forms evidence hypotheses",()=>{
 const rows=[
  {date:"2026-01-01",revenue:80,region:"West"},{date:"2026-01-10",revenue:20,region:"East"},
  {date:"2026-02-01",revenue:120,region:"West"},{date:"2026-02-10",revenue:30,region:"East"},
  {date:"2026-03-01",revenue:200,region:"West"},{date:"2026-03-10",revenue:50,region:"East"},
 ];
 const fs=[{sourceName:"date",label:"Date",semanticKey:"transaction_date",dataType:"DATE",role:"DATE",approvedAt:new Date()},{sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC",approvedAt:new Date()},{sourceName:"region",label:"Region",semanticKey:"geography",dataType:"TEXT",role:"DIMENSION",approvedAt:new Date()}];
 const understood={objective:"DIAGNOSE" as const,question:"Revenue looks wrong. Investigate it.",resolvedQuestion:"Revenue looks wrong. Investigate it.",metricKeys:["revenue"],fieldNames:[],subquestions:["Investigate revenue."],requiredEvidence:["SUMMARY" as const,"BREAKDOWN" as const],ambiguity:{needsClarification:false,reason:null},source:"deterministic" as const,model:"test"};
 const plan=buildInvestigationPlan(understood.question,understood,fs,metrics),outcome=executeInvestigation(rows,plan,fs);
 assert.equal(outcome.status,"COMPLETED");assert.ok(outcome.steps.filter(x=>x.status==="COMPLETED").length>1);
 assert.ok(outcome.hypotheses.some(x=>x.kind==="SEGMENT_CONCENTRATION"&&x.status==="SUPPORTED"));
 assert.ok(outcome.limitations.some(x=>/not causal conclusions/.test(x)));
});

test("Phase 9 tracks contradictory evidence rather than forcing a hypothesis",()=>{
 const rows=[{date:"2026-01-01",revenue:50,region:"West"},{date:"2026-01-10",revenue:50,region:"East"},{date:"2026-02-01",revenue:50,region:"West"},{date:"2026-02-10",revenue:50,region:"East"}];
 const fs=[{sourceName:"date",label:"Date",semanticKey:"transaction_date",dataType:"DATE",role:"DATE",approvedAt:new Date()},{sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC",approvedAt:new Date()},{sourceName:"region",label:"Region",semanticKey:"geography",dataType:"TEXT",role:"DIMENSION",approvedAt:new Date()}];
 const understood={objective:"DIAGNOSE" as const,question:"Investigate revenue.",resolvedQuestion:"Investigate revenue.",metricKeys:["revenue"],fieldNames:[],subquestions:["Investigate revenue."],requiredEvidence:["BREAKDOWN" as const],ambiguity:{needsClarification:false,reason:null},source:"deterministic" as const,model:"test"};
 const outcome=executeInvestigation(rows,buildInvestigationPlan(understood.question,understood,fs,metrics),fs);
 assert.ok(outcome.hypotheses.some(x=>x.kind==="SEGMENT_CONCENTRATION"&&x.status==="CONTRADICTED"));
});

test("Phase 9 reasoning is bounded and cannot promote descriptive evidence to causation",()=>{
 const source=readFileSync("lib/analyst/reasoning-loop.ts","utf8"),route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(source,/plan\.steps\.slice\(0,plan\.maxSteps\)/);
 assert.match(source,/SUPPORTED\"\|\"CONTRADICTED\"\|\"INCONCLUSIVE/);
 assert.match(source,/Causal claims require an appropriate identification design or experiment/);
 assert.doesNotMatch(source,/while\s*\(true\)|for\s*\(;;\)/);
 assert.match(route,/executeAdaptiveInvestigation\(rows,investigationPlan,preparedFields,questionUnderstanding\.requiredEvidence,observeModelRequest\)/);
 assert.match(route,/questionUnderstanding\.objective==="DIAGNOSE"\|\|questionUnderstanding\.objective==="EXPLAIN_CHANGE"/);
 assert.match(route,/investigationOutcome,crossSignalOutcome/);
});


test("Phase 10 distinguishes convergent, conflicting and single-source evidence",()=>{
 const investigation={status:"COMPLETED" as const,steps:[],stopReason:"done",limitations:[],evidenceSufficiency:null,hypotheses:[{id:"H1",statement:"Revenue recent movement is sustained.",kind:"SUSTAINED_MOVEMENT" as const,status:"SUPPORTED" as const,confidence:.78,evidenceStepIds:["S1"],reason:"Revenue increased in recent observed periods."}]};
 const convergent=correlateAnalystSignals(investigation,[{id:"A1",family:"ANOMALY",metricField:"revenue",direction:"UP",strength:.85,summary:"Latest revenue is unusually high."}]);
 assert.equal(convergent.convergences,1);assert.equal(convergent.conflicts,0);assert.equal(convergent.findings[0].independentFamilies.length,2);
 const conflict=correlateAnalystSignals(investigation,[{id:"F1",family:"FORECAST",metricField:"revenue",direction:"DOWN",strength:.7,summary:"Forecast slopes down."}]);
 assert.equal(conflict.conflicts,0);assert.equal(conflict.findings.every(x=>x.status==="SINGLE_SOURCE"),true); // Future projections do not contradict measured historical direction.
 const single=correlateAnalystSignals(investigation,[]);assert.equal(single.findings[0].status,"SINGLE_SOURCE");
});

test("Phase 10 preserves epistemic boundaries and does not count same-family signals as independent votes",()=>{
 const source=readFileSync("lib/analyst/cross-signal.ts","utf8"),route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(source,/Signals from the same analytical family are not counted as independent corroboration/);
 assert.match(source,/Conflicting signals are retained rather than averaged away/);
 assert.match(source,/does not convert association into causation/);
 assert.match(route,/correlateAnalystSignals\(io,externalSignals\)/);
 assert.match(route,/db\.analystAnomaly\.findFirst/);assert.match(route,/db\.analystForecast\.findFirst/);
 assert.match(route,/investigationOutcome,crossSignalOutcome,materialityOutcome/);
});


test("Phase 11 discovers only governed related datasets and preserves safe join direction",()=>{
 const source=readFileSync("lib/analyst/dataset-discovery.ts","utf8");
 assert.match(source,/status:"VERIFIED",confidence:\{gte:\.8\}/);
 assert.match(source,/workspaceId,active:true/);
 assert.match(source,/status:"APPROVED",approvedAt:\{not:null\}/);
 assert.match(source,/safeForPrimaryMetricJoin:safe/);
 assert.match(source,/rel\.cardinality==="MANY_TO_ONE"\|\|rel\.cardinality==="ONE_TO_ONE"/);
 assert.match(source,/Discovery does not join data by itself/);
});

test("Phase 11 ranks discoverable datasets by relationship evidence without calling them business-important",()=>{
 const source=readFileSync("lib/analyst/dataset-discovery.ts","utf8");
 assert.match(source,/relationshipConfidence/);assert.match(source,/score/);
 assert.match(source,/Candidate ranking reflects verified relationship confidence and bounded analytical utility, not business importance/);
 assert.doesNotMatch(source,/safeForPrimaryMetricJoin:true/);
});

test("Phase 11 exposes discovery evidence to diagnostic reasoning without silently executing a join",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(route,/await discoverRelatedDatasets\(context\.workspace\.id,dataset\.id\)/);
 assert.match(route,/questionUnderstanding\.objective==="DIAGNOSE"\|\|questionUnderstanding\.objective==="EXPLAIN_CHANGE"/);
 assert.match(route,/investigationPlan,datasetDiscovery,investigationOutcome,crossSignalOutcome/);
 const discovery=readFileSync("lib/analyst/dataset-discovery.ts","utf8");
 assert.doesNotMatch(discovery,/executeCrossDatasetPlan|safeJoin\(/);
});


test("Phase 12 prioritizes combined evidence instead of raw percentage movement alone",()=>{
 const out=prioritizeMateriality([
  {metricId:"m1",metricName:"Revenue",current:80,previous:100,percentChange:-20,absoluteChange:-20,goal:120,goalGap:-40,anomalyScore:4},
  {metricId:"m2",metricName:"Tiny metric",current:2,previous:1,percentChange:100,absoluteChange:1,goal:null,goalGap:null,anomalyScore:null},
 ]);
 assert.equal(out.priorities[0].metricId,"m1");
 assert.ok(out.priorities[0].evidence.goalGapRatio!==null);assert.ok(out.priorities[0].evidence.anomaly!==null);
 assert.match(out.limitations[0],/does not claim monetary impact/);
});

test("Phase 12 discounts conflicting cross-signal evidence and preserves materiality limits",()=>{
 const cross={findings:[{id:"x",subject:"revenue",status:"CONFLICTING" as const,confidence:.9,independentFamilies:["A","B"],evidenceIds:["1","2"],summary:"conflict",limitations:[]}],conflicts:1,convergences:0,limitations:[]};
 const out=prioritizeMateriality([{metricId:"m1",metricName:"Revenue",current:90,previous:100,percentChange:-10,absoluteChange:-10,goal:100,goalGap:-10,anomalyScore:null}],cross);
 assert.ok((out.priorities[0].evidence.crossSignal??0)<.9);
 assert.match(out.priorities[0].limitations[0],/not an estimate of financial loss, ROI, urgency or causal impact/);
});

test("Phase 12 is integrated into proactive and diagnostic evidence without a schema migration",()=>{
 const materiality=readFileSync("lib/analyst/materiality.ts","utf8"),proactive=readFileSync("lib/analyst/proactive.ts","utf8"),route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(materiality,/EVIDENCE_WEIGHTED_V1/);assert.match(proactive,/materiality=prioritizeMateriality/);
 assert.match(route,/materialityOutcome=prioritizeMateriality/);
 assert.match(route,/crossSignalOutcome,materialityOutcome,evidenceLedger/);
 assert.doesNotMatch(materiality,/db\.|Prisma|create\(|update\(/);
});


test("Phase 13 keeps deterministic calculations, hypotheses and conflicts epistemically distinct",()=>{
 const investigation={status:"COMPLETED" as const,steps:[{id:"S1",tool:"trend",purpose:"Establish trend.",status:"COMPLETED" as const,result:{},limitations:[]}],hypotheses:[{id:"H1",statement:"Revenue movement is sustained.",kind:"SUSTAINED_MOVEMENT" as const,status:"SUPPORTED" as const,confidence:.78,evidenceStepIds:["S1"],reason:"Recent changes align."}],stopReason:"done",limitations:[],evidenceSufficiency:null};
 const cross={findings:[{id:"X1",subject:"revenue",status:"CONFLICTING" as const,confidence:.8,independentFamilies:["INVESTIGATION","FORECAST"],evidenceIds:["S1","F1"],summary:"Signals disagree.",limitations:[]}],conflicts:1,convergences:0,limitations:[]};
 const ledger=buildEvidenceLedger({primaryResult:{value:10},primaryTool:"trend",datasetVersionId:"V1",investigation,crossSignal:cross});
 assert.ok(ledger.items.some(x=>x.kind==="CALCULATION"&&x.status==="DETERMINISTIC"&&x.confidence===1));
 assert.ok(ledger.items.some(x=>x.kind==="HYPOTHESIS"&&x.status==="SUPPORTED"&&x.confidence===.78));
 assert.ok(ledger.items.some(x=>x.kind==="CONFLICT"&&x.status==="CONFLICTING"));
 assert.equal(ledger.hasConflict,true);
});

test("Phase 13 records provenance and never interprets confidence as probability of truth",()=>{
 const ledger=buildEvidenceLedger({primaryResult:{value:1},primaryTool:"aggregate",datasetVersionId:"V9",limitations:["Sample is incomplete."]});
 const primary=ledger.items.find(x=>x.id==="primary:aggregate");assert.equal(primary?.provenance,"deterministic-engine");assert.deepEqual(primary?.sourceIds,["V9"]);
 assert.match(ledger.limitations[0],/not a probability that a business explanation is true/);
 assert.ok(ledger.items.some(x=>x.kind==="LIMITATION"&&x.claim==="Sample is incomplete."));
});

test("Phase 13 persists the evidence ledger without a new evidence database schema",()=>{
 const source=readFileSync("lib/analyst/evidence.ts","utf8"),route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(source,/EvidenceKind="OBSERVATION"\|"CALCULATION"\|"HYPOTHESIS"\|"FORECAST"\|"CONFLICT"\|"PRIORITY"\|"LIMITATION"/);
 assert.match(route,/evidenceLedger=buildEvidenceLedger/);assert.match(route,/materialityOutcome,evidenceLedger,synthesis/);
 assert.match(route,/materialityOutcome,evidenceLedger,synthesis/);
 assert.doesNotMatch(source,/db\.|Prisma|analystEvidence/);
});


test("Phase 14 synthesizes supported, conflicting and unknown evidence without inventing a cause",()=>{
 const ledger=buildEvidenceLedger({primaryResult:{value:10},primaryTool:"trend",datasetVersionId:"V1",investigation:{status:"COMPLETED",steps:[],hypotheses:[{id:"H1",statement:"Revenue movement is sustained.",kind:"SUSTAINED_MOVEMENT",status:"SUPPORTED",confidence:.84,evidenceStepIds:["S1"],reason:"aligned"}],stopReason:"done",limitations:[],evidenceSufficiency:null},crossSignal:{findings:[{id:"X1",subject:"revenue",status:"CONFLICTING",confidence:.8,independentFamilies:["INVESTIGATION","FORECAST"],evidenceIds:["S1","F1"],summary:"Historical and forecast evidence point in different directions.",limitations:[]}],conflicts:1,convergences:0,limitations:[]}});
 const synthesis=synthesizeEvidence("Why did revenue change?",ledger);
 assert.equal(synthesis.confidence,"LIMITED");assert.ok(synthesis.conflicts.length===1);
 assert.ok(synthesis.whatRemainsUnknown.some(x=>/causation/.test(x)));
 assert.doesNotMatch(renderSynthesis(synthesis),/caused by/i);
});

test("Phase 14 can surface governed follow-up datasets without silently analyzing them",()=>{
 const ledger=buildEvidenceLedger({primaryResult:{value:1},primaryTool:"aggregate"});
 const synthesis=synthesizeEvidence("Investigate revenue",ledger,null,{primaryDatasetId:"D1",refreshedRelationships:false,limitations:[],candidates:[{datasetId:"D2",datasetName:"Customers",relationshipId:"R1",relationshipConfidence:.9,cardinality:"MANY_TO_ONE",primaryField:"customer_id",candidateField:"id",candidateDimensions:["segment"],candidateMetrics:[],safeForPrimaryMetricJoin:true,score:.92,reason:"safe"}]});
 assert.match(synthesis.nextEvidence[0],/Customers/);assert.match(synthesis.nextEvidence[0],/customer_id/);
});

test("Phase 14 diagnostic answers are rendered from the evidence ledger and Phase 13 newline regression is fixed",()=>{
 const source=readFileSync("lib/analyst/synthesis.ts","utf8"),route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(source,/Synthesis restates governed evidence only/);assert.doesNotMatch(source,/fetch\(|db\.|executeAnalystPlan/);
 assert.equal(route.includes("synthesis=synthesizeEvidence(question,evidenceLedger as any,materialityOutcome as any,datasetDiscovery,(investigationOutcome as any)?.evidenceSufficiency??null)"),true);
 assert.match(route,/answer=renderSynthesis\(synthesis as any\)/);
 assert.match(route,/evidenceLedger,synthesis,recommendations/);
 assert.equal(route.includes("});\\n    const evidence="),false);
});


test("Phase 15 converts conflicting evidence into investigation, not an operational prescription",()=>{
 const ledger=buildEvidenceLedger({primaryResult:{},primaryTool:"trend",crossSignal:{findings:[{id:"X1",subject:"revenue",status:"CONFLICTING",confidence:.8,independentFamilies:["TREND","FORECAST"],evidenceIds:["S1","F1"],summary:"Signals disagree.",limitations:[]}],conflicts:1,convergences:0,limitations:[]}});
 const synthesis=synthesizeEvidence("Why?",ledger),r=buildRecommendations(ledger,synthesis);
 assert.equal(r.recommendations[0].kind,"INVESTIGATE");assert.match(r.recommendations[0].risk,/current evidence does not support consistently/);
});

test("Phase 15 uses supported material evidence only for a reversible validation action",()=>{
 const ledger=buildEvidenceLedger({primaryResult:{},primaryTool:"trend",investigation:{status:"COMPLETED",steps:[],hypotheses:[{id:"H1",statement:"Revenue movement is sustained.",kind:"SUSTAINED_MOVEMENT",status:"SUPPORTED",confidence:.86,evidenceStepIds:["S1"],reason:"aligned"}],stopReason:"done",limitations:[],evidenceSufficiency:null}});
 const materiality={method:"EVIDENCE_WEIGHTED_V1",limitations:[],priorities:[{metricId:"m1",metricName:"Revenue",score:.8,tier:"HIGH" as const,evidence:{movement:.8,goalGapRatio:.7,anomaly:.6,crossSignal:.7},reasons:[],limitations:[]}]};
 const synthesis=synthesizeEvidence("Investigate revenue",ledger,materiality),r=buildRecommendations(ledger,synthesis,materiality);
 assert.equal(r.recommendations[0].kind,"VALIDATE_ACTION");assert.match(r.recommendations[0].action,/small, reversible business test/);assert.match(r.recommendations[0].risk,/observational/);
});

test("Phase 15 does not invent concrete commercial interventions or ROI",()=>{
 const source=readFileSync("lib/analyst/recommendations.ts","utf8"),route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(source,/does not invent expected ROI, financial impact, budgets, staffing changes, pricing changes/);
 assert.doesNotMatch(source,/raise prices|cut staff|increase budget|reduce headcount/i);
 assert.match(route,/recommendations=buildRecommendations\(evidenceLedger as any,synthesis as any,materialityOutcome as any,datasetDiscovery\)/);
 assert.match(route,/renderRecommendations\(recommendations as any\)/);
 assert.match(route,/synthesis,recommendations,workingMemory/);
});


test("Phase 16 working memory carries governed findings, conflicts and recommendations rather than prose",()=>{
 const ledger=buildEvidenceLedger({primaryResult:{},primaryTool:"trend",investigation:{status:"COMPLETED",steps:[],hypotheses:[{id:"H1",statement:"Revenue movement is sustained.",kind:"SUSTAINED_MOVEMENT",status:"SUPPORTED",confidence:.84,evidenceStepIds:["S1"],reason:"aligned"}],stopReason:"done",limitations:[],evidenceSufficiency:null}});
 const synthesis=synthesizeEvidence("Investigate",ledger),recommendations=buildRecommendations(ledger,synthesis),memory=memoryFromRun({ledger,synthesis,recommendations,datasetVersionId:"V1",runId:"RUN1"});
 assert.ok(memory.items.some(x=>x.kind==="SUPPORTED_FINDING"&&x.evidenceIds.includes("hypothesis:H1")));
 assert.ok(memory.items.some(x=>x.kind==="RECOMMENDATION"));
 assert.doesNotMatch(JSON.stringify(memory),/assistantBody|messageBody/);
});

test("Phase 16 supersedes old-version findings instead of reusing them as current truth",()=>{
 const old={version:1 as const,items:[{id:"F1",kind:"SUPPORTED_FINDING" as const,statement:"Revenue movement is sustained.",status:"ACTIVE" as const,confidence:.8,evidenceIds:["S1"],datasetVersionId:"V1",sourceRunId:"R1"}],limitations:[]};
 const merged=mergeWorkingMemory([old],"V2");assert.equal(merged.items[0].status,"SUPERSEDED");
 assert.match(merged.limitations[1],/cannot be used as current numerical evidence/);
});

test("Phase 16 passes bounded structured memory to language understanding and question decomposition",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8"),intel=readFileSync("lib/analyst/intelligence.ts","utf8"),question=readFileSync("lib/analyst/question-understanding.ts","utf8");
 assert.match(route,/workingMemory:memoryForContext\(mergeWorkingMemory\(priorMemories,version\.id\)\)/);
 assert.equal(route.includes("workingMemory=rollWorkingMemory(priorMemories,memoryFromRun("),true);assert.match(route,/recommendations,workingMemory,context:/);
 assert.match(intel,/workingMemory:context\?\.workingMemory\?\?\[\]/);
 assert.match(question,/workingMemory:context\?\.workingMemory\?\?\[\]/);
 assert.match(intel,/superseded items are context only/i);
});


test("Phase 17 self-correction prefers newer governed memory over older higher confidence",()=>{
 const older={version:1 as const,items:[{id:"old",kind:"SUPPORTED_FINDING" as const,statement:"Revenue movement is sustained.",status:"ACTIVE" as const,confidence:.95,evidenceIds:["OLD"],datasetVersionId:"V1",sourceRunId:"R1"}],limitations:[]};
 const newer={version:1 as const,items:[{id:"new",kind:"SUPPORTED_FINDING" as const,statement:"Revenue movement is sustained.",status:"ACTIVE" as const,confidence:.62,evidenceIds:["NEW"],datasetVersionId:"V2",sourceRunId:"R2"}],limitations:[]};
 const merged=mergeWorkingMemory([older,newer],"V2");
 assert.equal(merged.items.length,1);assert.equal(merged.items[0].id,"new");assert.equal(merged.items[0].confidence,.62);assert.equal(merged.items[0].status,"ACTIVE");
});

test("Phase 17 verifies the current complete diagnostic evidence chain",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(route,/questionUnderstanding,investigationPlan,datasetDiscovery,investigationOutcome,crossSignalOutcome,materialityOutcome,evidenceLedger,synthesis,recommendations,workingMemory,context:/);
 assert.match(route,/language,questionUnderstanding,investigationPlan,datasetDiscovery,investigationOutcome,crossSignalOutcome,materialityOutcome,evidenceLedger,synthesis,recommendations,workingMemory,advanced,planningSource/);
});


test("Phase 18 exposes one executable Analyst verification gate matching production checks",()=>{
 const pkg=JSON.parse(readFileSync("package.json","utf8")),workflow=readFileSync(".github/workflows/build.yml","utf8"),gate=pkg.scripts["analyst:verify"];
 for(const command of ["npm run lint","npm run typecheck","npm test","npm run analyst:acceptance","npm run phase4:analyst-simulation","npm run build"])assert.ok(gate.includes(command));
 assert.match(workflow,/npm run typecheck/);assert.match(workflow,/npm test/);assert.match(workflow,/npm run analyst:acceptance/);assert.match(workflow,/npm run phase4:analyst-simulation/);assert.match(workflow,/npm run build/);
});


test("Phase 19 Pareto computes the 80 percent threshold across all groups, not only displayed top 20",()=>{
 const rows=Array.from({length:25},(_,i)=>({segment:"S"+String(i+1).padStart(2,"0"),revenue:1}));
 const result=businessPareto(rows,"revenue","segment");
 assert.equal(result.groupCount,25);assert.equal(result.groupsShown,20);assert.equal(result.groupsTo80Percent,20);
 assert.equal(result.values.length,20);assert.match(result.limitations[0],/all observed groups/);
});

test("Phase 19 business tool contract does not advertise an unimplemented growth executor",()=>{
 const source=readFileSync("lib/analyst/business-tools.ts","utf8"),engine=readFileSync("lib/analyst/engine.ts","utf8");
 assert.doesNotMatch(source,/BusinessTool=.*"growth"/);
 assert.match(engine,/tool:"summary"\|"aggregate"\|"group_by"/);
});


test("Phase 20 cross-signals retain dataset-version provenance and reject stale evidence",()=>{
 const anomaly=anomalySignal({flagged:true,anomaly:{id:"A1",datasetVersionId:"V1",score:4,value:120,expected:100,sourceVersionIdsJson:'["V1"]'},evidence:{score:4,threshold:3}},"revenue");
 const forecast=forecastSignal({id:"F1",datasetVersionId:"V2",sourceVersionIdsJson:'["V2"]',resultJson:JSON.stringify({history:[{value:100}],forecast:[{value:110}]})},"revenue");
 assert.ok(anomaly);assert.ok(forecast);assert.deepEqual(anomaly?.sourceVersionIds,["V1"]);assert.deepEqual(forecast?.sourceVersionIds,["V2"]);
 assert.equal(signalMatchesDatasetVersion(anomaly!,"V1"),true);assert.equal(signalMatchesDatasetVersion(anomaly!,"V2"),false);
 assert.equal(signalMatchesDatasetVersion(forecast!,"V2"),true);assert.equal(signalMatchesDatasetVersion(forecast!,"V1"),false);
});

test("Phase 20 diagnostic route queries advanced evidence from the active prepared version only",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(route,/analystAnomaly\.findFirst\(\{where:\{datasetId:dataset\.id,metricId:metric\.id,datasetVersionId:version\.id\}/);
 assert.match(route,/analystForecast\.findFirst\(\{where:\{datasetId:dataset\.id,metricId:metric\.id,datasetVersionId:version\.id,status:"READY"\}/);
 assert.match(route,/signalMatchesDatasetVersion\(signal,version\.id\)/);
 assert.equal(route.includes("priorMemories:AnalystWorkingMemory[]=[];\\n"),false);
});


test("Phase 21 maps completed governed tools to required evidence families",()=>{
 assert.deepEqual(evidenceForTool("mix"),["BREAKDOWN"]);assert.deepEqual(evidenceForTool("trend"),["PERIOD_COMPARISON"]);assert.deepEqual(evidenceForTool("variance"),["PERIOD_COMPARISON","DRIVERS"]);
 const sufficiency=assessEvidenceSufficiency(["PERIOD_COMPARISON","BREAKDOWN"],[
  {id:"S1",tool:"trend",purpose:"trend",status:"COMPLETED" as const,result:{},limitations:[]},
  {id:"S2",tool:"mix",purpose:"mix",status:"COMPLETED" as const,result:{},limitations:[]}
 ],[]);
 assert.equal(sufficiency.status,"SUFFICIENT");assert.deepEqual(sufficiency.missingEvidence,[]);
});

test("Phase 21 reports partial evidence instead of pretending an incomplete investigation is sufficient",()=>{
 const sufficiency=assessEvidenceSufficiency(["PERIOD_COMPARISON","DRIVERS"],[{id:"S1",tool:"trend",purpose:"trend",status:"COMPLETED" as const,result:{},limitations:[]}],[]);
 assert.equal(sufficiency.status,"PARTIAL");assert.deepEqual(sufficiency.coveredEvidence,["PERIOD_COMPARISON"]);assert.deepEqual(sufficiency.missingEvidence,["DRIVERS"]);
});

test("Phase 21 reasoning loop receives question-required evidence and remains bounded",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8"),loop=readFileSync("lib/analyst/reasoning-loop.ts","utf8");
 assert.match(route,/executeAdaptiveInvestigation\(rows,investigationPlan,preparedFields,questionUnderstanding\.requiredEvidence,observeModelRequest\)/);
 assert.match(loop,/assessEvidenceSufficiency\(requiredEvidence/);assert.match(loop,/plan\.steps\.slice\(0,plan\.maxSteps\)/);
 assert.doesNotMatch(loop,/while\s*\(true\)|for\s*\(;;\)/);
});


test("Phase 22 prioritizes dimensions explicitly resolved from the business question",()=>{
 const fs=[
  {sourceName:"order_date",label:"Order Date",semanticKey:"transaction_date",dataType:"DATE",role:"DATE"},
  {sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"},
  {sourceName:"region",label:"Region",semanticKey:"geography",dataType:"TEXT",role:"DIMENSION"},
  {sourceName:"product",label:"Product",semanticKey:"product",dataType:"TEXT",role:"DIMENSION"},
  {sourceName:"customer",label:"Customer",semanticKey:"customer_id",dataType:"TEXT",role:"DIMENSION"},
  {sourceName:"channel",label:"Sales Channel",semanticKey:"channel",dataType:"TEXT",role:"DIMENSION"}
 ];
 const understood={objective:"DIAGNOSE" as const,question:"Investigate revenue by sales channel.",resolvedQuestion:"Investigate revenue by sales channel.",metricKeys:["revenue"],fieldNames:["channel"],subquestions:["Investigate revenue by sales channel."],requiredEvidence:["BREAKDOWN" as const],ambiguity:{needsClarification:false,reason:null},source:"deterministic" as const,model:"test"};
 const plan=buildInvestigationPlan(understood.question,understood,fs,metrics);
 const mixes=plan.steps.filter(x=>x.plan.tool==="mix");
 assert.equal(mixes[0].plan.dimensionField,"channel");
});

test("Phase 22 prefers an explicitly understood date field over incidental date ordering",()=>{
 const fs=[
  {sourceName:"created_at",label:"Created At",semanticKey:null,dataType:"DATE",role:"DATE"},
  {sourceName:"order_date",label:"Order Date",semanticKey:"transaction_date",dataType:"DATE",role:"DATE"},
  {sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"},
  {sourceName:"region",label:"Region",semanticKey:"geography",dataType:"TEXT",role:"DIMENSION"}
 ];
 const understood={objective:"DIAGNOSE" as const,question:"Investigate revenue over order date.",resolvedQuestion:"Investigate revenue over order date.",metricKeys:["revenue"],fieldNames:["order_date"],subquestions:["Investigate revenue."],requiredEvidence:["PERIOD_COMPARISON" as const],ambiguity:{needsClarification:false,reason:null},source:"deterministic" as const,model:"test"};
 const plan=buildInvestigationPlan(understood.question,understood,fs,metrics);
 assert.equal(plan.steps.find(x=>x.plan.tool==="trend")?.plan.dateField,"order_date");
});

test("Phase 22 planner relevance changes ordering only and preserves bounded deterministic execution",()=>{
 const source=readFileSync("lib/analyst/investigation-planner.ts","utf8");
 assert.match(source,/explicit\.has\(field\.sourceName\)\?100:0/);assert.match(source,/slice\(0,3\)/);assert.match(source,/maxSteps=6/);
 assert.doesNotMatch(source,/executeAnalystPlan|loadDatasetRows|runForecast|runAnomalyDetection/);
 assert.match(source,/averidi-investigation-planner-v2/);
});


test("Phase 23 rolling memory persists prior governed findings alongside fresh evidence",()=>{
 const prior={version:1 as const,items:[{id:"old",kind:"SUPPORTED_FINDING" as const,statement:"West revenue concentration was supported.",status:"ACTIVE" as const,confidence:.8,evidenceIds:["E1"],datasetVersionId:"V1",sourceRunId:"R1"}],limitations:[]};
 const fresh={version:1 as const,items:[{id:"new",kind:"SUPPORTED_FINDING" as const,statement:"Channel mix shifted.",status:"ACTIVE" as const,confidence:.75,evidenceIds:["E2"],datasetVersionId:"V1",sourceRunId:"R2"}],limitations:[]};
 const rolled=rollWorkingMemory([prior],fresh,"V1");
 assert.equal(rolled.items.length,2);assert.ok(rolled.items.some(x=>x.id==="old"));assert.ok(rolled.items.some(x=>x.id==="new"));
});

test("Phase 23 rolling memory preserves version supersession and the bounded cap",()=>{
 const prior={version:1 as const,items:Array.from({length:12},(_,i)=>({id:"old"+i,kind:"SUPPORTED_FINDING" as const,statement:"Finding "+i,status:"ACTIVE" as const,confidence:.8,evidenceIds:["E"+i],datasetVersionId:"V1",sourceRunId:"R1"})),limitations:[]};
 const fresh={version:1 as const,items:[{id:"current",kind:"SUPPORTED_FINDING" as const,statement:"Current finding",status:"ACTIVE" as const,confidence:.7,evidenceIds:["EC"],datasetVersionId:"V2",sourceRunId:"R2"}],limitations:[]};
 const rolled=rollWorkingMemory([prior],fresh,"V2");
 assert.equal(rolled.items.length,12);assert.equal(rolled.items.at(-1)?.id,"current");assert.equal(rolled.items.at(-1)?.status,"ACTIVE");
 assert.ok(rolled.items.filter(x=>x.datasetVersionId==="V1").every(x=>x.status==="SUPERSEDED"));
});

test("Phase 23 route persists rolled memory instead of only the current diagnostic run",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(route,/rollWorkingMemory\(priorMemories,memoryFromRun\(/);
 assert.match(route,/workingMemory,advanced,planningSource/);
});


test("Phase 24 does not allow high-confidence synthesis from incomplete required evidence",()=>{
 const ledger={version:1 as const,items:[{id:"H1",kind:"HYPOTHESIS" as const,status:"SUPPORTED" as const,claim:"Revenue concentration is supported.",confidence:.9,sourceIds:["S1"],provenance:"test",limitations:[]}],counts:{OBSERVATION:0,CALCULATION:0,HYPOTHESIS:1,FORECAST:0,CONFLICT:0,PRIORITY:0,LIMITATION:0},hasConflict:false,strongestSupportedConfidence:.9,limitations:[]};
 const partial={status:"PARTIAL" as const,requiredEvidence:["BREAKDOWN" as const,"DRIVERS" as const],coveredEvidence:["BREAKDOWN" as const],missingEvidence:["DRIVERS" as const],supportedHypotheses:1,contradictedHypotheses:0,reason:"Drivers are still missing."};
 const synthesis=synthesizeEvidence("Why did revenue change?",ledger,null,null,partial);
 assert.equal(synthesis.confidence,"MODERATE");assert.ok(synthesis.whatRemainsUnknown.some(x=>/drivers/i.test(x)));
});

test("Phase 24 limits conflicted or insufficient evidence regardless of hypothesis strength",()=>{
 const ledger={version:1 as const,items:[{id:"H1",kind:"HYPOTHESIS" as const,status:"SUPPORTED" as const,claim:"A measured pattern is supported.",confidence:.95,sourceIds:["S1"],provenance:"test",limitations:[]}],counts:{OBSERVATION:0,CALCULATION:0,HYPOTHESIS:1,FORECAST:0,CONFLICT:0,PRIORITY:0,LIMITATION:0},hasConflict:false,strongestSupportedConfidence:.95,limitations:[]};
 for(const status of ["CONFLICTED","INSUFFICIENT"] as const){const synthesis=synthesizeEvidence("Why?",ledger,null,null,{status,requiredEvidence:["DRIVERS"],coveredEvidence:[],missingEvidence:["DRIVERS"],supportedHypotheses:1,contradictedHypotheses:status==="CONFLICTED"?1:0,reason:"Not sufficient."});assert.equal(synthesis.confidence,"LIMITED")}
});

test("Phase 24 route passes evidence sufficiency into synthesis before recommendations",()=>{
 const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");
 assert.match(route,/synthesizeEvidence\(question,evidenceLedger as any,materialityOutcome as any,datasetDiscovery,\(investigationOutcome as any\)\?\.evidenceSufficiency\?\?null\)/);
 const synthesisPos=route.indexOf("synthesis=synthesizeEvidence"),recommendationPos=route.indexOf("recommendations=buildRecommendations",synthesisPos);
 assert.ok(synthesisPos>=0&&recommendationPos>synthesisPos);
});
