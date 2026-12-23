import test from "node:test";
import assert from "node:assert/strict";
import { analystQueryContext } from "../lib/analyst/query-context";
import { deterministicPlan, deterministicInterpretation, interpretAnalystResult, planAnalystQuestion, validatePlan, localIntelligenceHealth, type ConversationContext } from "../lib/analyst/intelligence";
import { resolveAnalystDialogue, applyDialogueScope, capabilityAnswer, clarificationAnswer } from "../lib/analyst/dialogue";
import { executeAnalystPlan } from "../lib/analyst/engine";
import { exploreDataset } from "../lib/analyst/conversation-analysis";
import { understandAnalystQuestion } from "../lib/analyst/question-understanding";
import { buildInvestigationPlan } from "../lib/analyst/investigation-planner";
import { executeAdaptiveInvestigation } from "../lib/analyst/adaptive-investigation";
import { requestLocalAnalyst, analystRuntimeState } from "../lib/analyst/local-runtime";
import { buildEvidenceLedger } from "../lib/analyst/evidence";

const date=new Date(),physical=[{sourceName:"revenue",label:"Revenue",semanticKey:"revenue",role:"METRIC",dataType:"NUMBER",approvedAt:date},{sourceName:"cost",label:"Cost",semanticKey:"cost",role:"METRIC",dataType:"NUMBER",approvedAt:date},{sourceName:"region",label:"Region",semanticKey:null,role:"DIMENSION",dataType:"STRING",approvedAt:date},{sourceName:"product",label:"Product",semanticKey:null,role:"DIMENSION",dataType:"STRING",approvedAt:date},{sourceName:"date",label:"Date",semanticKey:"transaction_date",role:"DATE",dataType:"DATE",approvedAt:date}];
const metrics=[{key:"revenue",name:"Revenue",fieldName:"revenue",aggregation:"sum",format:"NUMBER"},{key:"cost",name:"Cost",fieldName:"cost",aggregation:"sum",format:"NUMBER"}];
const rows=[{revenue:200,cost:80,region:"West",product:"A",date:"2025-01-10"},{revenue:300,cost:100,region:"East",product:"B",date:"2025-01-10"},{revenue:100,cost:50,region:"West",product:"A",date:"2025-02-10"},{revenue:400,cost:200,region:"East",product:"B",date:"2025-02-10"}];
const fields=analystQueryContext(physical,metrics,rows).fields;
function conversation(){const context:ConversationContext={datasetVersionId:"V1",turns:[]};return{context,ask(question:string){const dialogue=resolveAnalystDialogue(question,fields,metrics,context),plan=applyDialogueScope(deterministicPlan(dialogue.question,fields,metrics,context),dialogue);assert.equal(plan.canAnswer,true,plan.reason);const executed=executeAnalystPlan(rows,plan,fields);context.turns.push({role:"USER",body:question},{role:"ASSISTANT",body:deterministicInterpretation(executed.result,executed.limitations),result:executed.result,intent:{analysisContext:{datasetVersionId:"V1",plan}}});return {plan,result:executed.result as any,dialogue};}};}

test("customer conversation retains measure through a breakdown, segment change and another breakdown",()=>{
 const c=conversation();assert.equal(c.ask("What is our total revenue?").result.value,1000);
 assert.equal(c.ask("Break that down by region").result.values.find((x:any)=>x.group==="West").value,300);
 assert.equal(c.ask("What about West?").result.value,300);
 const p=c.ask("Now break that down by product");assert.equal(p.result.values.length,1);assert.equal(p.result.values[0].value,300);
 assert.equal(c.ask("What about East?").result.value,700);
});
test("comparison follow-up preserves both periods and recalculates the selected segment",()=>{
 const c=conversation();const initial=c.ask("Compare revenue from 2025-01-01 to 2025-01-31 versus 2025-02-01 to 2025-02-28");assert.equal(initial.result.periodB.value,500);
 const west=c.ask("What about West?");assert.equal(west.result.periodA.value,200);assert.equal(west.result.periodB.value,100);assert.equal(west.result.percentChange,-50);
 const product=c.ask("Break that down by product");assert.equal(product.result.values[0].value,100);
});
test("explanation follows the previous governed result rather than calculating a new total",()=>{
 const c=conversation();c.ask("Total revenue for West");const resolved=resolveAnalystDialogue("What does that mean?",fields,metrics,c.context);assert.equal(resolved.action,"EXPLAIN");assert.equal((resolved.previousResult as any).value,300);
});
test("memory cannot carry findings or filters into a changed dataset version",()=>{
 const c=conversation();c.ask("Total revenue for West");c.context.datasetVersionId="V2";const resolved=resolveAnalystDialogue("What about East?",fields,metrics,c.context);assert.ok(resolved.clarification);assert.equal(resolved.inheritedPlan,null);
});
test("unknown follow-up concept asks a clarification instead of silently reusing revenue",()=>{
 const c=conversation();c.ask("Total revenue");assert.ok(resolveAnalystDialogue("What about profit?",fields,metrics,c.context).clarification);
 assert.equal(deterministicPlan("Total revenue for Atlantis",fields,metrics).canAnswer,false);
});
test("a new independent question does not accidentally retain the previous segment",()=>{
 const c=conversation();c.ask("Total revenue for West");assert.equal(c.ask("What is total cost?").result.value,430);
});
test("a clarification answer completes the pending breakdown question",()=>{
 const context:ConversationContext={datasetVersionId:"V1",turns:[{role:"ASSISTANT",body:"Which measure?",intent:{pendingQuestion:"Show a breakdown by region",pendingDatasetVersionId:"V1"},result:{clarification:true}}]};
 const resolved=resolveAnalystDialogue("Revenue",fields,metrics,context),plan=deterministicPlan(resolved.question,fields,metrics);assert.equal(plan.tool,"group_by");assert.equal((executeAnalystPlan(rows,plan,fields).result as any).values.length,2);
});
test("business aliases and ordinary framing work without dropping unknown segment safeguards",()=>{
 for(const question of ["What is our turnover?","Show me sales for me","How much revenue did we bring in?","Total revenue in this dataset"]){const plan=deterministicPlan(question,fields,metrics);assert.equal(plan.canAnswer,true,question+": "+plan.reason);assert.equal((executeAnalystPlan(rows,plan,fields).result as any).value,1000);}
 assert.equal(deterministicPlan("Show sales for Atlantis",fields,metrics).canAnswer,false);
});
test("broad exploration produces actual values and capability help names available measures",()=>{
 const overview=exploreDataset(rows,fields,metrics);assert.match(overview.answer,/1,000/);assert.match(overview.answer,/430/);assert.equal(overview.result.findings.length,2);
 assert.equal(resolveAnalystDialogue("Hello",fields,metrics).action,"CAPABILITIES");assert.match(capabilityAnswer(fields,metrics),/Revenue, Cost/);assert.match(clarificationAnswer("Please name the measure.",fields,metrics),/Revenue, Cost/);
});
test("clarifications and conversation help are not mislabeled as verified calculations",()=>{
 for(const tool of ["clarification","capabilities","explanation"]){const ledger=buildEvidenceLedger({primaryTool:tool,primaryResult:{clarification:tool==="clarification",reason:"Which measure?"}});assert.equal(ledger.counts.CALCULATION,0);}
});
test("a multi-measure overview clears the previous active measure until the user chooses one",()=>{
 const c=conversation();c.ask("Total revenue for West");c.context.turns.push({role:"ASSISTANT",body:"Revenue and cost overview.",intent:{contextReset:true,analysisContext:null}});assert.ok(resolveAnalystDialogue("Why?",fields,metrics,c.context).clarification);
});
test("why follow-up investigates the same filtered comparison with measured contributions within six calls",async()=>{
 const old=process.env.ANALYST_LOCAL_MODEL_ENABLED;process.env.ANALYST_LOCAL_MODEL_ENABLED="false";
 try{const c=conversation();c.ask("Compare revenue from 2025-01-01 to 2025-01-31 versus 2025-02-01 to 2025-02-28 for West");const dialogue=resolveAnalystDialogue("Why?",fields,metrics,c.context);const language={kind:"STANDARD" as const,metricId:null,targetField:null,horizon:3,reason:"",source:"deterministic" as const,model:"test"};const understanding=await understandAnalystQuestion(dialogue.question,language,fields,metrics,c.context),plan=buildInvestigationPlan(dialogue.question,understanding,fields,metrics,c.context,rows);plan.steps=plan.steps.map(s=>({...s,plan:applyDialogueScope(s.plan,dialogue)}));const result=await executeAdaptiveInvestigation(rows,plan,fields,understanding.requiredEvidence);assert.ok(result.steps.length<=6);const comparison=result.steps.find(s=>s.tool==="compare_periods")?.result as any;assert.equal(comparison.periodB.value,100);assert.ok(result.steps.some(s=>s.tool==="drivers"));assert.match(result.limitations.join(" "),/not causal|causal claims/i);}finally{if(old===undefined)delete process.env.ANALYST_LOCAL_MODEL_ENABLED;else process.env.ANALYST_LOCAL_MODEL_ENABLED=old;}
});
test("local runtime reports outages and avoids repeated failed requests; bounded requests disable reasoning chatter",async()=>{
 const original=globalThis.fetch;let calls=0;const config={enabled:true,url:"http://127.0.0.1:11434",model:"conversation-test"};
 try{globalThis.fetch=async (_input,init)=>{calls++;const payload=JSON.parse(String(init?.body));assert.equal(payload.think,false);assert.equal(payload.options.num_predict,2048);assert.equal(payload.options.num_ctx,8192);return new Response("",{status:503});};assert.equal(await requestLocalAnalyst(config,{messages:[]}),null);assert.equal(await requestLocalAnalyst(config,{messages:[]}),null);assert.equal(calls,1);assert.equal(analystRuntimeState().status,"UNAVAILABLE");
 const reported:any[]=[];globalThis.fetch=async(_input,init)=>{const payload=JSON.parse(String(init?.body));assert.equal(payload.options.num_predict,32);return new Response(JSON.stringify({message:{content:'{"ok":true}'},prompt_eval_count:123,eval_count:7}));};assert.equal(await requestLocalAnalyst({...config,model:"recovered-test"},{options:{num_predict:32},messages:[]},metric=>reported.push(metric)),'{"ok":true}');assert.equal(analystRuntimeState().status,"READY");assert.deepEqual(reported,[{durationMs:reported[0].durationMs,promptTokens:123,completionTokens:7,outcome:"READY"}]);assert.ok(reported[0].durationMs>=0);
 }finally{globalThis.fetch=original;}
});
test("local model prompts compact old turns and cap field examples while retaining recent context",async()=>{
 const original=globalThis.fetch;let captured:any;const turns=Array.from({length:12},(_,index)=>({role:"ASSISTANT",body:"detail ".repeat(300),intent:{analysisContext:{datasetVersionId:"v1",plan:{metricField:"revenue"}}},result:{tool:"group_by",values:Array.from({length:30},(_,i)=>({group:"g"+i,value:i}))}}));
 try{globalThis.fetch=async(_input,init)=>{captured=JSON.parse(String(init?.body));return new Response(JSON.stringify({message:{content:'{"ok":true}'},prompt_eval_count:20,eval_count:3}));};const content=JSON.stringify({question:"continue",conversationContext:turns,workingMemory:[],approvedFields:[{sourceName:"region",observedValues:Array.from({length:40},(_,i)=>"region"+i)}],approvedMetrics:[]});await requestLocalAnalyst({enabled:true,url:"http://127.0.0.1:11434",model:"compact-test"},{messages:[{role:"user",content}]});const sent=JSON.parse(captured.messages[0].content);assert.equal(sent.conversationContext.length,8);assert.ok(sent.conversationContext.every((turn:any)=>turn.body.length<=700));assert.ok(sent.conversationContext.every((turn:any)=>turn.result.values.length<=8));assert.equal(sent.approvedFields[0].observedValues.length,12);
 }finally{globalThis.fetch=original;}
});
test("oversized local-model input falls back without sending customer content",async()=>{
 const original=globalThis.fetch,previous=process.env.ANALYST_LOCAL_MODEL_MAX_INPUT_CHARS;let calls=0;process.env.ANALYST_LOCAL_MODEL_MAX_INPUT_CHARS="4000";
 try{globalThis.fetch=async()=>{calls++;return new Response("{}");};const reported:any[]=[];const result=await requestLocalAnalyst({enabled:true,url:"http://127.0.0.1:11434",model:"oversized-test"},{messages:[{role:"user",content:JSON.stringify({question:"x".repeat(5000)})}]},metric=>reported.push(metric));assert.equal(result,null);assert.equal(calls,0);assert.equal(reported[0].outcome,"INPUT_LIMIT");assert.equal(analystRuntimeState().status,"UNAVAILABLE");}finally{globalThis.fetch=original;if(previous===undefined)delete process.env.ANALYST_LOCAL_MODEL_MAX_INPUT_CHARS;else process.env.ANALYST_LOCAL_MODEL_MAX_INPUT_CHARS=previous;}
});
test("complex-request thinking is opt-in and cannot be enabled by a prompt alone",async()=>{
 const original=globalThis.fetch,previous=process.env.ANALYST_LOCAL_MODEL_THINKING;const observed:boolean[]=[];process.env.ANALYST_LOCAL_MODEL_THINKING="false";
 try{globalThis.fetch=async(_input,init)=>{observed.push(JSON.parse(String(init?.body)).think);return new Response(JSON.stringify({message:{content:'{"ok":true}'}}));};const config={enabled:true,url:"http://127.0.0.1:11434",model:"thinking-gate-test"};await requestLocalAnalyst(config,{think:true,messages:[]});process.env.ANALYST_LOCAL_MODEL_THINKING="true";await requestLocalAnalyst(config,{think:true,messages:[]});assert.deepEqual(observed,[false,true]);
 }finally{globalThis.fetch=original;if(previous===undefined)delete process.env.ANALYST_LOCAL_MODEL_THINKING;else process.env.ANALYST_LOCAL_MODEL_THINKING=previous;}
});
test("local-model readiness requires an installed model and a valid structured response",async()=>{
 const original=globalThis.fetch,previous={enabled:process.env.ANALYST_LOCAL_MODEL_ENABLED,url:process.env.ANALYST_LOCAL_MODEL_URL,model:process.env.ANALYST_LOCAL_MODEL};let calls=0;process.env.ANALYST_LOCAL_MODEL_ENABLED="true";process.env.ANALYST_LOCAL_MODEL_URL="http://127.0.0.1:11434";process.env.ANALYST_LOCAL_MODEL="readiness-test";
 try{globalThis.fetch=async(input,init)=>{calls++;if(String(input).endsWith("/api/tags"))return new Response(JSON.stringify({models:[{name:"readiness-test:latest"}]}));const payload=JSON.parse(String(init?.body));assert.ok(payload.format);assert.equal(payload.options.num_predict,32);return new Response(JSON.stringify({message:{content:'{"ready":true}'},prompt_eval_count:10,eval_count:2}));};const result=await localIntelligenceHealth();assert.deepEqual(result,{ok:true,detail:"Self-hosted runtime, configured model and structured responses are ready."});assert.equal(calls,2);await localIntelligenceHealth();assert.equal(calls,2);
 }finally{globalThis.fetch=original;for(const [key,value] of Object.entries({ANALYST_LOCAL_MODEL_ENABLED:previous.enabled,ANALYST_LOCAL_MODEL_URL:previous.url,ANALYST_LOCAL_MODEL:previous.model})){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
test("an overly conservative model refusal cannot block an independently grounded calculation",async()=>{
 const original=globalThis.fetch,oldEnabled=process.env.ANALYST_ENABLED,oldLocal=process.env.ANALYST_LOCAL_MODEL_ENABLED,oldModel=process.env.ANALYST_LOCAL_MODEL;
 process.env.ANALYST_ENABLED="true";process.env.ANALYST_LOCAL_MODEL_ENABLED="true";process.env.ANALYST_LOCAL_MODEL="refusal-test";
 try{const refusal={...deterministicPlan("Total revenue",fields,metrics),canAnswer:false,reason:"Cannot understand."};globalThis.fetch=async()=>new Response(JSON.stringify({message:{content:JSON.stringify(refusal)}}));const planned=await planAnalystQuestion("Total revenue for West",fields,metrics);assert.equal(planned.plan.canAnswer,true);assert.equal((executeAnalystPlan(rows,planned.plan,fields).result as any).value,300);}finally{globalThis.fetch=original;for(const [key,value] of [["ANALYST_ENABLED",oldEnabled],["ANALYST_LOCAL_MODEL_ENABLED",oldLocal],["ANALYST_LOCAL_MODEL",oldModel]]){if(value===undefined)delete process.env[key!];else process.env[key!]=value;}}
});
test("model plans cannot filter a dimension to a value absent from the approved dataset",()=>{
 const plan={canAnswer:true,reason:"",tool:"aggregate",metricField:"revenue",dimensionField:null,dateField:null,aggregation:"sum",periodAStart:null,periodAEnd:null,periodBStart:null,periodBEnd:null,limit:10,filters:[{field:"region",operator:"eq",value:"Mars"}]};
 assert.equal(validatePlan(plan,fields),null);
});
test("model explanations add plain language while keeping figures and limitations deterministic",async()=>{
 const original=globalThis.fetch,previous={enabled:process.env.ANALYST_LOCAL_MODEL_ENABLED,model:process.env.ANALYST_LOCAL_MODEL};process.env.ANALYST_LOCAL_MODEL_ENABLED="true";process.env.ANALYST_LOCAL_MODEL="narrative-test";
 try{globalThis.fetch=async(_input,init)=>{const payload=JSON.parse(String(init?.body));assert.equal(payload.options.num_predict,128);assert.match(payload.messages[1].content,/verifiedInterpretation/);return new Response(JSON.stringify({message:{content:JSON.stringify({explanation:"This sums the selected revenue values across the matching records."})},prompt_eval_count:50,eval_count:15}));};const answer=await interpretAnalystResult("What is our revenue?",{tool:"aggregate",aggregation:"sum",metricLabel:"revenue",value:1000,rowsConsidered:4},["Prepared rows only."],fields);assert.match(answer.text,/This sums the selected revenue values/);assert.match(answer.text,/1,000/);assert.match(answer.text,/Prepared rows only/);assert.match(answer.model,/verified-interpreter/);
 }finally{globalThis.fetch=original;if(previous.enabled===undefined)delete process.env.ANALYST_LOCAL_MODEL_ENABLED;else process.env.ANALYST_LOCAL_MODEL_ENABLED=previous.enabled;if(previous.model===undefined)delete process.env.ANALYST_LOCAL_MODEL;else process.env.ANALYST_LOCAL_MODEL=previous.model;}
});
test("unsafe model-generated figures and causal claims use the verified deterministic explanation",async()=>{
 const original=globalThis.fetch,previous={enabled:process.env.ANALYST_LOCAL_MODEL_ENABLED,model:process.env.ANALYST_LOCAL_MODEL};process.env.ANALYST_LOCAL_MODEL_ENABLED="true";process.env.ANALYST_LOCAL_MODEL="unsafe-narrative-test";
 try{globalThis.fetch=async()=>new Response(JSON.stringify({message:{content:JSON.stringify({explanation:"Revenue rose by 20% because East improved."})}}));const answer=await interpretAnalystResult("Why did revenue change?",{tool:"aggregate",aggregation:"sum",metricLabel:"revenue",value:1000,rowsConsidered:4},[],fields);assert.equal(answer.model,"averidi-deterministic-interpreter-v1");assert.match(answer.text,/1,000/);assert.doesNotMatch(answer.text,/20%|because East/i);
 }finally{globalThis.fetch=original;if(previous.enabled===undefined)delete process.env.ANALYST_LOCAL_MODEL_ENABLED;else process.env.ANALYST_LOCAL_MODEL_ENABLED=previous.enabled;if(previous.model===undefined)delete process.env.ANALYST_LOCAL_MODEL;else process.env.ANALYST_LOCAL_MODEL=previous.model;}
});
test("model-guided investigation sees baseline values and may select only approved candidate IDs",async()=>{
 const original=globalThis.fetch,old=process.env.ANALYST_LOCAL_MODEL_ENABLED,oldModel=process.env.ANALYST_LOCAL_MODEL;process.env.ANALYST_LOCAL_MODEL_ENABLED="true";process.env.ANALYST_LOCAL_MODEL="adaptive-test";
 const question="Why did revenue change from 2025-01-01 to 2025-01-31 versus 2025-02-01 to 2025-02-28?",understanding={objective:"EXPLAIN_CHANGE" as const,question,resolvedQuestion:question,metricKeys:["revenue"],fieldNames:[],subquestions:[question],requiredEvidence:["PERIOD_COMPARISON" as const,"DRIVERS" as const],ambiguity:{needsClarification:false,reason:null},source:"deterministic" as const,model:"test"},plan=buildInvestigationPlan(question,understanding,fields,metrics,undefined,rows);
 try{globalThis.fetch=async(_input,init)=>{const payload=JSON.parse(String(init?.body)),input=JSON.parse(payload.messages[1].content);assert.equal(input.baseline[0].result.periodB.value,500);const driver=input.candidates.find((c:any)=>c.tool==="drivers");return new Response(JSON.stringify({message:{content:JSON.stringify({stepIds:[driver.id]})}}));};const outcome=await executeAdaptiveInvestigation(rows,plan,fields,understanding.requiredEvidence);assert.equal(outcome.steps[1].tool,"drivers");assert.ok(outcome.steps.length<=6);
 process.env.ANALYST_LOCAL_MODEL="invalid-adaptive-test";globalThis.fetch=async()=>new Response(JSON.stringify({message:{content:'{"stepIds":["invented-tool"]}'}}));const bounded=await executeAdaptiveInvestigation(rows,plan,fields,understanding.requiredEvidence);assert.ok(bounded.steps.length<=6);assert.ok(bounded.steps.every(s=>s.id!=="invented-tool"));assert.equal(analystRuntimeState().status,"UNAVAILABLE");}finally{globalThis.fetch=original;if(old===undefined)delete process.env.ANALYST_LOCAL_MODEL_ENABLED;else process.env.ANALYST_LOCAL_MODEL_ENABLED=old;if(oldModel===undefined)delete process.env.ANALYST_LOCAL_MODEL;else process.env.ANALYST_LOCAL_MODEL=oldModel;}
});

test("hosted DeepInfra requests respect the thinking-mode gate",async()=>{
 const originalFetch=globalThis.fetch;
 const previous=process.env.ANALYST_MODEL_THINKING;
 const requests:any[]=[];
 const config={enabled:true,url:"https://api.deepinfra.com/v1/openai",model:"hosted-thinking-test",apiKey:"test-key"};
 process.env.ANALYST_MODEL_THINKING="false";
 try{
  globalThis.fetch=async(input,init)=>{
   assert.equal(String(input),"https://api.deepinfra.com/v1/openai/chat/completions");
   assert.equal(new Headers(init?.headers).get("authorization"),"Bearer test-key");
   requests.push(JSON.parse(String(init?.body)));
   return new Response(JSON.stringify({choices:[{message:{content:'{"ok":true}'}}],usage:{prompt_tokens:12,completion_tokens:7}}),{status:200});
  };
  const payload={think:true,format:{type:"object"},options:{num_predict:128},messages:[{role:"user",content:"Test"}]};
  assert.equal(await requestLocalAnalyst(config,payload),'{"ok":true}');
  process.env.ANALYST_MODEL_THINKING="true";
  assert.equal(await requestLocalAnalyst(config,payload),'{"ok":true}');
  assert.deepEqual(requests.map(request=>request.chat_template_kwargs),[
   {enable_thinking:false},
   {enable_thinking:true}
  ]);
  assert.ok(requests.every(request=>request.response_format?.type==="json_object"));
  assert.ok(requests.every(request=>request.max_tokens===128));
 }finally{
  globalThis.fetch=originalFetch;
  if(previous===undefined)delete process.env.ANALYST_MODEL_THINKING;
  else process.env.ANALYST_MODEL_THINKING=previous;
 }
});


test("model planning corrects an explicit breakdown with a grounded dimension",async()=>{
 const previous={
  nodeEnv:process.env.NODE_ENV,
  enabled:process.env.ANALYST_ENABLED,
  modelEnabled:process.env.ANALYST_MODEL_ENABLED,
  apiKey:process.env.DEEPINFRA_API_KEY
 };
 const originalFetch=globalThis.fetch;
 try{
  Object.assign(process.env,{
   NODE_ENV:"production",
   ANALYST_ENABLED:"true",
   ANALYST_MODEL_ENABLED:"true",
   DEEPINFRA_API_KEY:"test-key"
  });
  globalThis.fetch=async()=>new Response(JSON.stringify({
   choices:[{message:{content:JSON.stringify({
    canAnswer:true,reason:"Revenue analysis",tool:"aggregate",
    metricField:"revenue",dimensionField:null,dateField:null,
    aggregation:"sum",periodAStart:null,periodAEnd:null,
    periodBStart:null,periodBEnd:null,limit:10
   })}}]
  }),{status:200});
  const planned=await planAnalystQuestion("Break revenue down by region",fields,metrics);
  assert.equal(planned.plan.canAnswer,true);
  assert.equal(planned.plan.tool,"group_by");
  assert.equal(planned.plan.metricField,"revenue");
  assert.equal(planned.plan.dimensionField,"region");
  const result=executeAnalystPlan(rows,planned.plan,fields).result as any;
  assert.equal(result.values.find((x:any)=>x.group==="West").value,300);
  assert.equal(result.values.find((x:any)=>x.group==="East").value,700);
 }finally{
  globalThis.fetch=originalFetch;
  for(const [key,value] of Object.entries({
   NODE_ENV:previous.nodeEnv,
   ANALYST_ENABLED:previous.enabled,
   ANALYST_MODEL_ENABLED:previous.modelEnabled,
   DEEPINFRA_API_KEY:previous.apiKey
  })){
   if(value===undefined)delete process.env[key];
   else process.env[key]=value;
  }
 }
});
