import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const schema=fs.readFileSync("prisma/schema.prisma","utf8");
const receipts=fs.readFileSync("lib/payment-receipts.ts","utf8");
const webhook=fs.readFileSync("app/api/webhooks/stripe/route.ts","utf8");
const migration=fs.readFileSync("prisma/migrations/20260930050000_postgresql_baseline/migration.sql","utf8");

test("subscription payment receipts are immutable per provider payment",()=>{
  assert.match(schema,/model PaymentReceipt/);
  assert.match(schema,/providerPaymentId String\s+@unique/);
  assert.match(schema,/receiptNumber\s+String\s+@unique/);
  assert.match(migration,/PaymentReceipt_providerPaymentId_key/);
  assert.match(receipts,/findUnique\(\{where:\{providerPaymentId/);
  assert.match(receipts,/already-sent/);
});

test("every successful subscription invoice uses the shared receipt workflow",()=>{
  assert.match(webhook,/event\.type === "invoice\.paid" \|\| event\.type === "invoice\.payment_succeeded"/);
  assert.match(webhook,/sendSubscriptionPaymentReceipt\(\{/);
  assert.doesNotMatch(webhook,/service\.slug==="averidi-analyst"\)\s*await sendSubscriptionPaymentReceipt/);
  assert.doesNotMatch(webhook,/service\.slug==="monthly-analytics"\)\s*await sendSubscriptionPaymentReceipt/);
});

test("subscription receipt preserves cents and billing period",()=>{
  assert.match(webhook,/amountCents: invoice\.amount_paid \?\? subscription\.amountCents \?\? subscription\.amount \* 100/);
  assert.match(webhook,/periodStart: period\.start/);
  assert.match(webhook,/periodEnd: period\.end/);
  assert.match(receipts,/amountCents/);
  assert.match(receipts,/Billing period/);
});

test("subscription receipt starts with exactly one initialized PDF page",()=>{
  assert.match(receipts,/let page!:PDFPage;let y=0;/);
  assert.doesNotMatch(receipts,/let page:PDFPage=pdf\.addPage/);
  const beforeNewPage=receipts.slice(0,receipts.indexOf("newPage();pdf.setTitle"));
  assert.equal((beforeNewPage.match(/pdf\.addPage\(\[W,H\]\)/g)||[]).length,1);
});

test("durable document paths are excluded from Turbopack project tracing",()=>{
  const orderDocs=fs.readFileSync("lib/order-documents.ts","utf8");
  assert.match(receipts,/path\.resolve\(\/\*turbopackIgnore: true\*\/ root\)/);
  assert.match(orderDocs,/path\.resolve\(\/\*turbopackIgnore: true\*\/ root\)/);
});

test("subscription receipt is branded, stored, emailed and audited",()=>{
  assert.match(receipts,/BRAND\.logoPath/);
  assert.match(receipts,/UPLOAD_ROOT/);
  assert.match(receipts,/sendEmailWithAttachments/);
  assert.match(receipts,/payment-receipt-/);
  assert.match(receipts,/PAYMENT_RECEIPT_SENT/);
  assert.match(receipts,/refund or later adjustment/i);
});

test("professional SOW workflow remains separate from universal subscription receipts",()=>{
  const orderDocs=fs.readFileSync("lib/order-documents.ts","utf8");
  assert.match(orderDocs,/buildStatementOfWork/);
  assert.match(orderDocs,/PAYMENT_RECEIPT/);
  assert.match(webhook,/sendPaidOrderDocuments\(orderId\)/);
});
