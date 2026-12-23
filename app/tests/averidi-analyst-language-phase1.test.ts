import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { understandAnalystLanguage } from "../lib/analyst/intelligence";

const fields=[{sourceName:"month",label:"Month",semanticKey:"transaction_date",dataType:"DATE",role:"DATE"},{sourceName:"revenue",label:"Revenue",semanticKey:"revenue",dataType:"NUMBER",role:"METRIC"},{sourceName:"churned",label:"Churned",semanticKey:null,dataType:"TEXT",role:"DIMENSION"}];
const metrics=[{key:"revenue",name:"Revenue",fieldName:"revenue",aggregation:"sum",format:"NUMBER"}];

test("Phase 1 makes self-hosted language understanding first-class without paid AI",()=>{const source=readFileSync("lib/analyst/intelligence.ts","utf8");assert.match(source,/ANALYST_LOCAL_MODEL_ENABLED!==\"false\"/);assert.match(source,/understandAnalystLanguage/);assert.match(source,/ordinary business language and paraphrases/);assert.doesNotMatch(source,/OPENAI_API_KEY|api\\.openai\\.com|ANTHROPIC_API_KEY|GEMINI_API_KEY/i)});

test("conversation routing uses governed language understanding",()=>{const route=readFileSync("app/api/analyst/conversations/[id]/messages/route.ts","utf8");assert.match(route,/await understandAnalystLanguage/);assert.match(route,/language\.kind==="ATTENTION"/);assert.equal(route.includes("const attentionIntent=/\\b(what matters"),false)});

test("explicit degraded mode retains conservative deterministic routing",async()=>{const a=process.env.ANALYST_ENABLED,b=process.env.ANALYST_LOCAL_MODEL_ENABLED;process.env.ANALYST_ENABLED="true";process.env.ANALYST_LOCAL_MODEL_ENABLED="false";try{const result=await understandAnalystLanguage("What should I focus on?",fields,metrics);assert.equal(result.kind,"ATTENTION");assert.equal(result.source,"deterministic")}finally{if(a===undefined)delete process.env.ANALYST_ENABLED;else process.env.ANALYST_ENABLED=a;if(b===undefined)delete process.env.ANALYST_LOCAL_MODEL_ENABLED;else process.env.ANALYST_LOCAL_MODEL_ENABLED=b}});

test("Phase 1 benchmark includes ordinary paraphrased business language",()=>{const source=readFileSync("scripts/analyst-local-model-benchmark.ts","utf8");for(const phrase of ["feel off lately","numbers I should be worried about","sales are heading","looks weird to me","likely to leave us","keeping less of it"])assert.ok(source.includes(phrase))});
