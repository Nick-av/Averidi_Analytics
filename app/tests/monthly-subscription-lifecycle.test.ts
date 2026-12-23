import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presentedServiceBySlug } from "../lib/service-presentation";

test("Monthly Analytics remains a fixed $399 monthly service with bounded recurring scope",()=>{
  const service=presentedServiceBySlug.get("monthly-analytics");
  assert.ok(service);
  assert.equal(service.price,399);
  assert.equal(service.recurring,true);
  assert.match(service.standardScope.join(" "),/one agreed recurring business-performance scope/i);
  assert.match(service.customQuoteWhen,/multiple independent business areas/i);
});

test("subscription model records period-end cancellation lifecycle",()=>{
  const schema=readFileSync("prisma/schema.prisma","utf8");
  for(const field of ["cancelAtPeriodEnd","cancelRequestedAt","cancelEffectiveAt","cancelledAt"]){
    assert.match(schema,new RegExp(field+"\\s+"));
  }
});

test("monthly cycle model separates paid period, customer delay, service issue and remedy completion",()=>{
  const schema=readFileSync("prisma/schema.prisma","utf8");
  for(const field of ["providerInvoiceId","amountPaidCents","waitingForCustomerAt","serviceIssueAt","serviceIssueReason","resolutionType","resolutionNote","resolutionRecordedAt","resolutionCompletedAt"]){
    assert.match(schema,new RegExp(field+"\\s+"));
  }
});

test("customer cancellation schedules Stripe cancellation at period end and is idempotent",()=>{
  const route=readFileSync("app/api/subscriptions/[subscriptionId]/cancel/route.ts","utf8");
  assert.match(route,/cancel_at_period_end:true/);
  assert.match(route,/CANCELLATION_SCHEDULED/);
  assert.match(route,/cancelEffectiveAt/);
  assert.match(route,/if\(subscription\.cancelAtPeriodEnd\)/);
  assert.match(route,/current paid billing period/);
  assert.match(route,/normally non-refundable and is not prorated/);
});

test("subscription checkout cannot create a duplicate while active, scheduled or past due",()=>{
  const route=readFileSync("app/api/subscriptions/route.ts","utf8");
  assert.match(route,/\["ACTIVE","CANCELLATION_SCHEDULED","PAST_DUE"\]\.includes/);
  assert.match(route,/providerSubscriptionId:null/);
  assert.match(route,/cancelAtPeriodEnd:false/);
});

test("paid Stripe invoice is authoritative for the Monthly Analytics cycle",()=>{
  const webhook=readFileSync("app/api/webhooks/stripe/route.ts","utf8");
  const cron=readFileSync("app/api/cron/monthly/route.ts","utf8");
  assert.match(webhook,/invoice\.paid/);
  assert.match(webhook,/subscriptionId_periodStart/);
  assert.match(webhook,/providerInvoiceId: invoice\.id/);
  assert.match(webhook,/amountPaidCents: invoice\.amount_paid/);
  assert.doesNotMatch(cron,/setUTCDate\(1\)/);
  assert.match(cron,/currentPeriodStart/);
  assert.match(cron,/MONTHLY_CYCLE_RECOVERED/);
});

test("provider cancellation and payment-failure notifications are idempotent",()=>{
  const webhook=readFileSync("app/api/webhooks/stripe/route.ts","utf8");
  assert.match(webhook,/firstCancellation=existing\.status!=="CANCELLED"/);
  assert.match(webhook,/firstFailure=subscription\.status!=="PAST_DUE"/);
  assert.match(webhook,/No further monthly billing will be created/);
});

test("missing customer data has an explicit waiting state and resumes on upload",()=>{
  const admin=readFileSync("app/api/admin/monthly-cycles/[cycleId]/route.ts","utf8");
  const upload=readFileSync("app/api/monthly-cycles/[cycleId]/files/route.ts","utf8");
  assert.match(admin,/WAITING_FOR_CUSTOMER/);
  assert.match(admin,/Record what data or information is needed from the customer/);
  assert.match(upload,/status:"DATA_RECEIVED"/);
  assert.match(upload,/waitingForCustomerAt:null/);
  assert.match(upload,/MONTHLY_DATA_RECEIVED/);
});

test("Averidi non-performance uses case-by-case remedy recording without pretending money moved",()=>{
  const admin=readFileSync("app/api/admin/monthly-cycles/[cycleId]/route.ts","utf8");
  assert.match(admin,/FLAG_SERVICE_ISSUE/);
  assert.match(admin,/REFUND_TO_BE_PROCESSED/);
  assert.match(admin,/CREDIT_TO_BE_APPLIED/);
  assert.match(admin,/resolutionRecordedAt:now,resolutionCompletedAt:null/);
  assert.match(admin,/COMPLETE_RESOLUTION/);
  assert.match(admin,/Record how the refund, credit or other remedy was actually completed/);
  assert.match(admin,/MONTHLY_SERVICE_ISSUE_RESOLUTION_COMPLETED/);
});

test("customer subscription surfaces expose cancellation date, cycle status and no-proration rule",()=>{
  const account=readFileSync("app/account/subscriptions/page.tsx","utf8");
  const workspace=readFileSync("components/order/OrderWorkspace.tsx","utf8");
  assert.match(account,/Cancel at end of paid period/);
  assert.match(account,/normally non-refundable and is not prorated/);
  assert.match(account,/No future monthly billing is due/);
  assert.match(account,/Waiting for your data or information/);
  assert.match(workspace,/Cancellation scheduled/);
  assert.match(workspace,/no further monthly charge should be created/);
  assert.match(workspace,/Planned resolution/);
  assert.match(workspace,/Completed resolution/);
});

test("Monthly Analytics terms stay separate from one-time 24\/72-hour refunds",()=>{
  const terms=readFileSync("app/terms/page.tsx","utf8");
  assert.match(terms,/You may cancel Monthly Analytics at any time/);
  assert.match(terms,/end of the current paid billing period/);
  assert.match(terms,/normally remains non-refundable and is not prorated/);
  assert.match(terms,/Missing customer data does not by itself create a refund/);
  assert.match(terms,/refund, credit or another appropriate documented resolution/);
  assert.match(terms,/not represented as completed until the corresponding financial action has actually been processed/);
});

test("Monthly Analytics service page explains recurring billing and recurring workflow",()=>{
  const page=readFileSync("app/services/[slug]/page.tsx","utf8");
  assert.match(page,/is billed for each paid monthly cycle/);
  assert.match(page,/Each successful monthly payment creates the applicable paid analytics cycle/);
  assert.match(page,/cancel anytime for the end of the current paid period/);
});

test("monthly data uploads use the same validation and operational controls as project uploads",()=>{
  const upload=readFileSync("app/api/monthly-cycles/[cycleId]/files/route.ts","utf8");
  assert.match(upload,/validateUploadFiles/);
  assert.match(upload,/consumeRateLimit\("monthly:upload:/);
  assert.match(upload,/writtenPaths:string\[\]/);
  assert.match(upload,/unlink\(filePath\)/);
  assert.match(upload,/MONTHLY_DATA_RECEIVED/);
});

test("customer subscription payloads omit provider billing identifiers",()=>{
  const route=readFileSync("app/api/account/subscriptions/route.ts","utf8");
  assert.match(route,/select:\{/);
  assert.doesNotMatch(route,/providerSubscriptionId:true/);
  assert.doesNotMatch(route,/providerInvoiceId:true/);
});

test("stale subscription-checkout failures cannot overwrite live lifecycle states",()=>{
  const webhook=readFileSync("app/api/webhooks/stripe/route.ts","utf8");
  assert.match(webhook,/where: \{ id: subscriptionId, status: "PENDING" \}/);
  assert.doesNotMatch(webhook,/status: \{ not: "ACTIVE" \}/);
});

test("a monthly cycle cannot be called delivered without a cycle-specific output",()=>{
  const schema=readFileSync("prisma/schema.prisma","utf8");
  const admin=readFileSync("app/api/admin/monthly-cycles/[cycleId]/route.ts","utf8");
  const delivery=readFileSync("app/api/admin/monthly-cycles/[cycleId]/deliverables/route.ts","utf8");
  assert.match(schema,/role\s+String\s+@default\("INPUT"\)/);
  assert.match(schema,/version\s+Int\s+@default\(1\)/);
  assert.match(admin,/Upload the monthly deliverable before marking this cycle delivered/);
  assert.match(delivery,/role:"DELIVERABLE"/);
  assert.match(delivery,/status:"DELIVERED"/);
  assert.match(delivery,/MONTHLY_DELIVERABLE_UPLOADED/);
});

test("monthly deliverables have a customer-authorized private download route",()=>{
  const download=readFileSync("app/api/monthly-cycles/[cycleId]/deliverables/[fileId]/route.ts","utf8");
  assert.match(download,/role:"DELIVERABLE"/);
  assert.match(download,/getSessionUser/);
  assert.match(download,/getAuthorizedOrder/);
  assert.match(download,/Cache-Control":"private, no-store"/);
});

test("monthly cycle files remain covered by the existing 90-day retention cleanup",()=>{
  const retention=readFileSync("lib/data-retention.ts","utf8");
  const cron=readFileSync("app/api/cron/retention/route.ts","utf8");
  assert.match(retention,/deleteMonthlyCycleData/);
  assert.match(retention,/cycle\.files\.map/);
  assert.match(cron,/deliveredAt: \{ lte: cycleCutoff \}/);
  assert.match(cron,/deleteMonthlyCycleData\(cycle\.id\)/);
});
