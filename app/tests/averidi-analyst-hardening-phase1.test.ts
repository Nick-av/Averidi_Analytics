import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ingestAnalystRows } from "../lib/analyst/ingest";

test("exact duplicate business rows are flagged but retained",()=>{
  const d=ingestAnalystRows([
    {date:"2026-01-02",revenue:"100",order_type:"Retail"},
    {date:"2026-01-02",revenue:"100",order_type:"Retail"},
    {date:"2026-01-03",revenue:"50",order_type:"Retail"},
  ]);
  assert.equal(d.rows.length,3);
  assert.equal(d.rows.reduce((sum,row)=>sum+Number(row.revenue),0),250);
  assert.equal(d.profile.removedExactDuplicates,0);
  assert.equal(d.profile.exactDuplicateRowsRetained,1);
  assert.ok(d.transformations.some(t=>t.kind==="EXACT_DUPLICATE_FLAG"&&t.count===1));
  assert.ok(!d.transformations.some(t=>t.kind==="EXACT_DUPLICATE_REMOVAL"));
});

test("ambiguous day-month dates are preserved instead of silently interpreted",()=>{
  const d=ingestAnalystRows([{order_date:"01/02/2026",revenue:10},{order_date:"02/03/2026",revenue:20}]);
  assert.equal(d.columns.find(c=>c.name==="order_date")?.dataType,"TEXT");
  assert.equal(d.rows[0].order_date,"01/02/2026");
  assert.ok(d.transformations.some(t=>t.kind==="AMBIGUOUS_DATE_PRESERVED"&&t.field==="order_date"));
});

test("unambiguous year-first dates remain autonomous and normalize safely",()=>{
  const d=ingestAnalystRows([{order_date:"2026/01/02",revenue:10},{order_date:"2026-02-03",revenue:20}]);
  assert.equal(d.columns.find(c=>c.name==="order_date")?.dataType,"DATE");
  assert.equal(d.rows[0].order_date,"2026-01-02T00:00:00.000Z");
  assert.equal(d.rows[1].order_date,"2026-02-03T00:00:00.000Z");
});

test("type inference evaluates the complete bounded dataset instead of only the first 1000 rows",()=>{
  const rows=Array.from({length:1200},(_,i)=>({mixed:i<1000?String(i):"not-a-number",region:i%2?"East":"West"}));
  const d=ingestAnalystRows(rows);
  assert.equal(d.columns.find(c=>c.name==="mixed")?.dataType,"TEXT");
});

test("semantic reconciliation deactivates every old metric before reactivating current inferred metrics",()=>{
  const semantics=readFileSync("lib/analyst/semantics.ts","utf8");
  assert.match(semantics,/analystMetric\.updateMany\(\{where:\{datasetId\},data:\{active:false,approvedAt:null\}\}\)/);
  assert.match(semantics,/if\(field\.role==="METRIC"\)/);
});

test("Analyst billing stores exact Averidi-managed cents and terminal checkout failures remove pending records",()=>{
  const subscription=readFileSync("app/api/analyst/subscription/route.ts","utf8");
  const webhook=readFileSync("app/api/webhooks/stripe/route.ts","utf8");
  const schema=readFileSync("prisma/schema.prisma","utf8");
  const account=readFileSync("app/api/account/subscriptions/route.ts","utf8");
  assert.match(schema,/amountCents Int\?/);
  assert.match(subscription,/analystBillingAmounts\(service\.price\)/); 
  assert.match(subscription,/unit_amount:amountCents/); 
  assert.match(subscription,/recurring:\{interval:"month"\}/); 
  assert.match(subscription,/service\.price/);
  assert.match(subscription,/amount,amountCents,currency,status:"PENDING"/);
  assert.match(account,/amountCents:true/);
  assert.match(webhook,/SUBSCRIPTION_CHECKOUT_EXPIRED/);
  assert.match(webhook,/SUBSCRIPTION_CHECKOUT_FAILED/);
  assert.match(webhook,/pending\?\.service\.slug === "averidi-analyst"/);
  assert.match(webhook,/subscription\.deleteMany/);
});
