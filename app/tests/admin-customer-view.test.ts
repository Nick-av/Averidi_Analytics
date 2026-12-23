import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("admin customer view uses a separate signed impersonation context",()=>{
 const admin=readFileSync("lib/admin-session.ts","utf8");
 const auth=readFileSync("lib/auth.ts","utf8");
 assert.match(admin,/IMPERSONATION_COOKIE="sbr_admin_customer"/);
 assert.match(admin,/createImpersonationSession/);
 assert.match(admin,/verifyImpersonationSession/);
 assert.match(auth,/verifyAdminSession\(adminToken\)/);
 assert.match(auth,/verifyImpersonationSession\(impersonationToken\)/);
 assert.match(auth,/actorRole:"ADMIN"/);
 assert.match(auth,/impersonating:true/);
});

test("admin customer view start and exit are protected and audited",()=>{
 const start=readFileSync("app/api/admin/customers/[userId]/impersonate/route.ts","utf8");
 const exit=readFileSync("app/api/admin/impersonation/exit/route.ts","utf8");
 assert.match(start,/sameOrigin\(req\)/);
 assert.match(start,/verifyAdminSession/);
 assert.match(start,/customer\.role==="ADMIN"/);
 assert.match(start,/ADMIN_CUSTOMER_VIEW_STARTED/);
 assert.match(start,/httpOnly:true/);
 assert.match(start,/\(await cookies\(\)\)\.get\(ADMIN_COOKIE\)/);
 assert.match(exit,/sameOrigin\(req\)/);
 assert.match(exit,/verifyAdminSession/);
 assert.match(exit,/ADMIN_CUSTOMER_VIEW_ENDED/);
 assert.match(exit,/maxAge:0/);
});

test("portal visibly identifies impersonation and provides an exit",()=>{
 const shell=readFileSync("components/account/AccountPortalShell.tsx","utf8");
 const customers=readFileSync("app/admin/customers/page.tsx","utf8");
 assert.match(shell,/Viewing as \{customerName\}/);
 assert.match(shell,/<SignOut impersonating className="button secondary"\/>/);

 assert.match(customers,/View as customer/);
 assert.match(customers,/\/impersonate/);
 const signOut=readFileSync("components/account/SignOut.tsx","utf8");
 assert.match(signOut,/impersonating\?"Exit customer view":"Sign out"/);
 assert.match(signOut,/if\(impersonating\)[\s\S]*\/api\/admin\/impersonation\/exit/);
});

test("identity-destructive customer actions are blocked while impersonating",()=>{
 const profile=readFileSync("app/api/account/profile/route.ts","utf8");
 const deletion=readFileSync("app/api/account/delete/route.ts","utf8");
 assert.match(profile,/isAdminImpersonating/);
 assert.match(profile,/Profile changes are disabled while viewing as a customer/);
 assert.match(deletion,/isAdminImpersonating/);
 assert.match(deletion,/Account deletion is disabled while viewing as a customer/);
});

test("normal customer session authorization still resolves through getSessionUser",()=>{
 const auth=readFileSync("lib/auth.ts","utf8");
 const orders=readFileSync("lib/orders/authorization.ts","utf8");
 assert.match(auth,/return \{user:session\.user,actorRole:session\.user\.role,impersonating:false/);
 assert.match(auth,/getSessionUser\(\)[\s\S]*getSessionContext/);
 assert.match(orders,/const sessionUser = await getSessionUser\(\)/);
 assert.match(orders,/findOrder\(orderId, sessionUser\.id\)/);
});
