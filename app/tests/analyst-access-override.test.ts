import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Analyst access override is persisted with a safe default",()=>{
 const schema=readFileSync("prisma/schema.prisma","utf8");
 const migration=readFileSync("prisma/migrations/20260930120000_add_analyst_access_override/migration.sql","utf8");
 assert.match(schema,/analystAccessOverride String @default\("DEFAULT"\)/);
 assert.match(migration,/ADD COLUMN "analystAccessOverride" TEXT NOT NULL DEFAULT 'DEFAULT'/);
});

test("effective Analyst access keeps billing and admin override separate",()=>{
 const source=readFileSync("lib/analyst/access.ts","utf8");
 assert.match(source,/ANALYST_ACCESS_OVERRIDES=\["DEFAULT","FORCE_ENABLED","FORCE_DISABLED"\]/);
 assert.match(source,/const subscription=await getEligibleAnalystSubscription\(userId\)/);
 assert.match(source,/if\(override==="FORCE_DISABLED"\)return \{allowed:false,override,subscription\}/);
 assert.match(source,/if\(override==="FORCE_ENABLED"\)return \{allowed:true,override,subscription\}/);
 assert.match(source,/return \{allowed:Boolean\(subscription\),override,subscription\}/);
 assert.match(source,/const access=await getAnalystAccess\(userId\);if\(!access.allowed\)return null/);
});

test("Analyst bootstrap supports granted access without fabricating billing",()=>{
 const source=readFileSync("app/api/analyst/route.ts","utf8");
 assert.match(source,/getAnalystAccess/);
 assert.match(source,/if\(!access.allowed\)/);
 assert.match(source,/subscription:subscription\?\{/);
 assert.match(source,/\}:null,usage:/);
});

test("admin customer API validates and audits Analyst overrides without changing subscriptions",()=>{
 const source=readFileSync("app/api/admin/customers/[userId]/route.ts","utf8");
 assert.match(source,/sameOrigin\(req\)/);
 assert.match(source,/ANALYST_ACCESS_OVERRIDES\.includes/);
 assert.match(source,/target\.role==="ADMIN"/);
 assert.match(source,/ANALYST_ACCESS_OVERRIDE_CHANGED/);
 assert.match(source,/previous:target\.analystAccessOverride,next:data\.analystAccessOverride/);
 assert.doesNotMatch(source,/subscription\.update/);
 assert.doesNotMatch(source,/subscription\.updateMany/);
});

test("customer admin exposes all three Analyst access choices",()=>{
 const source=readFileSync("app/admin/customers/page.tsx","utf8");
 assert.match(source,/Default — follow subscription/);
 assert.match(source,/Force enabled — grant access/);
 assert.match(source,/Force disabled — suspend access/);
 assert.match(source,/This access override is separate from billing/);
});
