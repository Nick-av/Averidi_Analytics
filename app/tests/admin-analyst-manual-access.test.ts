import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const api=fs.readFileSync("app/api/admin/analyst/route.ts","utf8");
const page=fs.readFileSync("app/admin/analyst/page.tsx","utf8");
const access=fs.readFileSync("lib/analyst/access.ts","utf8");

test("manual Analyst grants are included in admin access independently of subscriptions",()=>{
  assert.match(api,/analystAccessOverride:\{in:\["FORCE_ENABLED","FORCE_DISABLED"\]\}/);
  assert.match(api,/source:override==="FORCE_ENABLED"\?"MANUAL_GRANT"/);
  assert.match(api,/subscription:eligibility\.subscription\?\?subscription\?\?null/);
});

test("Analyst admin renders manual access and billing as separate facts",()=>{
  assert.match(page,/ACCESS &amp; BILLING/);
  assert.match(page,/Manual grant/);
  assert.match(page,/No Analyst subscription/);
  assert.match(page,/Workspace not created yet/);
});

test("manual access remains effective without manufacturing a subscription",()=>{
  assert.match(access,/if\(override==="FORCE_ENABLED"\)return \{allowed:true,override,subscription\}/);
  assert.match(access,/analyticsWorkspace\.upsert/);
});
