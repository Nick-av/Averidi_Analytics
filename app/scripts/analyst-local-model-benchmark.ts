import { ANALYST_LANGUAGE_SYSTEM_PROMPT, understandAnalystLanguage, planAnalystQuestion, type ConversationContext } from "../lib/analyst/intelligence";
import { analystQueryContext } from "../lib/analyst/query-context";
import { resolveAnalystDialogue, applyDialogueScope } from "../lib/analyst/dialogue";
import { executeAnalystPlan } from "../lib/analyst/engine";
type Case={question:string;fields:Array<{sourceName:string;label:string;semanticKey:string|null;dataType:string;role:string}>;metrics:Array<{key:string;name:string;fieldName:string;aggregation:string;format:string}>;expectedKind:"STANDARD"|"ATTENTION"|"FORECAST"|"ANOMALY"|"MODEL"};
const baseFields=[
 {sourceName:"month",label:"Month",semanticKey:"transaction_date",dataType:"DATE",role:"DATE"},
 {sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"},
 {sourceName:"profit",label:"Profit",semanticKey:"profit",dataType:"NUMBER",role:"METRIC"},
 {sourceName:"region",label:"Region",semanticKey:"geography",dataType:"TEXT",role:"DIMENSION"},
 {sourceName:"churned",label:"Churned",semanticKey:null,dataType:"TEXT",role:"DIMENSION"},
];
const baseMetrics=[
 {key:"revenue",name:"Revenue",fieldName:"revenue",aggregation:"sum",format:"NUMBER"},
 {key:"profit",name:"Profit",fieldName:"profit",aggregation:"sum",format:"NUMBER"},
];
const cases:Case[]=[
 {question:"What is total revenue?",fields:baseFields,metrics:baseMetrics,expectedKind:"STANDARD"},
 {question:"We're bringing in money but keeping less of it. Can you look into that?",fields:baseFields,metrics:baseMetrics,expectedKind:"ATTENTION"},
 {question:"Things feel off lately. Is there anything in the numbers I should be worried about?",fields:baseFields,metrics:baseMetrics,expectedKind:"ATTENTION"},
 {question:"Where do you think sales are heading over the next few months?",fields:baseFields,metrics:baseMetrics,expectedKind:"FORECAST"},
 {question:"That jump in takings looks weird to me. Is it outside the normal pattern?",fields:baseFields,metrics:baseMetrics,expectedKind:"ANOMALY"},
 {question:"Can you work out which customers are likely to leave us?",fields:baseFields,metrics:baseMetrics,expectedKind:"MODEL"},
];
const url=(process.env.ANALYST_MODEL_URL||"https://api.deepinfra.com/v1/openai").replace(/\/$/,""),models=(process.env.ANALYST_BENCHMARK_MODELS||"Qwen/Qwen3-32B").split(",").map(x=>x.trim()).filter(Boolean),apiKey=(process.env.DEEPINFRA_API_KEY||"").trim(),thinkingModes=[false];
if(url!=="https://api.deepinfra.com/v1/openai")throw new Error("Benchmark runtime must use the approved DeepInfra endpoint.");
if(!apiKey)throw new Error("DEEPINFRA_API_KEY is required for the live hosted-model benchmark.");
const schema={type:"object",properties:{kind:{type:"string",enum:["STANDARD","ATTENTION","FORECAST","ANOMALY","MODEL"]},reason:{type:"string"},metricId:{type:["string","null"]},targetField:{type:["string","null"]},horizon:{type:"integer",minimum:1,maximum:6}},required:["kind","reason","metricId","targetField","horizon"]};
const system=ANALYST_LANGUAGE_SYSTEM_PROMPT;

async function main(){
 for(const model of models)for(const thinking of thinkingModes){
  let passed=0,totalMs=0;
  for(const c of cases){
   const start=Date.now();
   const r=await fetch(url+"/chat/completions",{
    method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+apiKey},
    signal:AbortSignal.timeout(60000),
    body:JSON.stringify({model,stream:false,response_format:{type:"json_object"},temperature:0,max_tokens:2048,chat_template_kwargs:{enable_thinking:thinking},
      messages:[{role:"system",content:system},{role:"user",content:JSON.stringify({question:c.question,currentDate:new Date().toISOString().slice(0,10),conversationContext:[],approvedFields:c.fields,approvedMetrics:c.metrics})}]})
   });
   if(!r.ok)throw new Error(model+" runtime request failed with HTTP "+r.status);
   const body=await r.json() as {choices?:Array<{finish_reason?:string;message?:{content?:string;reasoning_content?:string}}>;usage?:{completion_tokens?:number}};
   const choice=body.choices?.[0],content=choice?.message?.content;
   let parsed:Record<string,unknown>={};
   let parseError:string|null=null;
   if(typeof content!=="string"||!content.trim())parseError="empty model content";
   else try{const value:unknown=JSON.parse(content);if(value&&typeof value==="object"&&!Array.isArray(value))parsed=value as Record<string,unknown>;else parseError="response is not a JSON object";}catch{parseError="invalid JSON";}
   const groundedMetric=parsed.metricId===null||c.metrics.some(metric=>metric.key===parsed.metricId);
   const groundedTarget=parsed.targetField===null||c.fields.some(field=>field.sourceName===parsed.targetField&&field.role!=="IGNORE"&&field.role!=="DATE");
   const expectedMetric=c.expectedKind==="FORECAST"||c.expectedKind==="ANOMALY"?parsed.metricId==="revenue":true;
   const expectedTarget=c.expectedKind==="MODEL"?parsed.targetField==="churned":true;
   const validHorizon=Number.isInteger(parsed.horizon)&&Number(parsed.horizon)>=1&&Number(parsed.horizon)<=6;
   const checks={json:parseError===null,intent:parsed.kind===c.expectedKind,reason:typeof parsed.reason==="string",approvedMetric:groundedMetric,approvedTarget:groundedTarget,expectedMetric,expectedTarget,boundedHorizon:validHorizon};
   const casePassed=Object.values(checks).every(Boolean);
   if(casePassed)passed++;
   const elapsedMs=Date.now()-start;totalMs+=elapsedMs;
   console.log(JSON.stringify({case:c.question,expectedKind:c.expectedKind,actual:{kind:parsed.kind??null,metricId:parsed.metricId??null,targetField:parsed.targetField??null,horizon:parsed.horizon??null},checks,passed:casePassed,elapsedMs,finishReason:choice?.finish_reason??null,contentLength:content?.length??0,reasoningLength:choice?.message?.reasoning_content?.length??0,completionTokens:body.usage?.completion_tokens??null,parseError}));
  }
  console.log(JSON.stringify({model,thinking,cases:cases.length,passed,accuracy:passed/cases.length,averageMs:Math.round(totalMs/cases.length),checks:["json","intent","reason","approved-vocabulary","expected-metric-or-outcome","bounded-horizon"]}));
  if(passed!==cases.length)throw new Error(model+" failed the live language benchmark.");
  const previous={nodeEnv:process.env.NODE_ENV,enabled:process.env.ANALYST_ENABLED,hosted:process.env.ANALYST_MODEL_ENABLED,model:process.env.ANALYST_MODEL,thinking:process.env.ANALYST_MODEL_THINKING};
  Object.assign(process.env,{NODE_ENV:"production",ANALYST_ENABLED:"true",ANALYST_MODEL_ENABLED:"true",ANALYST_MODEL:model,ANALYST_MODEL_THINKING:String(thinking)});
  try{
   for(const c of cases){
    const actual=await understandAnalystLanguage(c.question,c.fields,c.metrics);
    const checks={liveModel:actual.source==="local-model",intent:actual.kind===c.expectedKind,approvedMetric:actual.metricId===null||c.metrics.some(m=>m.key===actual.metricId),approvedTarget:actual.targetField===null||c.fields.some(f=>f.sourceName===actual.targetField),expectedMetric:c.expectedKind==="FORECAST"||c.expectedKind==="ANOMALY"?actual.metricId==="revenue":true,expectedTarget:c.expectedKind==="MODEL"?actual.targetField==="churned":true,boundedHorizon:Number.isInteger(actual.horizon)&&actual.horizon>=1&&actual.horizon<=6};
    console.log(JSON.stringify({productionLanguageCase:c.question,actual:{kind:actual.kind,metricId:actual.metricId,targetField:actual.targetField,horizon:actual.horizon,source:actual.source},checks,passed:Object.values(checks).every(Boolean)}));
    if(!Object.values(checks).every(Boolean))throw new Error("Production language-understanding acceptance failed.");
   }
  }finally{
   for(const [key,value] of [["NODE_ENV",previous.nodeEnv],["ANALYST_ENABLED",previous.enabled],["ANALYST_MODEL_ENABLED",previous.hosted],["ANALYST_MODEL",previous.model],["ANALYST_MODEL_THINKING",previous.thinking]] as Array<[string,string|undefined]>){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  }
  await benchmarkConversation(model,thinking);
 }
}

async function benchmarkConversation(model:string,thinking:boolean){
 const previous={nodeEnv:process.env.NODE_ENV,enabled:process.env.ANALYST_ENABLED,hosted:process.env.ANALYST_MODEL_ENABLED,model:process.env.ANALYST_MODEL,thinking:process.env.ANALYST_MODEL_THINKING};
 Object.assign(process.env,{NODE_ENV:"production",ANALYST_ENABLED:"true",ANALYST_MODEL_ENABLED:"true"});process.env.ANALYST_MODEL=model;process.env.ANALYST_MODEL_THINKING=String(thinking);
 try{
  const rows=[{month:"2025-01-10",revenue:200,profit:20,region:"West",churned:"no"},{month:"2025-01-10",revenue:300,profit:30,region:"East",churned:"no"},{month:"2025-02-10",revenue:100,profit:10,region:"West",churned:"yes"},{month:"2025-02-10",revenue:400,profit:40,region:"East",churned:"no"}];
  const prepared=analystQueryContext(baseFields.map(f=>({...f,approvedAt:new Date()})),baseMetrics,rows),context:ConversationContext={datasetVersionId:"live-benchmark-v1",turns:[]};
  const sequence=[{question:"What is our total revenue?",expected:1000},{question:"Break that down by region",expected:700},{question:"What about West?",expected:300},{question:"Now break that down by region",expected:300}];
  for(const item of sequence){const dialogue=resolveAnalystDialogue(item.question,prepared.fields,prepared.metrics,context);const runtimeMetrics:Array<{outcome:string;durationMs:number}>=[];let plannerStatus:string|null=null;const planned=await planAnalystQuestion(item.question,prepared.fields,prepared.metrics,context,metric=>runtimeMetrics.push({outcome:metric.outcome,durationMs:metric.durationMs}),status=>{plannerStatus=status;});console.log(JSON.stringify({conversationPlanningCase:item.question,source:planned.source,canAnswer:planned.plan.canAnswer,tool:planned.plan.tool,plannerStatus,runtimeMetrics,clarification:dialogue.clarification!==null}));if(planned.source!=="local-model")throw new Error("Live conversation benchmark fell back instead of using the configured model.");const plan=applyDialogueScope(planned.plan,dialogue);if(!plan.canAnswer)throw new Error("Live conversation benchmark refused a supported question.");const result=executeAnalystPlan(rows,plan,prepared.fields).result as any,value=result.value??result.values?.[0]?.value;if(value!==item.expected)throw new Error("Live conversation benchmark returned incorrect numerical scope.");context.turns.push({role:"USER",body:item.question},{role:"ASSISTANT",body:"Verified calculation.",result,intent:{analysisContext:{datasetVersionId:context.datasetVersionId,plan}}});}
  console.log(JSON.stringify({model,conversationTurns:sequence.length,passed:true,checks:["live-model","follow-up-measure","segment-filter","numerical-truth"]}));
 }finally{for(const [key,value] of [["NODE_ENV",previous.nodeEnv],["ANALYST_ENABLED",previous.enabled],["ANALYST_MODEL_ENABLED",previous.hosted],["ANALYST_MODEL",previous.model],["ANALYST_MODEL_THINKING",previous.thinking]]){if(value===undefined)delete process.env[key!];else process.env[key!]=value;}}
}
main().catch(e=>{console.error(e instanceof Error?e.message:e);process.exitCode=1});
export {};
