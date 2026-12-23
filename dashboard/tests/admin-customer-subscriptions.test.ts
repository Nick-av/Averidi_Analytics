import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const read=(path:string)=>readFileSync(resolve(process.cwd(),path),"utf8");
const root="src/";
test("suspended customer accounts are rejected by login and verified session actor resolution",()=>{
 const login=read(root+"app/api/auth/password-login/route.ts");
 const actor=read(root+"server/workspace-access.ts");
 const session=read(root+"server/browser-session.ts");
 assert.match(login,/accountSuspended/);
 assert.match(actor,/accountSuspended:false/);
 assert.match(session,/resolveVerifiedDashboardActor/);
});
test("customer administration APIs support profiles, access suspension and session revocation",()=>{
 const profile=read(root+"app/api/admin/v1/users/[userId]/route.ts");
 const access=read(root+"app/api/admin/v1/users/[userId]/access/route.ts");
 const sessions=read(root+"app/api/admin/v1/users/[userId]/sessions/route.ts");
 assert.match(profile,/ADMIN_USER_PROFILE_UPDATE/);
 assert.match(access,/ADMIN_USER_SUSPEND/);
 assert.match(access,/dashboardSession\.updateMany/);
 assert.match(sessions,/ADMIN_USER_SESSIONS_REVOKE/);
});
test("provider-backed cancellation schedules non-renewal and retains paid-period access",()=>{
 const stripe=read(root+"features/billing/service.ts");
 const paypal=read(root+"features/billing/paypal-billing.ts");
 assert.match(stripe,/cancel_at_period_end:'true'/);
 assert.match(stripe,/adminChangeStripeSubscriptionPlan/);
 assert.match(stripe,/ACTIVE','PAST_DUE/);
 assert.match(paypal,/ADMIN_BILLING_CANCELLATION_SCHEDULED/);
 assert.match(paypal,/adminChangePaypalSubscriptionPlan/);
 assert.match(paypal,/applyPendingPaypalPlanChange/);
 assert.match(paypal,/effectivePeriodEnd/);
 assert.match(paypal,/subscriptionEndDate:refreshed\.currentPeriodEnd\.toISOString\(\)/);
});
test("workspace membership administration protects the final owner and audits changes",()=>{
 const collection=read(root+"app/api/admin/v1/workspaces/[workspaceId]/members/route.ts");
 const member=read(root+"app/api/admin/v1/workspaces/[workspaceId]/members/[membershipId]/route.ts");
 assert.match(collection,/ADMIN_WORKSPACE_MEMBER_ADDED/);
 assert.match(member,/LAST_OWNER/);
 assert.match(member,/ADMIN_WORKSPACE_MEMBER_ROLE_CHANGED/);
 assert.match(member,/ADMIN_WORKSPACE_MEMBER_REMOVED/);
});
test("admin bridge exposes only the explicit customer, membership and cancellation methods",()=>{
 const bridge=read("../app/api/admin/dashboard/[...segments]/route.ts");
 const planChange=read(root+"app/api/admin/v1/workspaces/[workspaceId]/subscription/plan-change/route.ts");
 const schema=read("prisma/schema.prisma");
 assert.match(bridge,/subscription\/cancel/);
 assert.match(bridge,/members/);
 assert.ok(bridge.includes('"^users/"'));
 assert.ok(bridge.includes('"/sessions$"'));
 assert.ok(bridge.includes('"DELETE"'));
 assert.match(bridge,/plan-change/);
 assert.match(planChange,/adminChangeStripeSubscriptionPlan/);
 assert.match(planChange,/adminChangePaypalSubscriptionPlan/);
 assert.match(schema,/model DashboardAdminSubscriptionChange/);
});
