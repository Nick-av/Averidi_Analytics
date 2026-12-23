import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Profile initial render does not wait for a browser API round trip",()=>{
 const page=readFileSync("app/account/profile/page.tsx","utf8");
 const form=readFileSync("components/account/ProfileForm.tsx","utf8");
 assert.match(page,/getSessionContext\(\)/);
 assert.match(page,/initialProfile=/);
 assert.doesNotMatch(page,/use client/);
 assert.doesNotMatch(form,/useEffect/);
 assert.doesNotMatch(form,/fetch\("\/api\/account\/profile"\s*,\s*\{\s*cache:/);
 assert.match(form,/method:"PATCH"/);
 assert.match(form,/impersonating/);
});

test("Support identity is server-rendered while guest support remains available",()=>{
 const page=readFileSync("app/support/page.tsx","utf8");
 const form=readFileSync("components/support/SupportForm.tsx","utf8");
 assert.match(page,/getSessionUser\(\)/);
 assert.match(page,/account=\{user\?\{name:user\.name,email:user\.email\}:null\}/);
 assert.doesNotMatch(page,/use client/);
 assert.doesNotMatch(form,/useEffect/);
 assert.doesNotMatch(form,/fetch\("\/api\/support"\s*,\s*\{\s*cache:/);
 assert.match(form,/support-name/);
 assert.match(form,/support-email/);
 assert.match(form,/Submitting as/);
 assert.match(form,/method:"POST"/);
});

test("Profile and Support keep route-specific data out of the shared account layout",()=>{
 const layout=readFileSync("app/account/layout.tsx","utf8");
 assert.doesNotMatch(layout,/companyName/);
 assert.doesNotMatch(layout,/industry/);
 assert.doesNotMatch(layout,/phone/);
 assert.doesNotMatch(layout,/SupportForm/);
 assert.doesNotMatch(layout,/ProfileForm/);
});

test("existing mutation APIs remain the security boundary",()=>{
 const profile=readFileSync("app/api/account/profile/route.ts","utf8");
 const support=readFileSync("app/api/support/route.ts","utf8");
 assert.match(profile,/sameOrigin\(req\)/);
 assert.match(profile,/isAdminImpersonating/);
 assert.match(support,/export async function POST/);
 assert.match(support,/sameOrigin\(req\)/);
 assert.match(support,/consumeRateLimit/);
 assert.match(support,/if \(user\)/);
});
