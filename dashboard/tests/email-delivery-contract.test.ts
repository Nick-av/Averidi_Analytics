import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path:string)=>readFileSync(new URL(path,import.meta.url),'utf8');

test('account email delivery uses dedicated Resend settings and a canonical HTTPS Dashboard origin',()=>{
 const credentials=read('../src/server/local-credentials.ts');
 const config=read('../scripts/releases/host.mjs');
 assert.match(credentials,/RESEND_API_KEY/);
 assert.match(credentials,/EMAIL_FROM/);
 assert.match(credentials,/DASHBOARD_PUBLIC_URL/);
 assert.match(credentials,/https:\/\/api\.resend\.com\/emails/);
 assert.match(credentials,/EMAIL_ORIGIN_MISMATCH/);
 assert.match(credentials,/AbortSignal\.timeout\(10000\)/);
 assert.match(config,/RESEND_API_KEY/);
 assert.match(config,/EMAIL_FROM/);
});

test('verification, recovery and invitation mail have bounded, single-use lifecycles',()=>{
 const signup=read('../src/app/api/auth/signup/route.ts');
 const verify=read('../src/app/api/auth/verify/route.ts');
 const resend=read('../src/app/api/auth/resend-verification/route.ts');
 const reset=read('../src/app/api/auth/password-reset/route.ts');
 const invitations=read('../src/features/workspaces/invitations.ts');
 const invitationRoute=read('../src/app/api/workspaces/[workspaceId]/invitations/route.ts');
 assert.match(signup,/86400000/);
 assert.match(verify,/expiresAt<=new Date\(\)/);
 assert.match(verify,/consumedAt/);
 assert.match(resend,/rateLimit/);
 assert.match(resend,/updateMany[\s\S]*kind:'VERIFY'[\s\S]*consumedAt:new Date\(\)/);
 assert.match(reset,/1800000/);
 assert.match(reset,/kind:'RESET'/);
 assert.match(reset,/revokedAt:new Date\(\)/);
 assert.match(invitations,/7\*86400000/);
 assert.match(invitations,/invite\.expiresAt<=new Date\(\)/);
 assert.match(invitations,/normalizeEmail\(recipient\.email\)!==invite\.invitedEmail/);
 assert.match(invitationRoute,/sendWorkspaceInvitationEmail/);
});

test('production email runbook explicitly requires DNS, real mailbox and billing-notification acceptance',()=>{
 const doc=read('../docs/dashboard-email-production-acceptance.md');
 for(const term of ['SPF','DKIM','DMARC','mailbox delivery','subscription lifecycle','24-hour expiry','30-minute expiry','7-day expiry'])assert.ok(doc.includes(term),term);
 assert.match(doc,/Customer messages and separate administrator alerts are queued transactionally/);
});

test('all customer email types use the approved Averidi signature and transactional outbox',()=>{
 const credentials=read('../src/server/local-credentials.ts');
 const desktop=read('../src/worker/desktop-license-notifications.ts');
 const outbox=read('../src/features/billing/email-notifications.ts');
 const workspace=read('../src/features/workspaces/service.ts');
 const worker=read('../src/worker/service.ts');
 const signature=['Averidi','Data analysis for better business decisions','averidi.com','support@averidi.com','+1 214-795-3393'];
 for(const line of signature){assert.ok(credentials.includes(line),line);assert.ok(desktop.includes(line),line);assert.ok(outbox.includes(line),line);}
 assert.match(credentials,/Hi '\+account\.displayName\.trim\(\)/);
 assert.match(credentials,/This verification link expires in 24 hours/);
 assert.match(credentials,/account is waiting for email verification/);
 assert.match(credentials,/Any previously issued unused verification link is no longer valid/);
 assert.match(credentials,/This link expires in 30 minutes and can only be used once/);
 assert.match(credentials,/This invitation expires in seven days/);
 assert.match(desktop,/Offline grace ends \(UTC\)/);
 assert.match(desktop,/exactly three days after expiry/);
 assert.match(outbox,/dashboardEmailNotification\.createMany/);
 assert.match(outbox,/skipDuplicates:\s*true/);
 assert.match(outbox,/Idempotency-Key/);
 assert.match(outbox,/MAX_ATTEMPTS/);
 assert.match(outbox,/TRIAL_EXPIRY_REMINDER/);
 assert.match(outbox,/SUBSCRIPTION_CANCELLATION/);
 assert.match(workspace,/trial-welcome:/);
 assert.match(workspace,/trial-expiry-3d:/);
 assert.match(worker,/dispatchDueDashboardEmailNotifications/);
});

test('verified Stripe and PayPal payment events enqueue receipts and lifecycle messages idempotently',()=>{
 const stripe=read('../src/features/billing/service.ts');
 const paypal=read('../src/features/billing/paypal-billing.ts');
 for(const source of [stripe,paypal]){
  assert.match(source,/PAYMENT_RECEIPT/);
  assert.match(source,/SUBSCRIPTION_WELCOME/);
  assert.match(source,/SUBSCRIPTION_RENEWAL/);
  assert.match(source,/enqueueDashboardEmailNotification/);
 }
 assert.match(stripe,/invoice\.paid/);
 assert.match(paypal,/PAYMENT\.SALE\.COMPLETED/);
 assert.match(stripe,/cancelAtPeriodEnd/);
 assert.match(paypal,/BILLING_PAYPAL_CANCELLATION_SCHEDULED/);
});


test('administrator alerts are separate, transactional and delivered only to the configured admin recipient',()=>{
 const outbox=read('../src/features/billing/email-notifications.ts');
 const verify=read('../src/app/api/auth/verify/route.ts');
 const workspace=read('../src/features/workspaces/service.ts');
 const stripe=read('../src/features/billing/service.ts');
 const paypal=read('../src/features/billing/paypal-billing.ts');
 const release=read('../scripts/releases/host.mjs');
 const doc=read('../docs/dashboard-email-production-acceptance.md');
 assert.match(outbox,/ADMIN_EMAIL/);
 assert.match(outbox,/support@averidi\.com/);
 assert.match(outbox,/recipientUserId: null/);
 assert.match(outbox,/item\.kind === "ADMIN_ALERT"/);
 assert.match(outbox,/recipientEmail === adminNotificationRecipient\(\)/);
 assert.match(outbox,/Averidi Dashboard — /);
 assert.match(verify,/enqueueDashboardAdminAccountEmailNotification/);
 assert.match(workspace,/enqueueDashboardAdminEmailNotification/);
 for(const source of [stripe,paypal]){
  assert.match(source,/admin-payment:/);
  assert.match(source,/admin-subscription-cancellation:/);
  assert.match(source,/admin-refund:/);
 }
 assert.match(release,/ADMIN_EMAIL/);
 assert.match(doc,/administrator alerts for verified new customer accounts/);
});


test('desktop licence notifications use the same production Resend settings as the application',()=>{
 const desktop=read('../src/worker/desktop-license-notifications.ts');
 const release=read('../scripts/releases/host.mjs');
 assert.match(desktop,/process\.env\.RESEND_API_KEY/);
 assert.match(desktop,/process\.env\.EMAIL_FROM/);
 assert.match(desktop,/process\.env\.DASHBOARD_PUBLIC_URL/);
 assert.match(desktop,/https:\/\/api\.resend\.com\/emails/);
 assert.match(desktop,/DESKTOP_LICENSE_EMAIL_CONFIGURATION_INVALID/);
 assert.doesNotMatch(desktop,/DASHBOARD_EMAIL_API_KEY|DASHBOARD_EMAIL_FROM/);
 assert.match(release,/RESEND_API_KEY/);
 assert.match(release,/EMAIL_FROM/);
});
