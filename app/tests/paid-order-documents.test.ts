import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const schema=fs.readFileSync("prisma/schema.prisma","utf8");
const docs=fs.readFileSync("lib/order-documents.ts","utf8");
const webhook=fs.readFileSync("app/api/webhooks/stripe/route.ts","utf8");
const notifications=fs.readFileSync("lib/notifications.ts","utf8");
const migration=fs.readFileSync("prisma/migrations/20260930050000_postgresql_baseline/migration.sql","utf8");

test("paid professional orders persist one SOW and one receipt",()=>{
  assert.match(schema,/model OrderDocument/);
  assert.match(schema,/@@unique\(\[orderId, type\]\)/);
  assert.match(migration,/CREATE UNIQUE INDEX "OrderDocument_orderId_type_key"/);
  assert.match(docs,/STATEMENT_OF_WORK/);
  assert.match(docs,/PAYMENT_RECEIPT/);
});

test("SOW uses purchased order scope and customer project facts",()=>{
  assert.match(docs,/serviceSlugSnapshot/);
  assert.match(docs,/standardScope/);
  assert.match(docs,/questionnaireResponses/);
  assert.match(docs,/confirmedDeadline/);
  assert.match(docs,/outsideScope/);
  assert.match(docs,/Customer responsibilities/);
  assert.match(docs,/Averidi Terms/);
});

test("receipt is based on the paid invoice and payment record",()=>{
  assert.match(docs,/invoices:\{where:\{status:"PAID"\}/);
  assert.match(docs,/payments:\{where:\{status:"PAID"\}/);
  assert.match(docs,/Payment Receipt/);
  assert.match(docs,/Total paid/);
});

test("documents use the canonical Averidi logo and protected order storage",()=>{
  assert.match(docs,/BRAND\.logoPath/);
  assert.match(docs,/UPLOAD_ROOT/);
  assert.match(docs,/system-documents/);
  assert.doesNotMatch(docs,/public.*system-documents/);
});

test("confirmed one-time payment triggers idempotent document delivery",()=>{
  assert.match(webhook,/sendPaidOrderDocuments\(orderId\)/);
  assert.match(notifications,/sendEmailWithAttachments/);
  assert.match(notifications,/Idempotency-Key/);
  assert.match(docs,/paid-order-documents-/);
  assert.match(docs,/already-sent/);
});
