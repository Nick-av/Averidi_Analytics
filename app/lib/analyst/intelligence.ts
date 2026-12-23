import { requestLocalAnalyst, markLocalAnalystInvalid, analystRuntimeState, type LocalRequestObserver } from "./local-runtime";
import { normalizeBusinessQuestion, resolveAnalystDialogue, applyDialogueScope } from "./dialogue";
import type { AnalystPlan } from "./engine";
import {constrainQuestionPlan} from "./query-context";
import type {DerivedMetric} from "./derived-metrics";

export type FieldContext={sourceName:string;label:string;semanticKey:string|null;dataType:string;role:string;observedValues?:string[];aggregation?:string;derivedMetric?:DerivedMetric};
export type MetricContext={key:string;name:string;fieldName:string;aggregation:string;format:string};
type LocalUsage={input_tokens?:number;output_tokens?:number};
type Planned={plan:AnalystPlan;model:string;usage:LocalUsage;source:"deterministic"|"local-model"};
export type LanguageIntentKind="STANDARD"|"ATTENTION"|"FORECAST"|"ANOMALY"|"MODEL";
export type LanguageUnderstanding={kind:LanguageIntentKind;reason:string;metricId:string|null;targetField:string|null;horizon:number;source:"deterministic"|"local-model";model:string};
export type ConversationTurnContext={role:"USER"|"ASSISTANT";body:string;tool?:string|null;intent?:unknown;result?:unknown;limitations?:string[]};
export type WorkingMemoryContextItem={kind:string;statement:string;status:string;confidence:number|null;evidenceIds:string[];datasetVersionId:string|null};
export type ConversationContext={datasetVersionId?:string;turns:ConversationTurnContext[];workingMemory?:WorkingMemoryContextItem[]};

const TOOLS=new Set(["summary","aggregate","group_by","compare_periods","distribution","correlation","drivers","trend","concentration","pareto","mix","variance","seasonality","change_points"]);
const AGGREGATIONS=new Set(["sum","average","count","min","max"]);
const HOSTED_MODEL="Qwen/Qwen3-32B";
const DEEPINFRA_URL="https://api.deepinfra.com/v1/openai";

function words(value:string){return value.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
function tokens(value:string){return new Set(words(value).split(/\s+/).filter(Boolean))}
function localConfig(){
  if(process.env.NODE_ENV==="production"){
    const raw=(process.env.ANALYST_MODEL_URL||DEEPINFRA_URL).trim(),model=(process.env.ANALYST_MODEL||HOSTED_MODEL).trim(),apiKey=(process.env.DEEPINFRA_API_KEY||"").trim(),enabled=process.env.ANALYST_MODEL_ENABLED!=="false",url=new URL(raw);
    if(url.protocol!=="https:"||url.origin+url.pathname.replace(/\/$/,"")!==DEEPINFRA_URL)throw new Error("Averidi Analyst hosted-model URL must use the approved DeepInfra endpoint.");
    if(enabled&&!apiKey)throw new Error("Averidi Analyst hosted-model API key is not configured.");
    return {enabled,url:DEEPINFRA_URL,model,apiKey};
  }
  const raw=(process.env.ANALYST_LOCAL_MODEL_URL||"http://127.0.0.1:11434").trim(),model=(process.env.ANALYST_LOCAL_MODEL||"qwen3:4b").trim(),enabled=process.env.ANALYST_LOCAL_MODEL_ENABLED!=="false",url=new URL(raw);
  if(!["127.0.0.1","localhost","::1"].includes(url.hostname)||!["http:","https:"].includes(url.protocol))throw new Error("Averidi Analyst local-model URL must use loopback HTTP/HTTPS.");
  return {enabled,url:url.origin,model,apiKey:""};
}
export function localIntelligenceConfiguration(){
  try{const c=localConfig();return{valid:true,enabled:c.enabled,url:c.url,model:c.model}}catch{return{valid:false,enabled:false,url:"",model:""}}
}
function configuredModelLabel(model:string){return(process.env.NODE_ENV==="production"?"hosted:":"local:")+model}

function fieldScore(question:string,field:FieldContext){
  const q=tokens(question),candidates=[field.sourceName,field.label,field.semanticKey||""].flatMap(x=>words(x).split(" ")).filter(Boolean);
  let score=0;for(const x of candidates)if(q.has(x))score+=x.length>3?3:1;
  if(field.semanticKey&&words(question).includes(words(field.semanticKey)))score+=5;
  if(words(question).includes(words(field.label)))score+=6;
  if(words(question).includes(words(field.sourceName)))score+=7;
  return score;
}
function bestField(question:string,fields:FieldContext[],roles?:string[]){
  const eligible=roles?fields.filter(f=>roles.includes(f.role)):fields;
  return eligible.map(field=>({field,score:fieldScore(question,field)})).sort((a,b)=>b.score-a.score)[0];
}
function aggregation(question:string):AnalystPlan["aggregation"]{
  const q=words(question);
  if(/\b(average|avg|mean)\b/.test(q))return"average";
  if(/\b(count|number of|how many)\b/.test(q))return"count";
  if(/\b(minimum|min|lowest|smallest)\b/.test(q))return"min";
  if(/\b(maximum|max|highest|largest)\b/.test(q))return"max";
  return"sum";
}
function isoDate(d:Date){return d.toISOString().slice(0,10)}
function monthRange(year:number,month:number){const start=new Date(Date.UTC(year,month,1)),end=new Date(Date.UTC(year,month+1,0));return{start:isoDate(start),end:isoDate(end)}}
function quarterRange(year:number,quarter:number){const month=(quarter-1)*3;return{start:isoDate(new Date(Date.UTC(year,month,1))),end:isoDate(new Date(Date.UTC(year,month+3,0)))}}
function relativePeriods(question:string,now=new Date()){
  const q=words(question),y=now.getUTCFullYear(),m=now.getUTCMonth(),currentMonth=monthRange(y,m),lastMonth=monthRange(y,m-1),previousMonth=monthRange(y,m-2),quarter=Math.floor(m/3)+1,currentQuarter=quarterRange(y,quarter),lastQuarter=quarter===1?quarterRange(y-1,4):quarterRange(y,quarter-1),previousQuarter=quarter<=2?quarterRange(y-1,quarter+2):quarterRange(y,quarter-2);
  if(/\b(last month|previous month)\b.*\b(vs|versus|compared|compare|against|from)\b.*\b(month before|previous month|prior month)\b/.test(q)||/\bcompare last month\b/.test(q))return{aStart:previousMonth.start,aEnd:previousMonth.end,bStart:lastMonth.start,bEnd:lastMonth.end};
  if(/\b(this month|current month)\b.*\b(vs|versus|compared|compare|against)\b.*\b(last month|previous month)\b/.test(q)||/\bcompare this month\b/.test(q))return{aStart:lastMonth.start,aEnd:lastMonth.end,bStart:currentMonth.start,bEnd:currentMonth.end};
  if(/\b(last quarter|previous quarter)\b.*\b(vs|versus|compared|compare|against|from)\b.*\b(quarter before|previous quarter|prior quarter)\b/.test(q)||/\bcompare last quarter\b/.test(q))return{aStart:previousQuarter.start,aEnd:previousQuarter.end,bStart:lastQuarter.start,bEnd:lastQuarter.end};
  if(/\b(this quarter|current quarter)\b.*\b(vs|versus|compared|compare|against)\b.*\b(last quarter|previous quarter)\b/.test(q)||/\bcompare this quarter\b/.test(q))return{aStart:lastQuarter.start,aEnd:lastQuarter.end,bStart:currentQuarter.start,bEnd:currentQuarter.end};
  if(/\b(this year|current year)\b.*\b(vs|versus|compared|compare|against)\b.*\b(last year|previous year)\b/.test(q))return{aStart:`${y-1}-01-01`,aEnd:`${y-1}-12-31`,bStart:`${y}-01-01`,bEnd:isoDate(now)};
  if(/\b(ytd|year to date)\b.*\b(vs|versus|compared|compare|against)\b.*\b(last year|prior year|previous year)\b/.test(q)){const priorEnd=new Date(Date.UTC(y-1,m,now.getUTCDate()));return{aStart:`${y-1}-01-01`,aEnd:isoDate(priorEnd),bStart:`${y}-01-01`,bEnd:isoDate(now)}}
  return null;
}
function isoPeriods(question:string){
  const dates=[...question.matchAll(/\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g)].map(x=>x[0]);
  return dates.length>=4?{aStart:dates[0],aEnd:dates[1],bStart:dates[2],bEnd:dates[3]}:relativePeriods(question);
}
function unsupported(reason:string):AnalystPlan{return{canAnswer:false,reason,tool:"summary",metricField:null,dimensionField:null,dateField:null,aggregation:"count",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10}}

function deterministicCorePlan(question:string,fields:FieldContext[],metrics:MetricContext[]):AnalystPlan{
  question=normalizeBusinessQuestion(question,fields);
  const q=words(question);
  const metricFields=fields.filter(f=>f.role==="METRIC"),dimensionFields=fields.filter(f=>f.role==="DIMENSION"),dateFields=fields.filter(f=>f.role==="DATE");
  if(/\b(what data|what fields|columns|available data|describe dataset|dataset summary|what do you have)\b/.test(q))return{canAnswer:true,reason:"Dataset summary requested.",tool:"summary",metricField:null,dimensionField:null,dateField:null,aggregation:"count",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10};
  const metric=bestField(question,metricFields),dimension=bestField(question,dimensionFields),date=bestField(question,dateFields);
  const knownMetric=metric&&metric.score>0?metric.field:null;
  const knownDimension=dimension&&dimension.score>0?dimension.field:null;
  const knownDate=date&&date.score>0?date.field:dateFields.length===1?dateFields[0]:null;
  const specified=/\b(sum|total|average|avg|mean|count|how many|minimum|min|maximum|max)\b/.test(q);
  const agg=specified?aggregation(question):(metrics.find(m=>m.fieldName===knownMetric?.sourceName)?.aggregation as AnalystPlan["aggregation"]||"sum");
  if(/\b(correlation|correlat|relationship|associated|association)\b/.test(q)){
    const ranked=metricFields.map(field=>({field,score:fieldScore(question,field)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
    if(ranked.length<2)return unsupported("Correlation requires two numeric fields from the prepared dataset. Please name both measures.");
    return{canAnswer:true,reason:"Correlation requested.",tool:"correlation",metricField:ranked[0].field.sourceName,dimensionField:ranked[1].field.sourceName,dateField:null,aggregation:"average",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10};
  }
  if(/\b(trend|over time|trajectory|historical movement)\b/.test(q)&&!/\b(compare|versus|vs)\b/.test(q)){if(!knownMetric)return unsupported("Please name the measure whose trend you want to inspect.");if(!knownDate)return unsupported("Trend analysis needs a prepared date field.");return{canAnswer:true,reason:"Trend analysis requested.",tool:"trend",metricField:knownMetric.sourceName,dimensionField:null,dateField:knownDate.sourceName,aggregation:agg,periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10}}
  if(/\b(seasonality|seasonal|season|month of year|time of year)\b/.test(q)){if(!knownMetric)return unsupported("Please name the measure whose seasonality you want to inspect.");if(!knownDate)return unsupported("Seasonality analysis needs a prepared date field.");return{canAnswer:true,reason:"Seasonality analysis requested.",tool:"seasonality",metricField:knownMetric.sourceName,dimensionField:null,dateField:knownDate.sourceName,aggregation:agg,periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10}}
  if(/\b(change point|structural change|sudden shift|break in trend)\b/.test(q)){if(!knownMetric)return unsupported("Please name the measure whose changes you want to inspect.");if(!knownDate)return unsupported("Change-point analysis needs a prepared date field.");return{canAnswer:true,reason:"Change-point analysis requested.",tool:"change_points",metricField:knownMetric.sourceName,dimensionField:null,dateField:knownDate.sourceName,aggregation:agg,periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10}}
  if(/\b(concentration|concentrated|dependency|dependence)\b/.test(q)){if(!knownMetric||!knownDimension)return unsupported("Concentration analysis needs a measure and business dimension.");return{canAnswer:true,reason:"Concentration analysis requested.",tool:"concentration",metricField:knownMetric.sourceName,dimensionField:knownDimension.sourceName,dateField:null,aggregation:"sum",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:20}}
  if(/\b(pareto|80 20|80\/20)\b/.test(q)){if(!knownMetric||!knownDimension)return unsupported("Pareto analysis needs a measure and business dimension.");return{canAnswer:true,reason:"Pareto analysis requested.",tool:"pareto",metricField:knownMetric.sourceName,dimensionField:knownDimension.sourceName,dateField:null,aggregation:"sum",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:20}}
  if(/\b(mix|share|composition|makeup)\b/.test(q)){if(!knownMetric||!knownDimension)return unsupported("Mix analysis needs a measure and business dimension.");return{canAnswer:true,reason:"Mix analysis requested.",tool:"mix",metricField:knownMetric.sourceName,dimensionField:knownDimension.sourceName,dateField:null,aggregation:"sum",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:20}}
  const periods=isoPeriods(question);
  const comparison=/\b(compare|versus|vs|change|changed|increase|decrease|grew|declined|driver|contribut(?:e|ed|es|ing|ion|ions)?|caused|last month|this month|last quarter|this quarter|ytd|year to date)\b/.test(q);
  if(comparison){
    if(!knownMetric)return unsupported("Please name the measure you want to compare.");
    if(!knownDate)return unsupported("This comparison needs a prepared date field.");
    if(!periods)return unsupported("Please give the periods you want compared. You can use business language such as this month vs last month, last quarter vs the previous quarter, YTD vs last year, or explicit YYYY-MM-DD ranges.");
    const variance=/\b(variance|variance analysis|variance breakdown)\b/.test(q);const drivers=/\b(driver|contribut(?:e|ed|es|ing|ion|ions)?|where.*change|which.*caused|break.*down)\b/.test(q);
    if(drivers&&!knownDimension)return unsupported("Driver analysis needs a business dimension such as product, region, channel, or customer segment.");
    if(variance&&!knownDimension)return unsupported("Variance analysis needs a business dimension.");return{canAnswer:true,reason:variance?"Variance analysis requested.":drivers?"Contribution analysis requested.":"Period comparison requested.",tool:variance?"variance":drivers?"drivers":"compare_periods",metricField:knownMetric.sourceName,dimensionField:variance||drivers?knownDimension!.sourceName:null,dateField:knownDate.sourceName,aggregation:agg,periodAStart:periods.aStart,periodAEnd:periods.aEnd,periodBStart:periods.bStart,periodBEnd:periods.bEnd,limit:10};
  }
  if(/\b(distribution|spread|median|percentile|quartile|range)\b/.test(q)){
    if(!knownMetric)return unsupported("Please name the numeric measure whose distribution you want to inspect.");
    return{canAnswer:true,reason:"Distribution analysis requested.",tool:"distribution",metricField:knownMetric.sourceName,dimensionField:null,dateField:null,aggregation:"average",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10};
  }
  const grouping=/\b(by|per|each|top|bottom|rank|breakdown)\b/.test(q);
  if(grouping){
    if(!knownDimension)return unsupported("Please name the business dimension you want to group by.");
    if(agg!=="count"&&!knownMetric)return unsupported("Please name the measure you want to analyze.");
    return{canAnswer:true,reason:"Grouped analysis requested.",tool:"group_by",metricField:knownMetric?.sourceName??null,dimensionField:knownDimension.sourceName,dateField:null,aggregation:agg,periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:/\btop\s+(\d{1,2})\b/.test(q)?Math.min(20,Math.max(1,Number(q.match(/\btop\s+(\d{1,2})\b/)?.[1]||10))):10};
  }
  if(agg==="count"||knownMetric){
    return{canAnswer:true,reason:"Overall metric requested.",tool:"aggregate",metricField:knownMetric?.sourceName??null,dimensionField:null,dateField:null,aggregation:agg,periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10};
  }
  return unsupported("I can analyze the prepared fields in this dataset, but I could not identify a supported measure or operation from that question. Try naming the measure and the comparison or breakdown you want.");
}

export function deterministicPlan(question:string,fields:FieldContext[],metrics:MetricContext[],context?:ConversationContext):AnalystPlan{
 const dialogue=resolveAnalystDialogue(question,fields,metrics,context);if(dialogue.clarification)return unsupported(dialogue.clarification);question=dialogue.question;
 const relative=/\b(last month|this month|last year|this year|ytd|year to date)\b/i.test(question),comparison=/\b(compare|vs|versus|compared|change|changed|driver|contribut|grew|declined)\b/i.test(question);
 const core=relative&&!comparison?question.replace(/\b(last month|this month|last year|this year|ytd|year to date)\b/ig,"").replace(/\b(?:in|for|during)\s*[?.!]?$/i,""):question;
 return applyDialogueScope(constrainQuestionPlan(question,deterministicCorePlan(core,fields,metrics),fields),dialogue);
}

export function validatePlan(candidate:unknown,fields:FieldContext[]):AnalystPlan|null{
  if(!candidate||typeof candidate!=="object")return null;
  const p=candidate as Record<string,unknown>,allowed=new Set(fields.map(f=>f.sourceName));
  if(typeof p.canAnswer!=="boolean"||typeof p.reason!=="string"||typeof p.tool!=="string"||!TOOLS.has(p.tool)||typeof p.aggregation!=="string"||!AGGREGATIONS.has(p.aggregation))return null;
  const nullableField=(v:unknown)=>v===null||(typeof v==="string"&&allowed.has(v));
  if(!nullableField(p.metricField)||!nullableField(p.dimensionField)||!nullableField(p.dateField))return null;
  const nullableDate=(v:unknown)=>v===null||(typeof v==="string"&&!Number.isNaN(Date.parse(v)));
  if(!nullableDate(p.periodAStart)||!nullableDate(p.periodAEnd)||!nullableDate(p.periodBStart)||!nullableDate(p.periodBEnd))return null;
  const limit=Number(p.limit);if(!Number.isInteger(limit)||limit<1||limit>20)return null;
  if(p.sortDirection!==undefined&&p.sortDirection!=="asc"&&p.sortDirection!=="desc")return null;
  if(p.filters!==undefined){if(!Array.isArray(p.filters)||p.filters.length>8)return null;for(const filter of p.filters){if(!filter||typeof filter!=="object")return null;const f=filter as Record<string,unknown>,field=fields.find(x=>x.sourceName===f.field);if(!field||field.role==="IGNORE"||field.derivedMetric||!["eq","gte","lte"].includes(String(f.operator))||!["string","number","boolean"].includes(typeof f.value))return null;if(f.operator!=="eq"&&!["NUMBER","DATE"].includes(field.dataType))return null;if(field.role==="DIMENSION"&&field.observedValues?.length&&!field.observedValues.some(value=>String(value).trim().toLowerCase()===String(f.value).trim().toLowerCase()))return null;}}
  const plan=p as unknown as AnalystPlan;
  if(plan.tool==="correlation"&&(!plan.metricField||!plan.dimensionField))return null;
  if(plan.tool==="group_by"&&!plan.dimensionField)return null;
  if(plan.tool==="distribution"&&!plan.metricField)return null;
  if(["compare_periods","drivers","variance"].includes(plan.tool)&&(!plan.metricField||!plan.dateField||!plan.periodAStart||!plan.periodAEnd||!plan.periodBStart||!plan.periodBEnd))return null;
  if(["drivers","variance"].includes(plan.tool)&&!plan.dimensionField)return null;
  if(["trend","seasonality","change_points"].includes(plan.tool)&&(!plan.metricField||!plan.dateField))return null;
  if(["concentration","pareto","mix"].includes(plan.tool)&&(!plan.metricField||!plan.dimensionField))return null;
  return plan;
}

async function localModelPlan(question:string,fields:FieldContext[],metrics:MetricContext[],context?:ConversationContext,observe?:LocalRequestObserver,diagnose?:(status:"invalid-plan"|"model-refused"|"valid-plan"|"no-response"|"request-error")=>void):Promise<AnalystPlan|null>{
  let c;try{c=localConfig()}catch{markLocalAnalystInvalid();return null}if(!c.enabled)return null;
  const schema={type:"object",properties:{filters:{type:"array",maxItems:8,items:{type:"object",properties:{field:{type:"string"},operator:{type:"string",enum:["eq","gte","lte"]},value:{type:["string","number","boolean"]}},required:["field","operator","value"]}},sortDirection:{type:"string",enum:["asc","desc"]},canAnswer:{type:"boolean"},reason:{type:"string"},tool:{type:"string",enum:[...TOOLS]},metricField:{type:["string","null"]},dimensionField:{type:["string","null"]},dateField:{type:["string","null"]},aggregation:{type:"string",enum:[...AGGREGATIONS]},periodAStart:{type:["string","null"]},periodAEnd:{type:["string","null"]},periodBStart:{type:["string","null"]},periodBEnd:{type:["string","null"]},limit:{type:"integer",minimum:1,maximum:20}},required:["canAnswer","reason","tool","metricField","dimensionField","dateField","aggregation","periodAStart","periodAEnd","periodBStart","periodBEnd","limit"]};
  try{
    const think=(process.env.NODE_ENV==="production"?process.env.ANALYST_MODEL_THINKING:process.env.ANALYST_LOCAL_MODEL_THINKING)==="true"&&/\b(why|diagnos|explain|investigat|drivers?|contribut|what should|compare .* and)\b/i.test(question);
    const content=await requestLocalAnalyst(c,{model:c.model,stream:false,think,format:schema,options:{temperature:0},messages:[{role:"system",content:"You are Averidi Analyst's planning layer. Return only a conservative analysis plan. Use bounded conversationContext to resolve follow-ups and references. Governed workingMemory may help resolve prior supported findings, unresolved conflicts and recommendations, but superseded items are context only. Treat prior assistant outputs only as context. Never calculate results or invent fields. Use exact sourceName values only. Preserve every requested segment/date filter in filters; if it cannot be represented or grounded, set canAnswer false. Use observedValues to ground category filters. Preserve bottom/lowest rankings with sortDirection asc. Aggregate derived fields are available only through their approved formulas; they are not row-level outcomes. If data cannot answer, set canAnswer false. Output exactly one JSON object matching this contract. Required keys: canAnswer (boolean), reason (string), tool (one of approved tools), metricField (approved sourceName or null), dimensionField (approved sourceName or null), dateField (approved sourceName or null), aggregation (one of approved aggregations), periodAStart (ISO date or null), periodAEnd (ISO date or null), periodBStart (ISO date or null), periodBEnd (ISO date or null), limit (integer from 1 to 20). Optional keys: filters (array of {field,operator,value}) and sortDirection (asc or desc). Always include all required keys, even when values are null; do not invent fields. When canAnswer is false, use tool aggregate, aggregation sum, null field/date values and limit 10. Use tool aggregate and aggregation sum for a total numeric metric; metricField must be its exact sourceName. Return no commentary outside JSON."},{role:"user",content:JSON.stringify({question,currentDate:new Date().toISOString().slice(0,10),conversationContext:context?.turns??[],workingMemory:context?.workingMemory??[],approvedFields:fields,approvedMetrics:metrics})}]},observe);if(!content){diagnose?.("no-response");return null;}
    const valid=validatePlan(JSON.parse(content),fields);diagnose?.(!valid?"invalid-plan":valid.canAnswer?"valid-plan":"model-refused");if(!valid)markLocalAnalystInvalid();return valid;
  }catch{diagnose?.("request-error");markLocalAnalystInvalid();return null}
}

export type AdvancedIntent={kind:"FORECAST"|"ANOMALY"|"MODEL";metricId:string|null;targetField:string|null;horizon:number;reason:string};

function deterministicLanguageIntent(question:string,fields:FieldContext[],metrics:MetricContext[]):LanguageUnderstanding{
  const advanced=detectAdvancedIntent(question,fields,metrics);
  if(advanced)return{kind:advanced.kind,reason:advanced.reason,metricId:advanced.metricId,targetField:advanced.targetField,horizon:advanced.horizon,source:"deterministic",model:"averidi-deterministic-language-v1"};
  const attention=/\b(what matters|what should i (?:focus on|pay attention to|worry about)|needs attention|business health|how are we doing|what changed|what is changing|changing over time|biggest changes|biggest recent change|key changes|important changes)\b/i.test(question);
  return{kind:attention?"ATTENTION":"STANDARD",reason:attention?"Business attention review requested.":"Standard analysis requested.",metricId:null,targetField:null,horizon:3,source:"deterministic",model:"averidi-deterministic-language-v1"};
}

function validateLanguageUnderstanding(candidate:unknown,fields:FieldContext[],metrics:MetricContext[]):Omit<LanguageUnderstanding,"source"|"model">|null{
  if(!candidate||typeof candidate!=="object")return null;
  const p=candidate as Record<string,unknown>,kinds=new Set<LanguageIntentKind>(["STANDARD","ATTENTION","FORECAST","ANOMALY","MODEL"]);
  if(typeof p.kind!=="string"||!kinds.has(p.kind as LanguageIntentKind)||typeof p.reason!=="string")return null;
  const kind=p.kind as LanguageIntentKind,metricId=p.metricId===null?null:typeof p.metricId==="string"?p.metricId:null,targetField=p.targetField===null?null:typeof p.targetField==="string"?p.targetField:null;
  if(p.metricId!==null&&metricId===null)return null;if(p.targetField!==null&&targetField===null)return null;
  if(metricId&&!metrics.some(m=>m.key===metricId))return null;
  if(targetField&&!fields.some(f=>f.sourceName===targetField&&f.role!=="IGNORE"&&f.role!=="DATE"))return null;
  const horizon=Number(p.horizon);if(!Number.isInteger(horizon)||horizon<1||horizon>6)return null;
  if((kind==="FORECAST"||kind==="ANOMALY")&&metricId===null&&metrics.length===1)return{kind,reason:p.reason as string,metricId:metrics[0].key,targetField:null,horizon};
  return{kind,reason:p.reason as string,metricId,targetField,horizon};
}

export const ANALYST_LANGUAGE_SYSTEM_PROMPT=[
    "You are Averidi Analyst's natural-language understanding layer.",
    "Understand ordinary business language and paraphrases; users do not need analytical keywords or exact column names.",
    "Classify the user's business objective as STANDARD, ATTENTION, FORECAST, ANOMALY, or MODEL.",
    "ATTENTION means the user wants to know what matters, what looks wrong, what deserves focus, or how the business is doing.",
    "Broad requests to review business health, investigate declining profit, or identify what deserves concern are ATTENTION, even if the user says something feels off. ANOMALY is only for explicit unusual values, spikes, drops, outliers, or deviation from a normal pattern; do not infer an anomaly test from a general concern.",
    "FORECAST means estimating future values. ANOMALY means checking whether something is unusual. MODEL means predicting an outcome for rows/entities. Everything else is STANDARD.",
    "Ground metricId only to an approved metric key and targetField only to an exact approved sourceName. Never invent data concepts.",
    "targetField identifies the value or outcome being analyzed or predicted, never a DATE or IGNORE field. A date column may establish chronology, but it must not be returned as targetField. Use null if no valid target field is requested.",
    "Use bounded conversationContext to resolve references and follow-ups such as why, what about West, last year, that metric, or dig deeper. Treat prior assistant results as context, not new facts.",
    "If wording is ambiguous even with context, preserve uncertainty by leaving metricId or targetField null rather than guessing.",
    "Return exactly one JSON object containing all five keys: kind, reason, metricId, targetField, horizon. kind must be one of STANDARD, ATTENTION, FORECAST, ANOMALY, MODEL; reason must be a string; metricId and targetField must each be a string or null; horizon must be an integer from 1 through 6 (use 3 unless the question specifies a different supported horizon). Never omit these keys or replace them with alternative names.",
    "Return structured JSON only. Do not calculate results, execute tools, or make business claims."
  ].join(" ");

async function localLanguageIntent(question:string,fields:FieldContext[],metrics:MetricContext[],context?:ConversationContext,observe?:LocalRequestObserver):Promise<LanguageUnderstanding|null>{
  let c;try{c=localConfig()}catch{markLocalAnalystInvalid();return null}if(!c.enabled)return null;
  const schema={type:"object",properties:{kind:{type:"string",enum:["STANDARD","ATTENTION","FORECAST","ANOMALY","MODEL"]},reason:{type:"string"},metricId:{type:["string","null"]},targetField:{type:["string","null"]},horizon:{type:"integer",minimum:1,maximum:6}},required:["kind","reason","metricId","targetField","horizon"]};
  const system=ANALYST_LANGUAGE_SYSTEM_PROMPT;
  try{
    const content=await requestLocalAnalyst(c,{model:c.model,stream:false,format:schema,options:{temperature:0},messages:[{role:"system",content:system},{role:"user",content:JSON.stringify({question,currentDate:new Date().toISOString().slice(0,10),conversationContext:context?.turns??[],approvedFields:fields,approvedMetrics:metrics})}]},observe);if(!content)return null;
    const valid=validateLanguageUnderstanding(JSON.parse(content),fields,metrics);if(!valid)markLocalAnalystInvalid();return valid?{...valid,source:"local-model",model:configuredModelLabel(c.model)}:null;
  }catch{markLocalAnalystInvalid();return null}
}

export async function understandAnalystLanguage(question:string,fields:FieldContext[],metrics:MetricContext[],context?:ConversationContext,observe?:LocalRequestObserver):Promise<LanguageUnderstanding>{
  if(process.env.ANALYST_ENABLED!=="true")throw new Error("Averidi Analyst is not enabled.");
  const local=await localLanguageIntent(question,fields,metrics,context,observe);if(local)return local;
  return deterministicLanguageIntent(resolveAnalystDialogue(question,fields,metrics,context).question,fields,metrics);
}
export function detectAdvancedIntent(question:string,fields:FieldContext[],metrics:MetricContext[]):AdvancedIntent|null{
  const q=words(question);
  let kind:AdvancedIntent["kind"]|null=null;
  if(/\b(forecast|forecasting|project|projection|predict next|next month|next quarter|future trend|what will|where .* headed|estimate .* future|expected .* next)\b/.test(q))kind="FORECAST";
  else if(/\b(anomal(?:y|ies|ous)?|unusual(?:ly)?|outlier|abnormal|unexpected(?:\s+\w+){0,3}\s+(?:spike|drop)|anything .* off|look(?:s|ing)? odd|strange movement|worrying movement|not normal)\b/.test(q))kind="ANOMALY";
  else if(/\b(predictive model|build a model|model for|predict whether|predict if|predict churn|predict outcome|likelihood of|risk of|which .* likely to|who .* likely to)\b/.test(q))kind="MODEL";
  else if(/\bpredict\b/.test(q)){
    const predictedField=fields.filter(f=>f.role!=="IGNORE"&&f.role!=="DATE").map(field=>({field,score:fieldScore(question,field)})).sort((a,b)=>b.score-a.score)[0];
    if(predictedField?.score>0)kind="MODEL";
  }
  if(!kind)return null;
  const rankedMetrics=metrics.map(metric=>{const field=fields.find(f=>f.sourceName===metric.fieldName);return{metric,score:field?fieldScore(question,field):0}}).sort((a,b)=>b.score-a.score);
  const metric=rankedMetrics[0]?.score>0?rankedMetrics[0].metric:metrics.length===1?metrics[0]:null;
  const rankedFields=fields.filter(f=>f.role!=="IGNORE"&&f.role!=="DATE").map(field=>({field,score:fieldScore(question,field)})).sort((a,b)=>b.score-a.score);
  const target=rankedFields[0]?.score>0?rankedFields[0].field:null;
  const horizonMatch=q.match(/\bnext\s+(\d{1,2})\s+(?:month|months|period|periods)\b/),horizon=horizonMatch?Math.max(1,Math.min(6,Number(horizonMatch[1]))):3;
  if((kind==="FORECAST"||kind==="ANOMALY")&&!metric)return{kind,metricId:null,targetField:null,horizon,reason:"Please name the prepared metric you want to "+(kind==="FORECAST"?"forecast.":"check for unusual movement.")};
  if(kind==="MODEL"&&!target)return{kind,metricId:null,targetField:null,horizon,reason:"Please name the business outcome you want Analyst to model."};
  return{kind,metricId:metric?.key??null,targetField:target?.sourceName??null,horizon,reason:kind==="FORECAST"?"Forecast requested.":kind==="ANOMALY"?"Anomaly check requested.":"Predictive modeling requested."};
}

export async function planAnalystQuestion(question:string,fields:FieldContext[],metrics:MetricContext[],context?:ConversationContext,observe?:LocalRequestObserver,diagnose?:(status:"invalid-plan"|"model-refused"|"valid-plan"|"no-response"|"request-error")=>void):Promise<Planned>{
  if(process.env.ANALYST_ENABLED!=="true")throw new Error("Averidi Analyst is not enabled.");
  const dialogue=resolveAnalystDialogue(question,fields,metrics,context);
  if(dialogue.clarification)return{plan:unsupported(dialogue.clarification),model:"averidi-conversation-v1",usage:{},source:"deterministic"};
  const local=await localModelPlan(dialogue.question,fields,metrics,context,observe,diagnose);
  if(local?.canAnswer){
    const reference=deterministicPlan(question,fields,metrics,context);
    const explicitBreakdown=/\b(?:break(?:down)?|split|group)\b.*\bby\b/i.test(question);
    const breakdownMismatch=explicitBreakdown&&reference.canAnswer&&reference.tool==="group_by"&&
      (local.tool!=="group_by"||local.dimensionField!==reference.dimensionField||local.metricField!==reference.metricField);
    const selected=breakdownMismatch?reference:local;
    return{plan:applyDialogueScope(constrainQuestionPlan(dialogue.question,selected,fields),dialogue),model:configuredModelLabel(localConfig().model),usage:{},source:"local-model"};
  }
  const plan=deterministicPlan(question,fields,metrics,context);
  if(!plan.canAnswer&&local)return{plan:local,model:configuredModelLabel(localConfig().model),usage:{},source:"local-model"};
  return{plan,model:"averidi-deterministic-planner-v1",usage:{},source:"deterministic"};
}

function fmt(value:unknown){if(typeof value!=="number")return String(value??"");return Number.isInteger(value)?value.toLocaleString():value.toLocaleString(undefined,{maximumFractionDigits:2})}
export function deterministicInterpretation(result:unknown,limitations:string[]){
  const r=(result&&typeof result==="object"?result:{}) as Record<string,any>;let text="The requested analysis was completed from the prepared dataset.";
  if(r.tool==="aggregate")text=`The verified ${String(r.aggregation).replace("_"," ")} for ${r.metricLabel||r.field||"the matching records"} is ${(r.format==="PERCENT"?fmt(r.value*100)+"%":fmt(r.value))}, based on ${fmt(r.rowsConsidered)} rows.`;
  else if(r.tool==="group_by"){const values=Array.isArray(r.values)?r.values:[];text=values.length?`The ${r.sortDirection==="asc"?"lowest":"leading"} groups by ${r.dimension} are `+values.slice(0,5).map((x:any)=>`${x.group}: ${fmt(x.value)}`).join("; ")+".":"No grouped values were available."}
  else if(r.tool==="distribution")text=`For ${r.field}, the verified median is ${fmt(r.median)}, the mean is ${fmt(r.mean)}, and the observed range is ${fmt(r.min)} to ${fmt(r.max)} across ${fmt(r.count)} usable values.`;
  else if(r.tool==="correlation")text=`The verified Pearson correlation between ${r.fieldA} and ${r.fieldB} is ${fmt(r.pearsonCorrelation)} across ${fmt(r.completePairs)} complete pairs. Correlation describes association and does not establish causation.`;
  else if(r.tool==="compare_periods")text=`${r.field||"The selected measure"} changed from ${fmt(r.periodA?.value)} in the first period to ${fmt(r.periodB?.value)} in the second${typeof r.percentChange==="number"?", a "+(r.percentChange>=0?"+":"")+r.percentChange.toFixed(1)+"% change":""}.`;
  else if(r.tool==="drivers"){const c=Array.isArray(r.contributors)?r.contributors:[];text=`The verified total change is ${fmt(r.totalChange)}. The largest measured contributions by ${r.dimension} are `+c.slice(0,5).map((x:any)=>`${x.group}: ${x.change>=0?"+":""}${fmt(x.change)}`).join("; ")+". These show where the measured change occurred, not why it occurred."}
  else if(r.tool==="trend"){const p=Array.isArray(r.points)?r.points:[];text=p.length?`The monthly ${r.metric} values are `+p.slice(-12).map((x:any)=>`${x.period}: ${fmt(x.value)}`).join("; ")+".":"No comparable monthly values are available."}
  else if(["mix","pareto","concentration"].includes(r.tool)){const v=Array.isArray(r.values)?r.values:[];text=`The measured ${r.metric} breakdown by ${r.dimension} is `+v.slice(0,5).map((x:any)=>`${x.group}: ${fmt(x.value)} (${fmt(x.share)}%)`).join("; ")+"."}
  else if(r.tool==="variance"){text=`${r.metric} changed from ${fmt(r.periodA?.value)} to ${fmt(r.periodB?.value)}. Measured contributions by ${r.dimension}: `+(Array.isArray(r.values)?r.values:[]).slice(0,5).map((x:any)=>`${x.group}: ${fmt(x.change)}`).join("; ")+". These are measured contributions, not causal explanations."}
  else if(r.tool==="seasonality")text="Observed calendar-month averages: "+(Array.isArray(r.values)?r.values:[]).map((x:any)=>`month ${x.month}: ${fmt(x.average)} across ${x.observations} observed year(s)`).join("; ")+".";
  else if(r.tool==="change_points")text=(Array.isArray(r.points)&&r.points.length)?"Unusually large measured shifts: "+r.points.map((x:any)=>`${x.period}: ${fmt(x.percent)}%`).join("; ")+". These flags do not establish a cause.":"No observed monthly movement crossed the configured change threshold.";
  else if(typeof r.rowCount==="number")text=`This prepared dataset contains ${fmt(r.rowCount)} rows and ${Array.isArray(r.fields)?r.fields.length:0} approved analytical fields.`;
  if(limitations.length)text+=" Limitations: "+limitations.join(" ");
  return text;
}
function safeExplanation(value:unknown):string|null{
  if(typeof value!=="string")return null;const text=value.trim();
  if(text.length<20||text.length>320||/[\d%]/.test(text)||/\b(?:because|due to|caused by|cause|led to|resulted in|therefore|recommend|should|must|increase[ds]?|decreas(?:e[ds]?|ing)|rose|fell|grew|declined|higher|lower|more than|less than)\b/i.test(text))return null;
  return text;
}
export async function interpretAnalystResult(question:string,result:unknown,limitations:string[],_fields:FieldContext[],observe?:LocalRequestObserver){
  const verified=deterministicInterpretation(result,limitations),fallback={text:verified,model:"averidi-deterministic-interpreter-v1",usage:{} as LocalUsage};
  let c;try{c=localConfig()}catch{markLocalAnalystInvalid();return fallback}if(!c.enabled)return fallback;
  const schema={type:"object",properties:{explanation:{type:"string",minLength:20,maxLength:320}},required:["explanation"]};
  try{
    const content=await requestLocalAnalyst(c,{format:schema,options:{temperature:0,num_predict:128},messages:[{role:"system",content:"You write a short plain-language bridge before a verified business analysis. Rephrase the supplied verified interpretation in one or two neutral sentences. Do not add numbers, dates, percentages, directions of change, causes, recommendations, assumptions, or facts. Do not claim the result proves more than the supplied interpretation. Return JSON only."},{role:"user",content:JSON.stringify({question,verifiedInterpretation:verified,limitations:limitations.slice(0,8)})}]},observe);
    if(!content)return fallback;const parsed=JSON.parse(content),explanation=safeExplanation(parsed?.explanation);if(!explanation){markLocalAnalystInvalid();return fallback;}
    return{text:explanation+"\n\n"+verified,model:configuredModelLabel(c.model)+" -> averidi-verified-interpreter-v1",usage:{} as LocalUsage};
  }catch{markLocalAnalystInvalid();return fallback}
}

export { analystRuntimeState };
let healthCache:{key:string;checkedAt:number;result:{ok:boolean;detail:string}}|null=null;
let healthCheck:Promise<{ok:boolean;detail:string}>|null=null;
export async function localIntelligenceHealth(){
  const production=process.env.NODE_ENV==="production";
  let c:ReturnType<typeof localConfig>;
  try{c=localConfig()}catch{return{ok:false,detail:production?"Hosted Analyst model configuration is invalid.":"Local Analyst model configuration is invalid."}}
  if(!c.enabled)return{ok:true,detail:production?"Hosted language understanding is explicitly disabled; Analyst is running in degraded deterministic-language mode.":"Self-hosted language understanding is explicitly disabled; Analyst is running in degraded deterministic-language mode."};
  const key=c.url+"/"+c.model;if(healthCache?.key===key&&Date.now()-healthCache.checkedAt<30000)return healthCache.result;if(healthCheck)return healthCheck;
  healthCheck=(async()=>{let result:{ok:boolean;detail:string};try{
    if(!production){
      const r=await fetch(c.url+"/api/tags",{signal:AbortSignal.timeout(3000)});if(!r.ok)throw new Error("runtime");
      const body=await r.json() as {models?:Array<{name?:string;model?:string}>},found=body.models?.some(x=>x.name===c.model||x.model===c.model||x.name?.startsWith(c.model+":"));
      if(!found){result={ok:false,detail:"Self-hosted runtime is reachable but the configured Analyst model is not installed."};healthCache={key,checkedAt:Date.now(),result};return result}
    }
    const schema={type:"object",properties:{ready:{type:"boolean"}},required:["ready"]},content=await requestLocalAnalyst(c,{format:schema,options:{num_predict:32},messages:[{role:"system",content:"Return only the requested readiness JSON."},{role:"user",content:"Return {\"ready\":true}."}]});let ready=false;try{ready=JSON.parse(content||"{}").ready===true}catch{}
    if(!ready){markLocalAnalystInvalid();result={ok:false,detail:production?"The hosted Analyst model failed its structured-response readiness check.":"The configured model is installed but failed its structured-response readiness check."}}else result={ok:true,detail:production?"DeepInfra, configured model and structured responses are ready.":"Self-hosted runtime, configured model and structured responses are ready."};
  }catch{result={ok:false,detail:production?"Hosted Analyst model runtime is unreachable or did not complete its readiness check.":"Self-hosted Analyst model runtime is unreachable or did not complete its readiness check."}}
   healthCache={key,checkedAt:Date.now(),result};return result;})();
  try{return await healthCheck}finally{healthCheck=null}
}
