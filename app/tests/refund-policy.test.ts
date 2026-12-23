import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { refundPolicyAt, remainingRefundableAmount } from "../lib/refunds";

const created=new Date("2026-09-28T00:00:00.000Z");
const atHours=(hours:number)=>new Date(created.getTime()+hours*60*60*1000);

test("refund policy uses exact order-placement boundaries",()=>{
  assert.deepEqual(refundPolicyAt(created,atHours(0),10000),{percentage:100,amount:10000,elapsedHours:0,band:"FULL"});
  assert.equal(refundPolicyAt(created,atHours(24),10000).percentage,100);
  assert.equal(refundPolicyAt(created,new Date(atHours(24).getTime()+1),10000).percentage,50);
  assert.equal(refundPolicyAt(created,atHours(72),10000).percentage,50);
  assert.equal(refundPolicyAt(created,new Date(atHours(72).getTime()+1),10000).percentage,0);
});

test("half refunds preserve cents instead of rounding odd-dollar prices",()=>{
  assert.equal(refundPolicyAt(created,atHours(48),29900).amount,14950);
  assert.equal(refundPolicyAt(created,atHours(48),34900).amount,17450);
  assert.equal(remainingRefundableAmount(29900,14950),14950);
  assert.equal(remainingRefundableAmount(29900,29900),0);
});

test("refund records preserve cent-accurate policy, approval, provider and resolution facts",()=>{
  const schema=readFileSync("prisma/schema.prisma","utf8");
  for(const field of ["paidAmountCents","policyPercentage","policyAmountCents","approvedAmountCents","refundedAmountCents","providerRefundId","paymentRecordId","decisionReason","exceptionReason","resolvedAt"]){
    assert.match(schema,new RegExp(field+"\\s+"));
  }
  assert.match(schema,/cancelledAt\s+DateTime\?/);
  assert.match(schema,/refundedAmountCents\s+Int\s+@default\(0\)/);
  assert.match(schema,/providerPaymentIntentId\s+String\?/);
  assert.match(schema,/orderNumber\s+Int/);
  assert.match(schema,/customerEmail\s+String/);
  assert.match(schema,/order\s+Order\?[^\n]+onDelete:SetNull/);
  assert.match(schema,/user\s+User\?[^\n]+onDelete:SetNull/);
});

test("customer cancellation freezes the policy at request time and stops active work",()=>{
  const route=readFileSync("app/api/refunds/route.ts","utf8");
  assert.match(route,/refundPolicyAt\(order\.createdAt,requestedAt,paidAmountCents\)/);
  assert.match(route,/policyPercentage:policy\.percentage/);
  assert.match(route,/policyAmountCents/);
  assert.match(route,/workStatus:"CANCELLED"/);
  assert.match(route,/projectDataRetentionDueAt\(requestedAt\)/);
  assert.match(route,/CANCELLATION_REFUND_REQUESTED/);
  assert.match(route,/\["DELIVERED","COMPLETED","CANCELLED"\]/);
});

test("admin refund decisions require reasons for rejection and policy exceptions",()=>{
  const route=readFileSync("app/api/admin/refunds/route.ts","utf8");
  assert.match(route,/Record the reason for rejecting/);
  assert.match(route,/Record an exception reason/);
  assert.match(route,/approvedAmountCents!==request\.policyAmountCents/);
  assert.match(route,/REFUND_EXCEPTION_APPROVED/);
  assert.match(route,/idempotencyKey:"averidi-refund-"\+request\.id/);
  assert.match(route,/approvedAmountCents>remainingCents/);
  assert.match(route,/amount:approvedAmountCents/);
});

test("completed refunds update payment, invoice, order and audit records idempotently",()=>{
  const processing=readFileSync("lib/refund-processing.ts","utf8");
  assert.match(processing,/if\(request\.status==="COMPLETED"\)/);
  assert.match(processing,/PARTIALLY_REFUNDED/);
  assert.match(processing,/paymentStatus==="REFUNDED"/);
  assert.match(processing,/REFUND_COMPLETED/);
  assert.match(processing,/refundedAmountCents:amountCents/);
});

test("Stripe payment intent and asynchronous refund status are reconciled",()=>{
  const webhook=readFileSync("app/api/webhooks/stripe/route.ts","utf8");
  assert.match(webhook,/providerPaymentIntentId: stripeId\(session\.payment_intent\)/);
  assert.match(webhook,/refund\.updated/);
  assert.match(webhook,/completeRefund\(request\.id, refund\.id, refund\.amount\)/);
  assert.match(webhook,/REFUND_PROVIDER_FAILED/);
});

test("customer and admin surfaces expose the exact policy and exception path",()=>{
  const workspace=readFileSync("components/order/OrderWorkspace.tsx","utf8");
  const admin=readFileSync("app/admin/refunds/page.tsx","utf8");
  const order=readFileSync("components/order/OrderForm.tsx","utf8");
  const checkout=readFileSync("app/checkout/[orderId]/page.tsx","utf8");
  const terms=readFileSync("app/terms/page.tsx","utf8");
  assert.match(workspace,/100% refund \(0–24 hours\)/);
  assert.match(workspace,/normally no refund after 72 hours/);
  assert.match(admin,/Approve exception amount/);
  assert.match(admin,/step="0.01"/);
  assert.match(admin,/Averidi non-performance/);
  assert.match(order,/timing starts when the order is placed, not when payment is later completed/);
  assert.match(checkout,/policy clock began when this order was placed/);
  assert.match(terms,/100% refund of the one-time project amount actually paid/);
  assert.match(terms,/does not apply to recurring Monthly Analytics subscription charges/);
});

test("free in-scope revisions remain separate from refunds",()=>{
  const terms=readFileSync("app/terms/page.tsx","utf8");
  const workspace=readFileSync("components/order/OrderWorkspace.tsx","utf8");
  assert.match(terms,/Required revisions within the agreed scope are included at no additional charge/);
  assert.match(terms,/new work rather than a paid revision/);
  assert.match(workspace,/free revision process/);
});

test("partial and full refunds cannot reopen one-time checkout or be overwritten by payment webhook replay",()=>{
  const payments=readFileSync("app/api/payments/route.ts","utf8");
  const checkout=readFileSync("app/checkout/[orderId]/page.tsx","utf8");
  const workspace=readFileSync("components/order/OrderWorkspace.tsx","utf8");
  const webhook=readFileSync("app/api/webhooks/stripe/route.ts","utf8");
  assert.match(payments,/\["PAID", "PARTIALLY_REFUNDED", "REFUNDED"\]\.includes\(order\.paymentStatus\)/);
  assert.match(checkout,/\["PAID","PARTIALLY_REFUNDED","REFUNDED"\]\.includes\(order\.paymentStatus\)/);
  assert.match(workspace,/oneTimeSettled=\["PAID","PARTIALLY_REFUNDED","REFUNDED","NOT_APPLICABLE"\]/);
  assert.match(webhook,/paymentStatus: \{ in: \["PENDING", "UNPAID", "FAILED"\] \}/);
  assert.match(webhook,/paymentStatus: \{ in: \["PENDING", "UNPAID"\] \}/);
});

test("customer order payloads do not expose provider refund or payment-record identifiers",()=>{
  const auth=readFileSync("lib/orders/authorization.ts","utf8");
  const page=readFileSync("app/orders/[orderId]/page.tsx","utf8");
  assert.match(auth,/refundRequests: \{ orderBy: \{ createdAt: "desc" \}, select:/);
  assert.match(page,/refundRequests:\{orderBy:\{createdAt:"desc"\},select:/);
  const publicSelect=auth.match(/refundRequests: \{ orderBy:[^\n]+/)?.[0]??"";
  assert.doesNotMatch(publicSelect,/providerRefundId|paymentRecordId|customerEmail/);
});
