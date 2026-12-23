import assert from "node:assert/strict";
import {analystQueryContext} from "../lib/analyst/query-context";
import { deterministicPlan,detectAdvancedIntent,deterministicInterpretation,validatePlan } from "../lib/analyst/intelligence";
import { executeAnalystPlan,type AnalystPlan } from "../lib/analyst/engine";
import { analystSeriesAnomaly,analystTrendForecast } from "../lib/analyst/advanced";
import { buildAutonomousModel } from "../lib/analyst/modeling";
import { evaluateRelationship,safeJoin } from "../lib/analyst/relationships";

const fields:any[]=[
 {sourceName:"date",label:"Date",semanticKey:"transaction_date",dataType:"DATE",role:"DATE",approvedAt:new Date()},
 {sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC",approvedAt:new Date()},
 {sourceName:"cost",label:"Cost",semanticKey:"cost",dataType:"NUMBER",role:"METRIC",approvedAt:new Date()},
 {sourceName:"region",label:"Region",semanticKey:"geography",dataType:"TEXT",role:"DIMENSION",approvedAt:new Date()},
 {sourceName:"churned",label:"Churned",semanticKey:"churn",dataType:"NUMBER",role:"METRIC",approvedAt:new Date()},
];
const metrics:any[]=[
 {key:"revenue",name:"Revenue",fieldName:"revenue",aggregation:"sum",format:"CURRENCY"},
 {key:"cost",name:"Cost",fieldName:"cost",aggregation:"sum",format:"CURRENCY"},
];
const rows:any[]=[
 {date:"2026-01-05",revenue:100,cost:60,region:"East",churned:0},{date:"2026-01-15",revenue:200,cost:100,region:"West",churned:0},
 {date:"2026-02-05",revenue:150,cost:90,region:"East",churned:1},{date:"2026-02-15",revenue:250,cost:120,region:"West",churned:0},
];
function plan(tool:AnalystPlan["tool"],extra:Partial<AnalystPlan>={}):AnalystPlan{return{canAnswer:true,reason:"acceptance",tool,metricField:null,dimensionField:null,dateField:null,aggregation:"sum",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10,...extra}}
const routingQuestions=new Set<string>();
let cases=0;
function ok(condition:unknown,message:string){cases++;assert.ok(condition,message)}
function equal(actual:unknown,expected:unknown,message:string){cases++;assert.deepEqual(actual,expected,message)}

const aggregate=executeAnalystPlan(rows,plan("aggregate",{metricField:"revenue"}),fields).result as any;equal(aggregate.value,700,"aggregate numerical truth");
const grouped=executeAnalystPlan(rows,plan("group_by",{metricField:"revenue",dimensionField:"region"}),fields).result as any;equal(grouped.values.map((x:any)=>[x.group,x.value]),[["West",450],["East",250]],"group numerical truth");
const distribution=executeAnalystPlan(rows,plan("distribution",{metricField:"revenue"}),fields).result as any;equal([distribution.min,distribution.median,distribution.mean,distribution.max],[100,175,175,250],"distribution numerical truth");
const correlation=executeAnalystPlan(rows,plan("correlation",{metricField:"revenue",dimensionField:"cost"}),fields).result as any;ok(correlation.pearsonCorrelation>0.9&&correlation.pearsonCorrelation<=1,"correlation numerical truth");
const comparison=executeAnalystPlan(rows,plan("compare_periods",{metricField:"revenue",dateField:"date",periodAStart:"2026-01-01",periodAEnd:"2026-01-31",periodBStart:"2026-02-01",periodBEnd:"2026-02-28"}),fields).result as any;equal([comparison.periodA.value,comparison.periodB.value],[300,400],"comparison period totals");ok(Math.abs(comparison.percentChange-(100/3))<=1e-12,"comparison percent change numerical truth");
const drivers=executeAnalystPlan(rows,plan("drivers",{metricField:"revenue",dimensionField:"region",dateField:"date",periodAStart:"2026-01-01",periodAEnd:"2026-01-31",periodBStart:"2026-02-01",periodBEnd:"2026-02-28"}),fields).result as any;equal([drivers.totalChange,...drivers.contributors.map((x:any)=>[x.group,x.change])],[100,["East",50],["West",50]],"driver numerical truth");
ok(deterministicInterpretation(correlation,["Correlation describes association and does not establish causation."]).toLowerCase().includes("does not establish causation"),"correlation explanation preserves causality boundary");

const aggPhrases=["total revenue","sum revenue","revenue overall","show revenue","what is revenue"];
const groupPhrases=["revenue by region","revenue per region","breakdown revenue by region","top regions by revenue","show revenue for each region"];
const distPhrases=["revenue distribution","spread of revenue","median revenue","range of revenue","revenue quartile"];
const corrPhrases=["correlation revenue cost","relationship between revenue and cost","is revenue associated with cost"];
{
 for(const q of aggPhrases){routingQuestions.add(q);const p=deterministicPlan(q,fields,metrics);ok(p.canAnswer&&p.tool==="aggregate"&&p.metricField==="revenue","aggregate intent: "+q)}
 for(const q of groupPhrases){routingQuestions.add(q);const p=deterministicPlan(q,fields,metrics);ok(p.canAnswer&&p.tool==="group_by"&&p.metricField==="revenue"&&p.dimensionField==="region","group intent: "+q)}
 for(const q of distPhrases){routingQuestions.add(q);const p=deterministicPlan(q,fields,metrics);ok(p.canAnswer&&p.tool==="distribution"&&p.metricField==="revenue","distribution intent: "+q)}
 for(const q of corrPhrases){routingQuestions.add(q);const p=deterministicPlan(q,fields,metrics);ok(p.canAnswer&&p.tool==="correlation","correlation intent: "+q)}
}
for(const q of ["forecast revenue","where is revenue headed","what will revenue be next month","estimate revenue future trend"]){const a=detectAdvancedIntent(q,fields,metrics);ok(a?.kind==="FORECAST"&&a.metricId==="revenue","forecast intent: "+q)}
for(const q of ["is revenue unusual","does revenue look odd","any abnormal revenue","unexpected revenue spike"]){const a=detectAdvancedIntent(q,fields,metrics);ok(a?.kind==="ANOMALY"&&a.metricId==="revenue","anomaly intent: "+q)}
for(const q of ["build a model for churned","predict churned","likelihood of churned","risk of churned"]){const a=detectAdvancedIntent(q,fields,metrics);ok(a?.kind==="MODEL"&&a.targetField==="churned","model intent: "+q)}
for(const q of ["tell me why the CEO made this decision","what will the stock market do","prove revenue caused cost"]){routingQuestions.add(q);const p=deterministicPlan(q,fields,metrics);ok(!p.canAnswer,"unsupported request refused: "+q)}
equal(validatePlan({...plan("aggregate",{metricField:"invented"}),limit:10},fields),null,"invented fields rejected");
const anomaly=analystSeriesAnomaly([100,101,99,102,98,300]);ok(anomaly.flagged,"known anomaly detected");
const forecast=analystTrendForecast([100,110,120,130,140,150,160,170,180],3);ok(forecast.forecast.length===3&&forecast.backtest.available,"forecast is backtested");
const modelRows=Array.from({length:120},(_,i)=>({revenue:100+i*4,cost:30+i*2,region:i%2?"East":"West",churned:i%2?1:0}));
const built=buildAutonomousModel(modelRows,"churned",fields.filter(f=>f.sourceName!=="date"));ok(built.holdout&&built.candidates.length>0&&built.modelCard,"predictive model has candidate comparison, holdout and model card");


const sales:any[]=[{customer_id:"c1",revenue:100},{customer_id:"c1",revenue:50},{customer_id:"c2",revenue:200}],customers:any[]=[{customer_id:"c1",segment:"SMB"},{customer_id:"c2",segment:"Enterprise"}];
const rel=evaluateRelationship(sales,customers,{sourceName:"customer_id",semanticKey:"customer_id",role:"DIMENSION"},{sourceName:"customer_id",semanticKey:"customer_id",role:"DIMENSION"});
ok(rel!==null&&rel.cardinality==="MANY_TO_ONE"&&rel.confidence>=.8,"safe many-to-one business relationship discovered");
const joined=safeJoin(sales,customers,rel!);equal(joined.length,3,"safe join preserves metric-side row count");
const unsafe=evaluateRelationship([{customer_id:"c1"},{customer_id:"c1"}] as any,[{customer_id:"c1"},{customer_id:"c1"}] as any,{sourceName:"customer_id",semanticKey:"customer_id",role:"DIMENSION"},{sourceName:"customer_id",semanticKey:"customer_id",role:"DIMENSION"});equal(unsafe,null,"many-to-many relationship refused");

// Independent truth fixtures vary row counts, scales, segment membership and missing values.
// Assertion count and distinct routing questions are intentionally reported separately.
for(const question of ["What is total revenue in West?","Show bottom 1 region by revenue","Average cost trend over time"])routingQuestions.add(question);
const numericalFixtures=30;
for(let fixture=0;fixture<numericalFixtures;fixture++){
 const data=Array.from({length:12+fixture},(_,i)=>({date:i%2?"2025-02-01":"2025-01-01",revenue:(fixture+1)*(i+1),cost:i%4===0?null:i+fixture+1,region:i%3?"West":"East"}));
 const context=analystQueryContext(fields.filter(f=>f.sourceName!=="churned"),metrics,data);
 const question="What is total revenue in West?",p=deterministicPlan(question,context.fields,context.metrics),actual=executeAnalystPlan(data,p,context.fields).result as any;
 equal(actual.value,data.filter(row=>row.region==="West").reduce((sum,row)=>sum+row.revenue,0),"filtered numerical fixture "+fixture);
 const bottom=executeAnalystPlan(data,deterministicPlan("Show bottom 1 region by revenue",context.fields,context.metrics),context.fields).result as any;
 equal(bottom.values[0].group,"East","ascending fixture "+fixture);
 const average=executeAnalystPlan(data,deterministicPlan("Average cost trend over time",context.fields,context.metrics),context.fields).result as any;
 for(const point of average.points){const values=data.filter(row=>row.date.startsWith(point.period)&&row.cost!==null).map(row=>row.cost!);equal(point.value,values.reduce((sum,value)=>sum+value,0)/values.length,"monthly average fixture "+fixture+" "+point.period)}
}
console.log(JSON.stringify({status:"PASS",acceptanceCases:cases,uniqueRoutingQuestions:routingQuestions.size,numericalFixtures,numericalTruth:"PASS",safeRefusal:"PASS",intentRouting:"PASS",advancedAnalytics:"PASS",modelValidation:"PASS"},null,2));

