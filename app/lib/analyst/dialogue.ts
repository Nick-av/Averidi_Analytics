import type { AnalystPlan } from "./engine";
import type { ConversationContext, FieldContext, MetricContext } from "./intelligence";

const clean=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const record=(v:unknown):Record<string,any>|null=>v&&typeof v==="object"?v as Record<string,any>:null;
export type AnalysisContext={datasetVersionId:string;plan:AnalystPlan};
export type DialogueResolution={question:string;inheritedPlan:AnalystPlan|null;clarification:string|null;action:"ANALYZE"|"CAPABILITIES"|"EXPLAIN";previousResult:unknown;followup:boolean};

// Aliases are usable only when one approved field supports that business concept.
export function normalizeBusinessQuestion(question:string,fields:FieldContext[]){
 let result=question;
 const concepts=[{semantic:/revenue|sales|turnover/,aliases:/\b(?:sales|turnover|revenue)\b/ig},{semantic:/cost|expense/,aliases:/\b(?:costs?|expenses?|spend(?:ing)?)\b/ig},{semantic:/profit/,aliases:/\bprofits?\b/ig}];
 for(const concept of concepts){const candidates=fields.filter(f=>f.role==="METRIC"&&!f.derivedMetric&&concept.semantic.test(clean(f.semanticKey||f.label)));if(candidates.length===1&&!candidates.some(f=>clean(question).includes(clean(f.label))))result=result.replace(concept.aliases,candidates[0].label);}
 return result;
}
export function latestAnalysisContext(context:ConversationContext|undefined,fields:FieldContext[]){
 for(const turn of [...(context?.turns||[])].reverse()){
  if(turn.role!=="ASSISTANT")continue;
  const intent=record(turn.intent);if(intent?.contextReset)return null;const active=record(intent?.analysisContext),plan=record(active?.plan);
  if(!plan?.canAnswer||!active?.datasetVersionId||context?.datasetVersionId&&active.datasetVersionId!==context.datasetVersionId)continue;
  if([plan.metricField,plan.dimensionField,plan.dateField,...(plan.filters||[]).map((f:any)=>f.field)].some(name=>name&&!fields.some(f=>f.sourceName===name&&f.role!=="IGNORE")))continue;
  return {plan:plan as AnalystPlan,result:turn.result,body:turn.body};
 }
 return null;
}
export function capabilityAnswer(fields:FieldContext[],metrics:MetricContext[]){
 const names=[...new Set(metrics.map(m=>m.name))].slice(0,8),dimensions=fields.filter(f=>f.role==="DIMENSION").map(f=>f.label).slice(0,5),dated=fields.some(f=>f.role==="DATE");
 return "I can explore this dataset, calculate "+(names.length?names.join(", "):"record counts and available numeric measures")+(dimensions.length?", and compare them by "+dimensions.join(", "):"")+". "+(dated?"I can also examine changes over time and investigate where those changes occurred. ":"")+"You can ask a broad business question and then follow up without repeating the context. I will ask one focused question if the measure or scope is unclear. Findings come from the data; an observed pattern alone does not prove a cause.";
}
export function clarificationAnswer(reason:string,fields:FieldContext[],metrics:MetricContext[]){
 const names=[...new Set(metrics.map(m=>m.name))].slice(0,5),dims=fields.filter(f=>f.role==="DIMENSION").map(f=>f.label).slice(0,3);
 if(/measure|numeric|metric|identify a supported/.test(reason.toLowerCase()))return "Which business measure should I focus on"+(names.length?" — "+names.join(", "):"")+"?"+(dims.length?" I can then break it down by "+dims.join(", ")+".":"");
 if(/periods you want compared/.test(reason))return "Which periods would you like me to compare? You can say ‘this month versus last month’ or give two date ranges.";
 return reason+" I can still help explore the available data; ask ‘What can you tell me about this dataset?’";
}
export function resolveAnalystDialogue(question:string,fields:FieldContext[],metrics:MetricContext[],context?:ConversationContext):DialogueResolution{
 const normalized=normalizeBusinessQuestion(question,fields),q=clean(normalized),last=latestAnalysisContext(context,fields),base:DialogueResolution={question:normalized,inheritedPlan:null,clarification:null,action:"ANALYZE",previousResult:null,followup:false};
 if(/^(hi|hello|hey)$/.test(q)||/\b(what can you (?:do|tell)|how do i use|help me (?:start|use)|your capabilities|what questions can)\b/.test(q))return {...base,action:"CAPABILITIES"};
 const followup=/^(?:and\b|what about\b|how about\b|why\b|explain (?:that|it|this)\b|what does (?:that|it|this) mean\b|break (?:that|it|this) down\b|compare (?:that|it|this)\b|show (?:that|it|this)\b|dig deeper\b|same\b|instead\b|now\b|by\b)/.test(q)||/\b(that|same|this) (?:metric|measure|region|period|result)\b/.test(q);
 const explicit=fields.filter(f=>f.role==="METRIC"&&[f.sourceName,f.label,f.semanticKey||""].some(s=>s&&new RegExp("(?:^| )"+clean(s)+"(?: |$)").test(q)));
 const priorTurn=[...(context?.turns||[])].reverse().find(turn=>turn.role==="ASSISTANT"),priorIntent=record(priorTurn?.intent),pending=priorIntent?.pendingQuestion;
 if(typeof pending==="string"&&explicit.length===1&&q.split(" ").length<=5&&priorIntent?.pendingDatasetVersionId===context?.datasetVersionId)return {...base,question:normalizeBusinessQuestion(pending+" "+explicit[0].label,fields),followup:true};
 if(!last){if(followup&&explicit.length===0)return {...base,followup:true,clarification:"Which measure or previous result do you mean? Choose a measure from this dataset so I can start the analysis."};return base;}
 if(!followup)return base;
 if(/^(?:explain (?:that|it|this)|what does (?:that|it|this) mean|(?:say|explain) (?:it|that) in (?:simple|plain))/.test(q))return {...base,action:"EXPLAIN",previousResult:last.result,followup:true};
 const selected=explicit.length===1?explicit[0]:fields.find(f=>f.sourceName===last.plan.metricField);
 if(!selected)return {...base,followup:true,clarification:"Which measure should I use for this follow-up?"};
 let inherited={...last.plan,filters:[...(last.plan.filters||[])],metricField:selected.sourceName};
 if(explicit.length===1&&selected.sourceName!==last.plan.metricField)inherited={...inherited,aggregation:(metrics.find(m=>m.fieldName===selected.sourceName)?.aggregation||"sum") as AnalystPlan["aggregation"]};
 const segments=fields.filter(f=>f.role==="DIMENSION").flatMap(field=>(field.observedValues||[]).filter(value=>clean(value)&&(" "+q+" ").includes(" "+clean(value)+" ")).map(value=>({field,value})));
 if(segments.length>1)return {...base,followup:true,clarification:"This follow-up could refer to more than one segment. Which field and value should I use?"};
 if(segments.length===1){const {field,value}=segments[0];inherited.filters=inherited.filters.filter(f=>f.field!==field.sourceName);inherited.filters.push({field:field.sourceName,operator:"eq",value});}
 const dimension=fields.find(f=>f.role==="DIMENSION"&&[f.label,f.sourceName].some(s=>(" "+q+" ").includes(" "+clean(s)+" ")));
 if(/^(?:what|how) about /.test(q)&&!segments.length&&!dimension&&!explicit.length&&!/\b(?:month|year|quarter|period|time)\b/.test(q))return {...base,followup:true,clarification:"I could not match that follow-up to an available measure or segment. Which field or segment do you mean?"};
 let resolved=normalized;
 if(!explicit.length)resolved=normalized+" "+selected.label;
 if(/\b(break .* down|by)\b/.test(q)&&dimension)resolved="Show "+selected.label+" by "+dimension.label;
 else if(segments.length===1&&!/\b(why|compare|trend|forecast|unusual)\b/.test(q))resolved="Show "+selected.label+" for "+segments[0].value;
 if(/\b(last|this|previous) (month|year|quarter)\b|\b\d{4}-\d{2}-\d{2}\b/.test(q))inherited.filters=inherited.filters.filter(f=>fields.find(x=>x.sourceName===f.field)?.role!=="DATE");
 if(last.plan.periodAStart&&last.plan.periodAEnd&&last.plan.periodBStart&&last.plan.periodBEnd&&!/\b(last|this|previous) (month|year|quarter)\b|\b\d{4}-\d{2}-\d{2}\b/.test(q)&&/^(why|what about|how about)/.test(q))resolved=(q.startsWith("why")?"Why did ":"Compare ")+selected.label+" change from "+last.plan.periodAStart+" to "+last.plan.periodAEnd+" versus "+last.plan.periodBStart+" to "+last.plan.periodBEnd+(segments.length?" for "+segments[0].value:"");
 if(/\bcompare\b/.test(q)&&/\blast year\b/.test(q)&&last.plan.periodBStart&&last.plan.periodBEnd){const prior=(d:string)=>{const date=new Date(d+"T00:00:00Z");date.setUTCFullYear(date.getUTCFullYear()-1);return date.toISOString().slice(0,10)};resolved="Compare "+selected.label+" from "+prior(last.plan.periodBStart)+" to "+prior(last.plan.periodBEnd)+" versus "+last.plan.periodBStart+" to "+last.plan.periodBEnd;}
 return {...base,question:resolved,inheritedPlan:inherited,followup:true};
}
export function applyDialogueScope(plan:AnalystPlan,resolution:DialogueResolution):AnalystPlan{
 if(!resolution.inheritedPlan||!plan.canAnswer)return plan;
 const prior=resolution.inheritedPlan,filters=[...(prior.filters||[])];
 for(const filter of plan.filters||[]){const index=filters.findIndex(f=>f.field===filter.field&&f.operator===filter.operator);if(index>=0)filters.splice(index,1);filters.push(filter);}
 if(prior.periodBStart&&prior.periodBEnd&&!plan.periodAStart&&plan.dateField===null&&!/\b(last|this|previous) (month|year|quarter)\b|\b\d{4}-\d{2}-\d{2}\b/.test(resolution.question)&&prior.dateField){filters.push({field:prior.dateField,operator:"gte",value:prior.periodBStart},{field:prior.dateField,operator:"lte",value:prior.periodBEnd});}
 return {...plan,filters};
}
