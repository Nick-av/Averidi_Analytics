type RuntimeState={key:string;retryAt:number;status:"READY"|"UNAVAILABLE"|"DISABLED";reason:string};
export type LocalRequestMetric={durationMs:number;promptTokens:number|null;completionTokens:number|null;outcome:"READY"|"UNAVAILABLE"|"DISABLED"|"BACKOFF"|"INPUT_LIMIT"};
export type LocalRequestObserver=(metric:LocalRequestMetric)=>void;
let state:RuntimeState|null=null;
export function analystRuntimeState(){return state?{status:state.status,reason:state.reason}:{status:"UNKNOWN",reason:"Conversational understanding has not been checked yet."};}
function boundedInteger(name:string,fallback:number,min:number,max:number){const value=Number(process.env[name]||fallback);return Number.isFinite(value)?Math.max(min,Math.min(max,Math.trunc(value))):fallback;}
function compactObject(value:unknown,depth=0):unknown{
 if(depth>5)return undefined;
 if(typeof value==="string")return value.slice(0,500);
 if(Array.isArray(value))return value.slice(-8).map(item=>compactObject(item,depth+1)).filter(item=>item!==undefined);
 if(!value||typeof value!=="object")return value;
 const source=value as Record<string,unknown>,result:Record<string,unknown>={};
 for(const [key,item] of Object.entries(source).slice(0,32)){if(["rawRows","rows","records"].includes(key))continue;result[key]=compactObject(item,depth+1)}
 return result;
}
function boundPayload(payload:Record<string,unknown>,maxChars:number){
 const candidate=structuredClone(payload) as Record<string,any>;
 for(const message of Array.isArray(candidate.messages)?candidate.messages:[]){
  if(typeof message.content!=="string")continue;
  try{
   const input=JSON.parse(message.content);if(!input||typeof input!=="object"||Array.isArray(input))continue;
   if(Array.isArray(input.conversationContext))input.conversationContext=input.conversationContext.slice(-8).map((turn:Record<string,unknown>)=>({...turn,body:typeof turn.body==="string"?turn.body.slice(-700):turn.body,intent:compactObject(turn.intent),result:compactObject(turn.result),limitations:compactObject(turn.limitations)}));
   if(Array.isArray(input.workingMemory))input.workingMemory=input.workingMemory.slice(-8).map((item:unknown)=>compactObject(item));
   if(Array.isArray(input.approvedFields))input.approvedFields=input.approvedFields.map((field:Record<string,unknown>)=>({...field,observedValues:Array.isArray(field.observedValues)?field.observedValues.slice(0,12):field.observedValues}));
   if(Array.isArray(input.candidates))input.candidates=input.candidates.slice(0,40);
   message.content=JSON.stringify(input);
  }catch{/* Keep non-JSON user content intact. */}
 }
 const text=JSON.stringify(candidate);
 return text.length<=maxChars?candidate:null;
}
export async function requestLocalAnalyst(config:{enabled:boolean;url:string;model:string;apiKey?:string},payload:Record<string,unknown>,observe?:LocalRequestObserver):Promise<string|null>{
 const key=config.url+"/"+config.model;
 const started=Date.now(),report=(metric:Omit<LocalRequestMetric,"durationMs">)=>observe?.({...metric,durationMs:Date.now()-started});
 if(!config.enabled){state={key,retryAt:0,status:"DISABLED",reason:"Conversational understanding is disabled. Saved context and supported calculations remain available."};report({promptTokens:null,completionTokens:null,outcome:"DISABLED"});return null;}
 if(state?.key===key&&state.retryAt>Date.now()){report({promptTokens:null,completionTokens:null,outcome:"BACKOFF"});return null;}
 const maxInputChars=boundedInteger(config.apiKey?"ANALYST_MODEL_MAX_INPUT_CHARS":"ANALYST_LOCAL_MODEL_MAX_INPUT_CHARS",24000,4000,96000),bounded=boundPayload(payload,maxInputChars);
 if(!bounded){state={key,retryAt:Date.now()+10000,status:"UNAVAILABLE",reason:"The question context exceeds the configured model input budget. Reduce the dataset context or increase the bounded input setting."};report({promptTokens:null,completionTokens:null,outcome:"INPUT_LIMIT"});return null;}
 const timeout=boundedInteger(config.apiKey?"ANALYST_MODEL_TIMEOUT_MS":"ANALYST_LOCAL_MODEL_TIMEOUT_MS",30000,1000,60000),requestedOutput=Number((bounded.options as Record<string,unknown>|undefined)?.num_predict),maxTokens=Number.isFinite(requestedOutput)?Math.max(16,Math.min(4096,Math.trunc(requestedOutput))):2048;
 const messages=Array.isArray(bounded.messages)?bounded.messages:[],responseFormat=bounded.format?{type:"json_object"}:undefined;
 try{
  let answer:string|undefined,promptTokens:number|null=null,completionTokens:number|null=null;
  if(config.apiKey){
   const response=await fetch(config.url+"/chat/completions",{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+config.apiKey},signal:AbortSignal.timeout(timeout),body:JSON.stringify({model:config.model,messages,stream:false,temperature:0,max_tokens:maxTokens,chat_template_kwargs:{enable_thinking:bounded.think===true&&process.env.ANALYST_MODEL_THINKING==="true"},...(responseFormat?{response_format:responseFormat}:{})})});
   if(!response.ok)throw new Error("Runtime unavailable");
   const body=await response.json() as {choices?:Array<{message?:{content?:string}}>;usage?:{prompt_tokens?:number;completion_tokens?:number}};
   answer=body.choices?.[0]?.message?.content;promptTokens=Number.isInteger(body.usage?.prompt_tokens)?body.usage!.prompt_tokens!:null;completionTokens=Number.isInteger(body.usage?.completion_tokens)?body.usage!.completion_tokens!:null;
  }else{
   const contextTokens=boundedInteger("ANALYST_LOCAL_MODEL_CONTEXT_TOKENS",8192,2048,32768);
   const response=await fetch(config.url+"/api/chat",{method:"POST",headers:{"content-type":"application/json"},signal:AbortSignal.timeout(timeout),body:JSON.stringify({...bounded,model:config.model,stream:false,think:bounded.think===true&&process.env.ANALYST_LOCAL_MODEL_THINKING==="true",keep_alive:"5m",options:{...(bounded.options as Record<string,unknown>|undefined),temperature:0,num_predict:maxTokens,num_ctx:contextTokens}})});
   if(!response.ok)throw new Error("Runtime unavailable");
   const body=await response.json() as {message?:{content?:string};prompt_eval_count?:number;eval_count?:number};
   answer=body.message?.content;promptTokens=Number.isInteger(body.prompt_eval_count)?body.prompt_eval_count!:null;completionTokens=Number.isInteger(body.eval_count)?body.eval_count!:null;
  }
  if(!answer)throw new Error("Runtime returned no answer");
  state={key,retryAt:0,status:"READY",reason:"Conversational understanding is available."};report({promptTokens,completionTokens,outcome:"READY"});return answer;
 }catch{
  // Do not log requests, model output, API credentials or customer data. Avoid repeating
  // slow provider failures for every language/decomposition/planning stage of one turn.
  state={key,retryAt:Date.now()+30000,status:"UNAVAILABLE",reason:"Conversational understanding is temporarily unavailable. Saved context and supported calculations remain available."};report({promptTokens:null,completionTokens:null,outcome:"UNAVAILABLE"});return null;
 }
}
export function markLocalAnalystInvalid(){state={...(state||{key:"invalid",retryAt:0}),status:"UNAVAILABLE",retryAt:Date.now()+10000,reason:"Conversational understanding returned an unusable response. Saved context and supported calculations remain available."};}
