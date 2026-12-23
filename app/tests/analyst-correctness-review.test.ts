import test from "node:test";
import assert from "node:assert/strict";
import {ingestAnalystRows} from "../lib/analyst/ingest";
import {inferSemanticModel} from "../lib/analyst/semantics";
import {inferValidatedDerivedMetrics} from "../lib/analyst/derived-metrics";
import {analystQueryContext} from "../lib/analyst/query-context";
import {deterministicPlan,validatePlan,deterministicInterpretation} from "../lib/analyst/intelligence";
import {executeAnalystPlan,type AnalystPlan} from "../lib/analyst/engine";
import {assessMonthlyHistory} from "../lib/analyst/period-quality";
import {buildInvestigationPlan} from "../lib/analyst/investigation-planner";
import {executeInvestigation} from "../lib/analyst/reasoning-loop";
import {assessEvidenceSufficiency} from "../lib/analyst/evidence-sufficiency";
import {buildEvidenceLedger} from "../lib/analyst/evidence";
import {synthesizeEvidence,renderSynthesis} from "../lib/analyst/synthesis";
import {correlateAnalystSignals} from "../lib/analyst/cross-signal";

const rows=[
 {date:"2025-01-01",revenue:100,cost:50,profit:50,price:10,quantity:10,region:"West",order_id:"O1"},
 {date:"2025-01-02",revenue:200,cost:100,profit:100,price:20,quantity:10,region:"East",order_id:"O2"},
 {date:"2025-02-01",revenue:150,cost:75,profit:75,price:30,quantity:5,region:"West",order_id:"O3"},
 {date:"2025-02-02",revenue:250,cost:125,profit:125,price:50,quantity:5,region:"East",order_id:"O4"},
];
const prepared=ingestAnalystRows(rows),physical=inferSemanticModel(prepared).map(field=>({...field,approvedAt:new Date()}));
const metrics=physical.filter(field=>field.role==="METRIC").map(field=>({key:field.sourceName,name:field.label,fieldName:field.sourceName,aggregation:field.semanticKey==="price"?"average":"sum",format:"NUMBER"}));
const derived=inferValidatedDerivedMetrics(prepared,physical),context=analystQueryContext(physical,metrics,prepared.rows,JSON.stringify({derivedMetrics:derived}));
function answer(question:string){const plan=deterministicPlan(question,context.fields,context.metrics);assert.equal(plan.canAnswer,true,plan.reason);return executeAnalystPlan(prepared.rows,plan,context.fields).result as any}
function plan(patch:Partial<AnalystPlan>):AnalystPlan{return{canAnswer:true,reason:"test",tool:"aggregate",metricField:"revenue",dimensionField:null,dateField:null,aggregation:"sum",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10,...patch}}

test("regional totals apply the requested segment and disclose matched scope",()=>{
 const p=deterministicPlan("What is total revenue in West?",context.fields,context.metrics),executed=executeAnalystPlan(prepared.rows,p,context.fields);
 assert.equal((executed.result as any).value,250);assert.equal((executed.result as any).rowsConsidered,2);assert.match(executed.limitations.join(" "),/Matched 2 of 4/);
 assert.equal(answer("What is total revenue in East?").value,450);
});
test("unknown segment filters are refused instead of becoming overall totals",()=>{
 assert.equal(deterministicPlan("What is total revenue in North?",context.fields,context.metrics).canAnswer,false);
 assert.equal(deterministicPlan("What is total revenue in West?",physical,metrics).canAnswer,false);
});
test("invalid model filters cannot bypass approved-field checks",()=>{
 assert.equal(validatePlan(plan({filters:[{field:"invented",operator:"eq",value:"West"}]}),context.fields),null);
 assert.throws(()=>executeAnalystPlan(prepared.rows,plan({filters:[{field:"invented",operator:"eq",value:"West"}]}),context.fields),/not approved/);
 assert.throws(()=>executeAnalystPlan(prepared.rows,plan({filters:[{field:"region",operator:"eq",value:"North"}]}),context.fields),/No prepared records/);
});
test("explicit date filters include the full final day",()=>{
 assert.equal(answer("Total revenue from 2025-01-01 to 2025-01-31").value,300);
 const p=plan({filters:[{field:"date",operator:"lte",value:"2025-01-31"}]});
 assert.equal((executeAnalystPlan([{...prepared.rows[0],date:"2025-01-31T23:59:59Z"}],p,context.fields).result as any).value,100);
});
test("average-price trends use monthly averages and default to the approved definition",()=>{
 assert.deepEqual(answer("Show average price trend over time").points.map((point:any)=>point.value),[15,40]);
 assert.deepEqual(answer("Show price trend over time").points.map((point:any)=>point.value),[15,40]);
});
test("bottom rankings preserve requested ordering and count",()=>{
 const result=answer("Show bottom 1 region by revenue");assert.deepEqual(result.values.map((value:any)=>[value.group,value.value]),[["West",250]]);
 assert.match(deterministicInterpretation(result,[]),/lowest/);
});
test("validated profit margin is executed as a ratio of sums",()=>{
 const result=answer("What is profit margin?");assert.equal(result.value,.5);assert.equal(result.format,"PERCENT");
 assert.match(deterministicInterpretation(result,[]),/50%/);
});
test("derived average order value and distinct counts work in ordinary questions",()=>{
 assert.equal(answer("What is average order value?").value,175);
 assert.equal(answer("What is order count?").value,4);
});
test("derived KPIs work after segment filters and grouping",()=>{
 assert.equal(answer("What is average order value in West?").value,125);
 const result=answer("Average order value by region");assert.deepEqual(result.values.map((item:any)=>[item.group,item.value]),[["East",225],["West",125]]);
});
test("non-additive KPIs cannot enter contribution or share calculations",()=>{
 const field=context.fields.find(field=>field.sourceName==="derived:profit_margin")!;
 assert.throws(()=>executeAnalystPlan(prepared.rows,plan({tool:"mix",metricField:field.sourceName,dimensionField:"region"}),context.fields),/additive measure/);
 assert.throws(()=>executeAnalystPlan(prepared.rows,plan({tool:"distribution",metricField:field.sourceName}),context.fields),/row-level/);
});
test("missing numeric values never become zero observations in an average",()=>{
 const result=executeAnalystPlan([{price:null},{price:""},{price:10},{price:20}],plan({metricField:"price",aggregation:"average"}),context.fields).result as any;assert.equal(result.value,15);
});
test("seasonality averages monthly outcomes across years rather than transaction sizes",()=>{
 const data=[{date:"2023-01-01",revenue:100},{date:"2023-01-02",revenue:100},{date:"2024-01-01",revenue:400}];
 const result=executeAnalystPlan(data,plan({tool:"seasonality",dateField:"date"}),context.fields).result as any;
 assert.equal(result.values[0].average,300);assert.equal(result.values[0].observations,2);
});
function month(key:string){const [year,m]=key.split("-").map(Number);return{periodLabel:key,periodStart:new Date(Date.UTC(year,m-1,1)),periodEnd:new Date(Date.UTC(year,m,1)-1)}}
test("monthly history identifies gaps and excludes open or future periods",()=>{
 const quality=assessMonthlyHistory([month("2025-01"),month("2025-03"),month("2025-04")],new Date("2025-03-15"));
 assert.deepEqual(quality.missingMonths,["2025-02"]);assert.deepEqual(quality.incompletePeriods,["2025-03","2025-04"]);assert.equal(quality.completePoints.length,1);
});
test("undated upload versions are not certified as monthly history",()=>{
 const quality=assessMonthlyHistory([{...month("2025-01"),periodLabel:"Snapshot v1"}]);assert.equal(quality.monthly,false);
});
test("compatible supported and rejected hypotheses do not become a conflict",()=>{
 const common={confidence:.8,evidenceStepIds:["S1"],reason:"test"};
 const hypotheses:any[]=[{...common,id:"H1",kind:"SEGMENT_CONCENTRATION",statement:"Concentrated",status:"SUPPORTED"},{...common,id:"H2",kind:"UNUSUAL_SHIFT",statement:"Unusual",status:"CONTRADICTED"}];
 assert.equal(assessEvidenceSufficiency([],[],hypotheses).status,"SUFFICIENT");
 assert.equal(assessEvidenceSufficiency([],[],[...hypotheses,{...hypotheses[0],id:"H3",status:"CONTRADICTED"}]).status,"CONFLICTED");
});
test("diagnostic compares observed months, measures drivers, and follows actual contributors within the cap",()=>{
 const question="Why did revenue change?",understood:any={objective:"EXPLAIN_CHANGE",question,resolvedQuestion:question,metricKeys:["revenue"],fieldNames:["region"],subquestions:[question],requiredEvidence:["PERIOD_COMPARISON","DRIVERS"],ambiguity:{needsClarification:false,reason:null}};
 const p=buildInvestigationPlan(question,understood,context.fields,context.metrics,undefined,prepared.rows),outcome=executeInvestigation(prepared.rows,p,context.fields,understood.requiredEvidence);
 assert.equal(p.clarificationRequired,false);assert.equal(outcome.evidenceSufficiency?.missingEvidence.length,0);assert.ok(outcome.steps.some(step=>step.tool==="drivers"));assert.ok(outcome.steps.some(step=>step.id.startsWith("AD-")));assert.ok(outcome.steps.length<=6);
 const ledger=buildEvidenceLedger({investigation:outcome});const synthesis=renderSynthesis(synthesizeEvidence(question,ledger,null,null,outcome.evidenceSufficiency));assert.match(synthesis,/300/);assert.match(synthesis,/400/);assert.match(synthesis,/West/);assert.match(synthesis,/causation/);
});
test("unsupported requests and queued model jobs are not labeled verified calculations",()=>{
 assert.equal(buildEvidenceLedger({primaryResult:{unsupported:true},primaryTool:"unsupported"}).counts.CALCULATION,0);
 assert.equal(buildEvidenceLedger({primaryResult:{queued:true},primaryTool:"model"}).counts.CALCULATION,0);
});
test("a future projection does not contradict an observed historical increase",()=>{
 const investigation:any={hypotheses:[{id:"H",statement:"Revenue increased",kind:"SUSTAINED_MOVEMENT",status:"SUPPORTED",confidence:.8,evidenceStepIds:[],reason:"increased"}]};
 const signals=correlateAnalystSignals(investigation,[{id:"F",family:"FORECAST",metricField:"revenue",direction:"DOWN",strength:.8,summary:"Future decline"}]);assert.equal(signals.conflicts,0);assert.equal(signals.convergences,0);
});

test("combined segment conditions and multiple measures cannot silently shrink the requested scope",()=>{
 assert.equal(deterministicPlan("Total revenue in West or East",context.fields,context.metrics).canAnswer,false);
 assert.equal(deterministicPlan("Total revenue and cost",context.fields,context.metrics).canAnswer,false);
});

test("ambiguous business concepts do not create derived formulas from an arbitrary column",()=>{
 const data=ingestAnalystRows([{revenue:100,shipping_cost:5,product_cost:40},{revenue:200,shipping_cost:10,product_cost:80}]);
 assert.equal(inferValidatedDerivedMetrics(data,inferSemanticModel(data)).some(metric=>metric.key==="derived_profit"),false);
});

test("workbooks with several data sheets require a named sheet instead of silently reading the first",async()=>{
 const {default:ExcelJS}=await import("exceljs-hardened"),{mkdir,rm}=await import("node:fs/promises"),{randomUUID}=await import("node:crypto"),{resolveUploadPath}=await import("../lib/storage"),{ingestAnalystFile}=await import("../lib/analyst/ingest");
 const relative="uploads/review-test-"+randomUUID()+"/workbook.xlsx",absolute=resolveUploadPath(relative),directory=absolute.slice(0,absolute.lastIndexOf("/")),workbook=new ExcelJS.Workbook();
 workbook.addWorksheet("Sales").addRows([["revenue"],[100]]);workbook.addWorksheet("Costs").addRows([["cost"],[60]]);
 await mkdir(directory,{recursive:true});try{await workbook.xlsx.writeFile(absolute);await assert.rejects(ingestAnalystFile(relative,"workbook.xlsx"),/multiple data worksheets/);const selected=await ingestAnalystFile(relative,"workbook.xlsx","Costs");assert.deepEqual(selected.rows,[{cost:60}]);}finally{await rm(directory,{recursive:true,force:true})}
});
