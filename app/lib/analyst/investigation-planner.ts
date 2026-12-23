import type { AnalystRow } from "./ingest";
import {constrainQuestionPlan} from "./query-context";
import type { AnalystPlan } from "./engine";
import { deterministicPlan,type ConversationContext,type FieldContext,type MetricContext } from "./intelligence";
import type { QuestionUnderstanding } from "./question-understanding";

export type InvestigationStep={id:string;question:string;purpose:string;plan:AnalystPlan;dependsOn:string[];status:"PLANNED"};
export type InvestigationPlan={objective:string;steps:InvestigationStep[];clarificationRequired:boolean;clarificationReason:string|null;stopConditions:string[];maxSteps:number;source:"deterministic";model:string};

function clone(plan:AnalystPlan,patch:Partial<AnalystPlan>):AnalystPlan{return{...plan,...patch}}
function supported(plan:AnalystPlan){return plan.canAnswer}
function words(v:string){return v.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
function relevance(question:string,field:FieldContext,explicit:Set<string>){let score=explicit.has(field.sourceName)?100:0,q=words(question);for(const raw of [field.sourceName,field.label,field.semanticKey||""]){const term=words(raw);if(term&&q.includes(term))score+=term===words(field.sourceName)?12:8}return score}
function dateField(u:QuestionUnderstanding,fields:FieldContext[]){const explicit=u.fieldNames.find(x=>fields.some(f=>f.sourceName===x&&f.role==="DATE"));if(explicit)return explicit;return fields.filter(f=>f.role==="DATE").sort((a,b)=>(b.semanticKey==="transaction_date"?1:0)-(a.semanticKey==="transaction_date"?1:0))[0]?.sourceName??null}
function metricField(u:QuestionUnderstanding,fields:FieldContext[],metrics:MetricContext[]){const key=u.metricKeys[0],m=metrics.find(x=>x.key===key);if(m)return m.fieldName;const explicit=u.fieldNames.find(x=>fields.some(f=>f.sourceName===x&&f.role==="METRIC"));return explicit??null}
function dimensions(question:string,u:QuestionUnderstanding,fields:FieldContext[]){const explicit=new Set(u.fieldNames.filter(x=>fields.some(f=>f.sourceName===x&&f.role==="DIMENSION")));return fields.filter(f=>f.role==="DIMENSION").map((field,index)=>({field,index,score:relevance(u.resolvedQuestion||question,field,explicit)})).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.field.sourceName).slice(0,3)}
function base(question:string,fields:FieldContext[],metrics:MetricContext[]){return deterministicPlan(question,fields,metrics)}
function step(id:string,question:string,purpose:string,plan:AnalystPlan,dependsOn:string[]=[]):InvestigationStep{return{id,question,purpose,plan,dependsOn,status:"PLANNED"}}

export function buildInvestigationPlan(question:string,u:QuestionUnderstanding,fields:FieldContext[],metrics:MetricContext[],_context?:ConversationContext,rows:AnalystRow[]=[]):InvestigationPlan{
 const maxSteps=6,stopConditions=["Stop when required evidence is collected.","Stop when the next step would require an unapproved or unavailable field.","Stop and request clarification when a consequential concept or period cannot be grounded.","Do not infer causation from association, contribution, variance or change-point evidence."];
 if(u.ambiguity.needsClarification)return{objective:u.objective,steps:[],clarificationRequired:true,clarificationReason:u.ambiguity.reason||"The business question is ambiguous.",stopConditions,maxSteps,source:"deterministic",model:"averidi-investigation-planner-v2"};
 let first=base(u.resolvedQuestion||question,fields,metrics);const steps:InvestigationStep[]=[];
 const requestedMetric=metricField(u,fields,metrics),requestedDate=dateField(u,fields),definition=metrics.find(m=>m.fieldName===requestedMetric),aggregation=(definition?.aggregation||"sum") as AnalystPlan["aggregation"];
 if((u.objective==="EXPLAIN_CHANGE"||u.objective==="DIAGNOSE")&&requestedMetric&&requestedDate&&rows.length&&!first.periodAStart){
  const now=new Date(),currentMonth=now.toISOString().slice(0,7),months=[...new Set(rows.map(r=>String(r[requestedDate]).slice(0,7)).filter(x=>/^\d{4}-\d{2}$/.test(x)&&x<currentMonth))].sort();
  const a=months.at(-2),b=months.at(-1);if(a&&b){const bounds=(key:string)=>{const [year,month]=key.split("-").map(Number);return{start:key+"-01",end:new Date(Date.UTC(year,month,0)).toISOString().slice(0,10)}};const aa=bounds(a),bb=bounds(b);if(new Date(bb.start).getUTCFullYear()*12+new Date(bb.start).getUTCMonth()-(new Date(aa.start).getUTCFullYear()*12+new Date(aa.start).getUTCMonth())===1)first=constrainQuestionPlan(question,clone(first,{canAnswer:true,reason:"Compare the two latest observed closed calendar months: "+a+" and "+b+".",tool:"compare_periods",metricField:requestedMetric,dateField:requestedDate,aggregation,periodAStart:aa.start,periodAEnd:aa.end,periodBStart:bb.start,periodBEnd:bb.end}),fields);}
 }
 if(u.objective==="DIAGNOSE"&&requestedMetric){first=constrainQuestionPlan(question,clone(first,{canAnswer:true,reason:"Establish the requested measure.",tool:"aggregate",metricField:requestedMetric,aggregation}),fields)}
 if(supported(first))steps.push(step("S1",u.subquestions[0]||question,"Establish the directly requested evidence.",first));
 const metric=metricField(u,fields,metrics),date=dateField(u,fields),dims=dimensions(question,u,fields);
 if((u.objective==="EXPLAIN_CHANGE"||u.objective==="DIAGNOSE")&&metric){
   const trend=clone(first,{canAnswer:true,reason:"Investigation baseline trend.",tool:"trend",metricField:metric,dimensionField:null,dateField:date,periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,aggregation,limit:10});
   if(u.requiredEvidence.includes("SUMMARY")&&steps.length<maxSteps)steps.push(step("S"+(steps.length+1),"Inspect prepared data quality and fields.","Establish the prepared dataset scope.",clone(first,{tool:"summary",metricField:null,dimensionField:null,dateField:null})));
   if(u.requiredEvidence.includes("DISTRIBUTION")&&!fields.find(f=>f.sourceName===metric)?.derivedMetric&&steps.length<maxSteps)steps.push(step("S"+(steps.length+1),"Inspect the observed spread of "+metric+".","Check the observed numeric distribution.",clone(first,{tool:"distribution",metricField:metric,dimensionField:null,dateField:null})));
   if(date&&!steps.some(x=>x.plan.tool==="trend"))steps.push(step("S"+(steps.length+1),"Establish the "+metric+" trend.","Confirm the direction, persistence and timing of the observed movement.",trend,steps.length?["S1"]:[]));
   for(const dim of dims){
     if(steps.length>=maxSteps)break;
     const additive=aggregation==="sum"&&(!fields.find(f=>f.sourceName===metric)?.derivedMetric||fields.find(f=>f.sourceName===metric)?.derivedMetric?.formula==="SUM_DIFFERENCE"),driver=additive&&!!first.periodAStart&&u.objective==="EXPLAIN_CHANGE";
     const mix=clone(first,{canAnswer:true,reason:"Investigation dimensional breakdown.",tool:driver?"drivers":additive?"mix":"group_by",metricField:metric,dimensionField:dim,dateField:driver?date:null,periodAStart:driver?first.periodAStart:null,periodAEnd:driver?first.periodAEnd:null,periodBStart:driver?first.periodBStart:null,periodBEnd:driver?first.periodBEnd:null,aggregation,limit:20});
     steps.push(step("S"+(steps.length+1),"Break "+metric+" down by "+dim+".",driver?"Measure each segment’s contribution to the observed period change.":"Test whether the issue is concentrated in a business segment.",mix,steps.length?["S1"]:[]));
   }
   if(date&&steps.length<maxSteps){const cp=clone(first,{canAnswer:true,reason:"Investigation change-point check.",tool:"change_points",metricField:metric,dimensionField:null,dateField:date,periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,aggregation,limit:10});steps.push(step("S"+(steps.length+1),"Check for unusual shifts in "+metric+".","Identify when unusually large changes occurred without asserting cause.",cp,steps.length?["S1"]:[]))}
 }
 if(u.objective==="COMPARE"&&metric&&date&&!steps.some(x=>x.plan.tool==="trend")&&steps.length<maxSteps){const p=clone(first,{canAnswer:true,reason:"Comparison context trend.",tool:"trend",metricField:metric,dimensionField:null,dateField:date,periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null});steps.push(step("S"+(steps.length+1),"Place the comparison in historical context.","Check whether the measured change is isolated or part of a broader trend.",p,["S1"]))}
 if(!steps.length)return{objective:u.objective,steps:[],clarificationRequired:true,clarificationReason:first.reason||"No governed analytical step can answer this question with the prepared data.",stopConditions,maxSteps,source:"deterministic",model:"averidi-investigation-planner-v1"};
 const constrained=steps.slice(0,maxSteps).map(item=>({...item,plan:constrainQuestionPlan(question,item.plan,fields)}));
 if(constrained.some(item=>!item.plan.canAnswer))return{objective:u.objective,steps:[],clarificationRequired:true,clarificationReason:constrained.find(item=>!item.plan.canAnswer)?.plan.reason||"The requested scope could not be grounded.",stopConditions,maxSteps,source:"deterministic",model:"averidi-investigation-planner-v3"};
 return{objective:u.objective,steps:constrained,clarificationRequired:false,clarificationReason:null,stopConditions,maxSteps,source:"deterministic",model:"averidi-investigation-planner-v1"};
}

