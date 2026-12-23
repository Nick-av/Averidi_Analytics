import "./next-test-runtime";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash,createHmac,randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { createRequestStoreForAPI } from "next/dist/server/async-storage/request-store";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { createWorkStore } from "next/dist/server/async-storage/work-store";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";
import { db } from "../../lib/db/prisma";
import { getAnalystAccess,requireAnalystWorkspace } from "../../lib/analyst/access";
import { getSessionContext } from "../../lib/auth";
import { createAdminSession,createImpersonationSession,verifyAdminSession,verifyImpersonationSession } from "../../lib/admin-session";
import { POST as startView } from "../../app/api/admin/customers/[userId]/impersonate/route";
import { POST as exitView } from "../../app/api/admin/impersonation/exit/route";
import { PATCH as profile } from "../../app/api/account/profile/route";
import { POST as createSource,PATCH as updateSource } from "../../app/api/analyst/sources/route";
import { POST as ingest } from "../../app/api/analyst/sources/[id]/ingest/route";
import { GET as dashboard } from "../../app/api/admin/analyst/route";
import { GET as subscription } from "../../app/api/analyst/subscription/route";
import { POST as proactive,GET as proactiveGet } from "../../app/api/analyst/proactive/route";
import { ingestLiveSource } from "../../lib/analyst/live";
import { deliverDueAnalystSummaries } from "../../lib/analyst/proactive";

const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
const sign=(value:string)=>value+"."+createHmac("sha256",process.env.ADMIN_TOKEN!).update(value).digest("hex");
function request(path:string,cookie="",method="GET",body?:unknown){
 return new NextRequest("http://localhost:3000"+path,{method,headers:{cookie,origin:"http://localhost:3000","content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
}
async function context<T>(req:NextRequest,fn:()=>T):Promise<Awaited<T>>{
 const url=new URL(req.url),store=createRequestStoreForAPI(req,{pathname:url.pathname,search:url.search},{tags:[],expirationsByCacheKind:new Map()},undefined,undefined,undefined);
 const work=createWorkStore({page:url.pathname,buildId:"phase1-test",deploymentId:"phase1-test",previouslyRevalidatedTags:[],renderOpts:{cacheLifeProfiles:{default:{stale:300,revalidate:900,expire:4294967294}},staticPageGenerationTimeout:60,cacheComponents:false,validationLevel:"warning",assetPrefix:"",isDraftMode:false,waitUntil:undefined,onClose:()=>{},onAfterTaskError:undefined,experimental:{isRoutePPREnabled:false,authInterrupts:false,useCacheTimeout:30000,durableUseCacheEntries:false}}});
 return await workAsyncStorage.run(work,()=>workUnitAsyncStorage.run(store,fn));
}

test("Phase 1 database and request-context security regressions",async t=>{
 assert.ok(process.env.DATABASE_URL,"An isolated migrated PostgreSQL database is required.");
 process.env.ANALYST_ENABLED="true";
 for(const name of ["ANALYST_MONTHLY_QUESTION_LIMIT","ANALYST_MONTHLY_MODEL_RUN_LIMIT","ANALYST_DATASET_LIMIT","ANALYST_SOURCE_LIMIT"])process.env[name]="10";
 process.env.ANALYST_LOCAL_MODEL_ENABLED="false";
 process.env.ADMIN_TOKEN="phase1-test-signing-key-"+randomUUID();
 const suffix=randomUUID(),prefix="phase1-"+suffix;
 const alice=await db.user.create({data:{email:prefix+"-a@example.test",name:"Alice",analystAccessOverride:"FORCE_ENABLED"}});
 const bob=await db.user.create({data:{email:prefix+"-b@example.test",name:"Bob",analystAccessOverride:"FORCE_ENABLED"}});
 const admin=await db.user.create({data:{email:prefix+"-admin@example.test",name:"Admin",role:"ADMIN"}});
 const service=await db.service.upsert({where:{slug:"averidi-analyst"},create:{slug:"averidi-analyst",name:"Analyst",category:"analytics",description:"Test",price:39,turnaround:"Monthly"},update:{}});
 const token=randomUUID(),bobToken=randomUUID(),adminToken=createAdminSession();
 const aliceCookie="sbr_session="+token,bobCookie="sbr_session="+bobToken,adminCookie="sbr_admin="+adminToken;
 await db.session.createMany({data:[{userId:alice.id,tokenHash:hash(token),expiresAt:new Date(Date.now()+86400000)},{userId:bob.id,tokenHash:hash(bobToken),expiresAt:new Date(Date.now()+86400000)}]});
 const a=await db.analyticsWorkspace.create({data:{userId:alice.id}}),b=await db.analyticsWorkspace.create({data:{userId:bob.id}});
 const data=await db.analyticsDataset.create({data:{workspaceId:a.id,name:prefix}}),foreign=await db.analyticsDataset.create({data:{workspaceId:b.id,name:prefix}});
 const version=await db.analyticsDatasetVersion.create({data:{datasetId:data.id,version:1,sourceCycleId:prefix,sourceFileId:prefix,sourceFileName:"test.csv",path:"unused",rowCount:2,columnsJson:"[]",status:"APPROVED",approvedAt:new Date()}});
 let secret="",sourceId="";
 try{
  await t.test("signed tokens reject expiry, tampering, future timestamps and Unicode signatures without throwing",()=>{
   assert.equal(verifyAdminSession(adminToken),true);
   assert.equal(verifyAdminSession(sign(String(Date.now()-9*3600000))),false);
   assert.equal(verifyAdminSession(sign(String(Date.now()+120000))),false);
   assert.equal(verifyAdminSession(adminToken.slice(0,-64)+"é".repeat(64)),false);
   assert.equal(verifyImpersonationSession(createImpersonationSession(alice.id)),alice.id);
   assert.equal(verifyImpersonationSession(sign(alice.id+"."+String(Date.now()-9*3600000))),null);
   assert.equal(verifyImpersonationSession(createImpersonationSession(alice.id).replace(alice.id,bob.id)),null);
  });
  await t.test("admin grants access without creating billing; suspension overrides an active subscription",async()=>{
   assert.equal((await getAnalystAccess(alice.id)).allowed,true);
   assert.equal((await getAnalystAccess(alice.id)).subscription,null);
   assert.equal(await db.subscription.count({where:{userId:alice.id}}),0);
   const sub=await db.subscription.create({data:{userId:bob.id,serviceId:service.id,status:"ACTIVE",amount:39,amountCents:3900}});
   for(const [override,allowed] of [["DEFAULT",true],["FORCE_DISABLED",false],["FORCE_ENABLED",true]] as const){
    await db.user.update({where:{id:bob.id},data:{analystAccessOverride:override}});
    assert.equal((await getAnalystAccess(bob.id)).allowed,allowed);
    assert.deepEqual(await db.subscription.findUnique({where:{id:sub.id}}),sub);
   }
  });
  await t.test("default unsubscribed, past-due and ended accounts remain blocked; paid cancellation period is honored",async()=>{
   await db.user.update({where:{id:bob.id},data:{analystAccessOverride:"DEFAULT"}});
   const sub=await db.subscription.findFirstOrThrow({where:{userId:bob.id}});
   for(const status of ["PENDING","PAST_DUE","CANCELLED"]){await db.subscription.update({where:{id:sub.id},data:{status}});assert.equal((await getAnalystAccess(bob.id)).allowed,false)}
   await db.subscription.update({where:{id:sub.id},data:{status:"CANCELLATION_SCHEDULED",cancelEffectiveAt:new Date(Date.now()+86400000)}});
   assert.equal((await getAnalystAccess(bob.id)).allowed,true);
   await db.subscription.update({where:{id:sub.id},data:{cancelEffectiveAt:new Date(Date.now()-1000)}});
   assert.equal((await getAnalystAccess(bob.id)).allowed,false);
   assert.equal((await db.subscription.findUniqueOrThrow({where:{id:sub.id}})).status,"CANCELLED");
   await db.user.update({where:{id:bob.id},data:{analystAccessOverride:"FORCE_ENABLED"}});
  });
  await t.test("global Analyst disable still blocks granted workspace access",async()=>{
   process.env.ANALYST_ENABLED="false";assert.equal(await requireAnalystWorkspace(alice.id),null);process.env.ANALYST_ENABLED="true";
  });
  await t.test("impersonation requires admin auth and same origin and rejects admin targets",async()=>{
   let req=request("/api/admin/customers/"+alice.id+"/impersonate",aliceCookie,"POST");
   assert.equal((await context(req,()=>startView(req,{params:Promise.resolve({userId:alice.id})}))).status,401);
   req=request("/api/admin/customers/"+alice.id+"/impersonate",adminCookie,"POST");req.headers.set("origin","https://other.example");
   assert.equal((await context(req,()=>startView(req,{params:Promise.resolve({userId:alice.id})}))).status,403);
   req=request("/api/admin/customers/"+admin.id+"/impersonate",adminCookie,"POST");
   assert.equal((await context(req,()=>startView(req,{params:Promise.resolve({userId:admin.id})}))).status,404);
  });
  await t.test("customer view resolves the selected customer and preserves the admin actor",async()=>{
   const req=request("/api/admin/customers/"+alice.id+"/impersonate",adminCookie,"POST");
   const response=await context(req,()=>startView(req,{params:Promise.resolve({userId:alice.id})}));assert.equal(response.status,200);
   const view=response.cookies.get("sbr_admin_customer")!.value;
   assert.match(response.headers.get("set-cookie")!,/HttpOnly/);
   const ctx=await context(request("/account",adminCookie+"; sbr_admin_customer="+view+"; "+bobCookie),getSessionContext);
   assert.equal(ctx?.user.id,alice.id);assert.equal(ctx?.actorRole,"ADMIN");assert.equal(ctx?.impersonating,true);
   const edit=request("/api/account/profile",adminCookie+"; sbr_admin_customer="+view,"PATCH",{name:"Changed"});
   assert.equal((await context(edit,()=>profile(edit))).status,403);
  });
  await t.test("expired or malformed customer view cannot fall through to another customer session",async()=>{
   for(const cookie of [adminCookie+"; sbr_admin_customer=invalid; "+bobCookie,"sbr_admin_customer="+createImpersonationSession(alice.id)+"; "+bobCookie,"sbr_admin="+sign(String(Date.now()-9*3600000))+"; sbr_admin_customer="+createImpersonationSession(alice.id)+"; "+bobCookie]){
    assert.equal(await context(request("/account",cookie),getSessionContext),null);
   }
   assert.equal((await context(request("/account",bobCookie),getSessionContext))?.user.id,bob.id);
  });
  await t.test("safe exit clears only the view cookie even after admin expiry; CSRF is rejected",async()=>{
   for(const [cookie,redirect] of [[adminCookie,"/admin/customers"],["sbr_admin="+sign(String(Date.now()-9*3600000)),"/admin/login"]]){
    const req=request("/api/admin/impersonation/exit",cookie+"; sbr_admin_customer="+createImpersonationSession(alice.id),"POST");
    const response=await context(req,()=>exitView(req));assert.equal(response.status,200);assert.equal((await response.json()).redirect,redirect);
    assert.match(response.headers.get("set-cookie")!,/sbr_admin_customer=;.*Max-Age=0/);assert.doesNotMatch(response.headers.get("set-cookie")!,/sbr_session=/);
   }
   const req=request("/api/admin/impersonation/exit",adminCookie,"POST");req.headers.set("origin","https://other.example");assert.equal((await context(req,()=>exitView(req))).status,403);
  });
  await t.test("source creation is scoped to the customer workspace",async()=>{
   let req=request("/api/analyst/sources",aliceCookie,"POST",{datasetId:foreign.id,name:"Foreign"});
   assert.equal((await context(req,()=>createSource(req))).status,409);
   req=request("/api/analyst/sources",aliceCookie,"POST",{datasetId:data.id,name:"Live feed"});
   const response=await context(req,()=>createSource(req));assert.equal(response.status,200);
   const body=await response.json();secret=body.secret;sourceId=body.source.id;
   assert.equal((await db.analystDataSource.findUniqueOrThrow({where:{id:sourceId}})).secretHash,hash(secret));
  });
  function live(key:string,bearer=secret,rows:unknown=[{date:"2026-01-01",revenue:10},{date:"2026-02-01",revenue:20}]){
   const req=request("/api/analyst/sources/"+sourceId+"/ingest","","POST",{rows});req.headers.set("authorization","Bearer "+bearer);req.headers.set("idempotency-key",key);return req;
  }
  const postLive=(req:NextRequest)=>ingest(req,{params:Promise.resolve({id:sourceId})});
  await t.test("webhook credentials are mandatory and customer sessions cannot substitute",async()=>{
   for(const bearer of ["",secret+"wrong"]){assert.equal((await postLive(live("bad-token-1",bearer))).status,401)}
   const req=live("bad-token-2","");req.headers.set("cookie",aliceCookie);assert.equal((await postLive(req)).status,401);
   assert.equal(await db.analyticsDatasetVersion.count({where:{datasetId:data.id}}),1);
  });
  await t.test("grant permits live ingestion and replay creates no additional version; changed payload conflicts",async()=>{
   const first=await postLive(live("replay-key-1"));assert.equal(first.status,200);assert.equal((await first.json()).version.status,"APPROVED");
   const duplicate=await postLive(live("replay-key-1"));assert.equal(duplicate.status,200);assert.equal((await duplicate.json()).duplicate,true);
   assert.equal((await postLive(live("replay-key-1",secret,[{revenue:99}]))).status,409);
   assert.equal(await db.analyticsDatasetVersion.count({where:{datasetId:data.id}}),2);
  });
  await t.test("suspension rejects webhook delivery including replay; source owner controls entitlement",async()=>{
   await db.user.update({where:{id:alice.id},data:{analystAccessOverride:"FORCE_DISABLED"}});
   assert.equal((await postLive(live("replay-key-1"))).status,403);
   assert.equal((await postLive(live("disabled-key-1"))).status,403);
   await db.user.update({where:{id:alice.id},data:{analystAccessOverride:"FORCE_ENABLED"}});
  });
  await t.test("another customer cannot rotate or deactivate the source",async()=>{
   const req=request("/api/analyst/sources",bobCookie,"PATCH",{sourceId,action:"ROTATE"});assert.equal((await context(req,()=>updateSource(req))).status,404);
   assert.equal((await db.analystDataSource.findUniqueOrThrow({where:{id:sourceId}})).secretHash,hash(secret));
  });
  await t.test("rotation invalidates the old secret; deactivation rejects valid credentials",async()=>{
   const old=secret,req=request("/api/analyst/sources",aliceCookie,"PATCH",{sourceId,action:"ROTATE"});
   const rotated=await context(req,()=>updateSource(req));assert.equal(rotated.status,200);secret=(await rotated.json()).secret;
   assert.equal((await postLive(live("rotation-key-1",old))).status,401);assert.equal((await postLive(live("rotation-key-1"))).status,200);
   const off=request("/api/analyst/sources",aliceCookie,"PATCH",{sourceId,action:"STATUS",active:false});assert.equal((await context(off,()=>updateSource(off))).status,200);
   assert.equal((await postLive(live("inactive-key-1"))).status,404);
   await db.analystDataSource.update({where:{id:sourceId},data:{active:true}});
  });
  await t.test("credentials changed after authentication are rechecked before committing ingestion",async()=>{
   const count=await db.analyticsDatasetVersion.count({where:{datasetId:data.id}});
   await assert.rejects(ingestLiveSource(sourceId,[{revenue:3}],hash("stale-secret-key"),hash("payload"),hash("old-secret")),/credentials changed/);
   assert.equal(await db.analyticsDatasetVersion.count({where:{datasetId:data.id}}),count);
  });
  await t.test("legacy receipts whose failed version is absent can retry safely",async()=>{
   const rows=[{revenue:31}],payloadHash=hash(JSON.stringify({rows}));
   await db.analystDataReceipt.create({data:{sourceId,idempotencyKeyHash:hash("legacy-retry-key"),payloadHash,datasetVersionId:"deleted-version"}});
   assert.equal((await postLive(live("legacy-retry-key",secret,rows))).status,200);
   assert.equal(await db.analystDataReceipt.count({where:{sourceId,idempotencyKeyHash:hash("legacy-retry-key")}}),1);
  });
  await t.test("simultaneous replay is idempotent and in-progress receipts report processing",async()=>{
   const count=await db.analyticsDatasetVersion.count({where:{datasetId:data.id}});
   const responses=await Promise.all([postLive(live("parallel-key-1")),postLive(live("parallel-key-1"))]);
   assert.ok(responses.every(r=>[200,202].includes(r.status)));assert.equal(await db.analyticsDatasetVersion.count({where:{datasetId:data.id}}),count+1);
   await db.analystDataReceipt.create({data:{sourceId,idempotencyKeyHash:hash("processing-key-1"),payloadHash:hash(JSON.stringify({rows:[{revenue:7}]})),datasetVersionId:version.id}});
   await db.analyticsDatasetVersion.update({where:{id:version.id},data:{status:"PREPARING"}});
   assert.equal((await postLive(live("processing-key-1",secret,[{revenue:7}]))).status,202);
   await db.analyticsDatasetVersion.update({where:{id:version.id},data:{status:"APPROVED"}});
  });
  await t.test("failed semantic preparation releases its receipt and the same key can retry",async()=>{
   const original=db.$transaction;let calls=0;
   db.$transaction=((...args:Parameters<typeof db.$transaction>)=>{
    if(++calls===2)return Promise.reject(new Error("Injected semantic transaction failure"));
    return Reflect.apply(original,db,args);
   }) as typeof db.$transaction;
   try{await assert.rejects(ingestLiveSource(sourceId,[{date:"2026-01-01",revenue:10}],hash("failure-key-1"),hash("failed-payload")),/Injected semantic transaction failure/)}finally{db.$transaction=original}
   assert.equal(await db.analystDataReceipt.count({where:{sourceId,idempotencyKeyHash:hash("failure-key-1")}}),0);
   assert.equal((await postLive(live("failure-key-1"))).status,200);
  });
  await t.test("webhook validates idempotency, media type, JSON and streamed payload size",async()=>{
   assert.equal((await postLive(live("short"))).status,400);
   let req=live("media-key-1");req.headers.set("content-type","text/plain");assert.equal((await postLive(req)).status,415);
   req=new NextRequest("http://localhost:3000/api/analyst/sources/"+sourceId+"/ingest",{method:"POST",headers:{authorization:"Bearer "+secret,"content-type":"application/json","idempotency-key":"json-key-1"},body:"{"});assert.equal((await postLive(req)).status,400);
   req=new NextRequest("http://localhost:3000/api/analyst/sources/"+sourceId+"/ingest",{method:"POST",headers:{authorization:"Bearer "+secret,"content-type":"application/json","idempotency-key":"size-key-1"},body:"x".repeat(5*1024*1024+1)});assert.equal((await postLive(req)).status,413);
  });
  await t.test("proactive actions and results cannot cross customer workspaces",async()=>{
   const req=request("/api/analyst/proactive",bobCookie,"POST",{action:"CREATE_ALERT",datasetId:data.id,metricId:"fake",condition:"ABOVE",threshold:0});
   assert.equal((await context(req,()=>proactive(req))).status,404);
   const res=await context(request("/api/analyst/proactive",bobCookie),proactiveGet);assert.equal(res.status,200);assert.deepEqual((await res.json()).insights,[]);
  });
  await t.test("scheduled summaries honor manual grant and suspension without billing",async()=>{
   const insight=await db.analystInsight.create({data:{workspaceId:a.id,datasetId:data.id,datasetVersionId:version.id,source:"AUTO_MONTHLY_COMPARISON",dedupeKey:prefix,title:"Revenue",body:"Verified test insight",evidenceJson:"{}"}});
   const schedule=await db.analystSummarySchedule.create({data:{workspaceId:a.id,enabled:true,emailEnabled:false,nextRunAt:new Date(Date.now()-1000)}});
   const first=await deliverDueAnalystSummaries();assert.equal(first.delivered,1);assert.equal(await db.subscription.count({where:{userId:alice.id}}),0);
   await db.analystSummarySchedule.update({where:{id:schedule.id},data:{nextRunAt:new Date(Date.now()-1000)}});
   await db.user.update({where:{id:alice.id},data:{analystAccessOverride:"FORCE_DISABLED"}});
   assert.equal((await deliverDueAnalystSummaries()).skipped,1);
   await db.user.update({where:{id:alice.id},data:{analystAccessOverride:"FORCE_ENABLED"}});assert.ok(insight.id);
  });
  await t.test("admin eligibility uses effective access; billing endpoint remains separate",async()=>{
   const response=await dashboard(request("/api/admin/analyst",adminCookie));assert.equal(response.status,200);
   const row=(await response.json()).access.find((x:{user:{id:string}})=>x.user.id===alice.id);assert.equal(row.allowed,true);assert.equal(row.source,"MANUAL_GRANT");assert.equal(row.subscription,null);
   const billing=await context(request("/api/analyst/subscription",aliceCookie),subscription);assert.equal((await billing.json()).subscription,null);
  });
 }finally{
  await db.analyticsWorkspace.deleteMany({where:{userId:{in:[alice.id,bob.id]}}});
  await db.user.deleteMany({where:{id:{in:[alice.id,bob.id,admin.id]}}});await db.$disconnect();
 }
});
