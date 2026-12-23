import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Phase 1 login protection counts account failures while retaining IP abuse protection",()=>{
 const login=readFileSync("app/api/auth/login/route.ts","utf8");
 assert.match(login,/LOGIN_ACCOUNT_FAILURE_LIMIT=7/);
 assert.match(login,/LOGIN_RATE_WINDOW_MS=10\*60\*1000/);
 assert.match(login,/checkRateLimit\(accountKey,LOGIN_ACCOUNT_FAILURE_LIMIT,LOGIN_RATE_WINDOW_MS\)/);
 assert.match(login,/recordRateLimitFailure\(accountKey,LOGIN_RATE_WINDOW_MS\)/);
 assert.match(login,/resetRateLimit\(accountKey\)/);
 assert.match(login,/consumeRateLimit\("login:ip:"\+ip,LOGIN_IP_REQUEST_LIMIT,LOGIN_RATE_WINDOW_MS\)/);
});

test("Admin login uses the seven-attempt ten-minute policy",()=>{
 const adminLogin=readFileSync("app/api/admin/login/route.ts","utf8");
 assert.match(adminLogin,/ADMIN_LOGIN_ATTEMPT_LIMIT = 7/);
 assert.match(adminLogin,/ADMIN_LOGIN_RATE_WINDOW_MS = 10 \* 60 \* 1000/);
 assert.match(adminLogin,/consumeRateLimit\("admin-login:" \+ getClientIp\(req\), ADMIN_LOGIN_ATTEMPT_LIMIT, ADMIN_LOGIN_RATE_WINDOW_MS\)/);
});

test("Phase 2 Analyst overrides control access without rewriting billing",()=>{
 const access=readFileSync("lib/analyst/access.ts","utf8");
 const admin=readFileSync("app/api/admin/customers/[userId]/route.ts","utf8");
 assert.match(access,/override==="FORCE_DISABLED"/);
 assert.match(access,/override==="FORCE_ENABLED"/);
 assert.match(access,/allowed:Boolean\(subscription\)/);
 assert.match(admin,/ANALYST_ACCESS_OVERRIDE_CHANGED/);
 assert.doesNotMatch(admin,/subscription\.update/);
});

test("Phase 3 admin customer view preserves actor identity and blocks destructive account mutations",()=>{
 const auth=readFileSync("lib/auth.ts","utf8");
 const profile=readFileSync("app/api/account/profile/route.ts","utf8");
 const deletion=readFileSync("app/api/account/delete/route.ts","utf8");
 const shell=readFileSync("components/account/AccountPortalShell.tsx","utf8");
 assert.match(auth,/actorRole:"ADMIN"/);
 assert.match(auth,/impersonating:true/);
 assert.match(profile,/isAdminImpersonating/);
 assert.match(deletion,/isAdminImpersonating/);
 assert.match(shell,/<SignOut impersonating className="button secondary"\/>/);
 const adminSession=readFileSync("app/api/admin/session/route.ts","utf8");
 assert.match(adminSession,/IMPERSONATION_COOKIE/);
 assert.match(adminSession,/response\.cookies\.set\(IMPERSONATION_COOKIE,""/);
});

test("Phase 4 Profile and Support render identity server-side while mutations stay API-backed",()=>{
 const profilePage=readFileSync("app/account/profile/page.tsx","utf8");
 const profileForm=readFileSync("components/account/ProfileForm.tsx","utf8");
 const supportPage=readFileSync("app/support/page.tsx","utf8");
 const supportForm=readFileSync("components/support/SupportForm.tsx","utf8");
 assert.match(profilePage,/getSessionContext\(\)/);
 assert.doesNotMatch(profilePage,/use client/);
 assert.match(profileForm,/method:"PATCH"/);
 assert.match(supportPage,/getSessionUser\(\)/);
 assert.doesNotMatch(supportPage,/use client/);
 assert.match(supportForm,/method:"POST"/);
});

test("production scripts retain full verification gates",()=>{
 const pkg=JSON.parse(readFileSync("package.json","utf8"));
 assert.equal(pkg.scripts.typecheck,"tsc --noEmit");
 assert.equal(pkg.scripts.test,"tsx --test tests/*.test.ts");
 assert.equal(pkg.scripts.build,"prisma generate && next build");
 assert.equal(pkg.scripts.lint,"eslint . --max-warnings=0");
 assert.equal(pkg.scripts["security:audit"],"npm audit --audit-level=high --omit=dev");
 assert.equal(pkg.scripts["db:migrate:status"],"prisma migrate status");
 assert.equal(pkg.scripts["production:preflight"],"tsx scripts/production-preflight.ts");
});
