import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const adminPages=[
 "app/admin/analyst/page.tsx","app/admin/analytics/page.tsx","app/admin/content/page.tsx",
 "app/admin/customers/page.tsx","app/admin/leads/page.tsx","app/admin/portfolio/page.tsx",
 "app/admin/quotes/page.tsx","app/admin/refunds/page.tsx","app/admin/services/page.tsx",
];

test("admin browser UI never requests or transports the admin token",()=>{
 for(const path of adminPages){
  const source=readFileSync(path,"utf8");
  assert.doesNotMatch(source,/Admin access token/i,path);
  assert.doesNotMatch(source,/adminToken/i,path);
  assert.doesNotMatch(source,/Bearer\s*["'+]/i,path);
 }
});

test("admin pages have a shared session shell and route guard",()=>{
 const layout=readFileSync("app/admin/layout.tsx","utf8");
 const shell=readFileSync("components/admin/AdminShell.tsx","utf8");
 const proxy=readFileSync("proxy.ts","utf8");
 const session=readFileSync("app/api/admin/session/route.ts","utf8");
 assert.match(layout,/AdminShell/);
 assert.match(shell,/Sign out/);
 assert.match(shell,/\/api\/admin\/session/);
 assert.match(proxy,/verifyAdminSession/);
 assert.match(proxy,/\/admin\/login/);
 assert.match(session,/cookies\.set\(COOKIE/);
 assert.match(session,/sameOrigin\(req\)/);
});

test("admin overview uses operational data and notifications",()=>{
 const page=readFileSync("app/admin/page.tsx","utf8");
 assert.match(page,/\/api\/admin\/overview/);
 assert.match(page,/\/api\/admin\/notifications/);
 assert.match(page,/NEEDS ATTENTION/);
});

test("Analyst admin exposes subscription oversight without making admin approval part of customer analysis",()=>{
 const page=readFileSync("app/admin/analyst/page.tsx","utf8");
 const api=readFileSync("app/api/admin/analyst/route.ts","utf8");
 assert.match(page,/Customer access/);
 assert.match(page,/Subscriptions/);
 assert.match(api,/ANALYST_SERVICE_SLUG/);
 assert.match(api,/db\.subscription\.findMany/);
 assert.match(page,/normal customer use does not wait for admin review/);
});


test("admin session cookie parser accepts the admin cookie after another cookie",()=>{
 const auth=readFileSync("app/api/admin/auth.ts","utf8");
 assert.match(auth,/cookie\.match\(\/\(\?:\^\|;\\s\*\)sbr_admin=\(\[\^;\]\+\)\/\)/);
 assert.doesNotMatch(auth,/;\\\\s\*/);
});
