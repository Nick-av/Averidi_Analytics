import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { localIntelligenceConfiguration } from "../lib/analyst/intelligence";
import { productionPathContract } from "../lib/production-paths";

function env<T>(values:Record<string,string|undefined>,fn:()=>T){const before:Record<string,string|undefined>={};for(const [k,v] of Object.entries(values)){before[k]=process.env[k];if(v===undefined)delete process.env[k];else process.env[k]=v}try{return fn()}finally{for(const [k,v] of Object.entries(before)){if(v===undefined)delete process.env[k];else process.env[k]=v}}}

test("self-hosted language enhancement is optional and loopback-only",()=>{
 env({ANALYST_LOCAL_MODEL_ENABLED:"false",ANALYST_LOCAL_MODEL_URL:undefined},()=>{const c=localIntelligenceConfiguration();assert.equal(c.valid,true);assert.equal(c.enabled,false)});
 env({ANALYST_LOCAL_MODEL_ENABLED:"true",ANALYST_LOCAL_MODEL_URL:"http://127.0.0.1:11434",ANALYST_LOCAL_MODEL:"qwen3:4b"},()=>{const c=localIntelligenceConfiguration();assert.equal(c.valid,true);assert.equal(c.enabled,true);assert.equal(c.model,"qwen3:4b")});
 env({ANALYST_LOCAL_MODEL_ENABLED:"true",ANALYST_LOCAL_MODEL_URL:"https://example.com"},()=>{assert.equal(localIntelligenceConfiguration().valid,false)});
});

test("production path contract requires durable absolute separated protected paths",()=>{
 env({NODE_ENV:"production",DATABASE_URL:"file:./dev.db",UPLOAD_ROOT:"./storage/uploads",BACKUP_ROOT:"./storage/backups"},()=>assert.equal(productionPathContract().ready,false))
});

test("production readiness includes configured Analyst intelligence health",()=>{
 const runtime=readFileSync("lib/runtime-readiness.ts","utf8");
 assert.match(runtime,/localIntelligenceHealth/);
 assert.match(runtime,/analystIntelligence/);
});

test("development preflight is explicit and does not require Stripe to exercise local Analyst intelligence",()=>{
 const script=readFileSync("scripts/analyst-development-preflight.ts","utf8");
 assert.match(script,/ANALYST_ENABLED/);
 assert.match(script,/localIntelligenceHealth/);
 assert.doesNotMatch(script,/STRIPE_SECRET_KEY|STRIPE_ANALYST_PRICE_ID|RESEND_API_KEY/);
 const pkg=JSON.parse(readFileSync("package.json","utf8"));
 assert.equal(pkg.scripts["analyst:dev:preflight"],"tsx scripts/analyst-development-preflight.ts");
});

test("production preflight still verifies durable runtime and external commercial providers",()=>{
 const script=readFileSync("scripts/production-preflight.ts","utf8");
 assert.match(script,/productionReadiness/);assert.match(script,/runtimeReadiness/);assert.match(script,/verifyExternalIntegrations/);
});

test("production operations no longer claim OpenAI is an Analyst dependency",()=>{
 const docs=readFileSync("docs/production-operations.md","utf8");
 assert.doesNotMatch(docs,/configured OpenAI Analyst model|OpenAI API key/);
 assert.match(docs,/self-hosted language enhancement/);
});
