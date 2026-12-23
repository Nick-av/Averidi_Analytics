import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const quotes=fs.readFileSync("app/account/quotes/page.tsx","utf8");
const accept=fs.readFileSync("app/api/quotes/[quoteId]/accept/route.ts","utf8");
const invoices=fs.readFileSync("app/account/invoices/page.tsx","utf8");
const subscriptions=fs.readFileSync("app/account/subscriptions/page.tsx","utf8");
const subscriptionApi=fs.readFileSync("app/api/account/subscriptions/route.ts","utf8");
const css=fs.readFileSync("app/globals.css","utf8");

test("quotes remain user scoped and acceptance preserves existing order creation",()=>{
 assert.match(quotes,/where:\{userId:user\.id\}/);
 assert.match(accept,/where:\{id:quoteId,userId:u\.id\}/);
 assert.match(accept,/q\.status!=="SENT"/);
 assert.match(accept,/q\.validUntil&&q\.validUntil<new Date\(\)/);
 assert.match(accept,/db\.order\.create/);
 assert.match(accept,/paymentStatus:"UNPAID"/);
});

test("accepted quote browser flow continues into the created project",()=>{
 assert.match(accept,/NextResponse\.redirect\(new URL\("\/orders\/"\+o\.id,req\.url\),303\)/);
 assert.doesNotMatch(accept,/return NextResponse\.json\(\{ok:true,orderId:o\.id/);
});

test("quote cards expose amount validity and customer friendly status",()=>{
 assert.match(quotes,/q\.amountCents\?\?q\.amount\*100/);
 assert.match(quotes,/Valid until/);
 assert.match(quotes,/This quote has expired/);
 assert.match(quotes,/commercial-status/);
});

test("invoice history remains user scoped and only exposes verified project navigation",()=>{
 assert.match(invoices,/where:\{userId:user\.id\}/);
 assert.match(invoices,/dueAt/);
 assert.match(invoices,/paidAt/);
 assert.match(invoices,/href=\{"\/orders\/"\+invoice\.order\.id\}/);
 assert.doesNotMatch(invoices,/Download invoice|Pay invoice/);
});

test("subscriptions preserve lifecycle behavior while presenting billing hierarchy",()=>{
 assert.match(subscriptions,/Current paid period/);
 assert.match(subscriptions,/Cancel at end of paid period/);
 assert.match(subscriptions,/normally non-refundable and is not prorated/);
 assert.match(subscriptions,/Waiting for your data or information/);
 assert.match(subscriptions,/Payment needs attention/);
 assert.match(subscriptions,/subscription-summary/);
 assert.match(subscriptions,/subscription-actions/);
});

test("subscription customer payload still omits provider billing identifiers",()=>{
 assert.match(subscriptionApi,/select:\{/);
 assert.doesNotMatch(subscriptionApi,/providerSubscriptionId:true/);
 assert.doesNotMatch(subscriptionApi,/providerInvoiceId:true/);
});

test("commercial account cards have responsive layouts",()=>{
 assert.match(css,/\.commercial-card\{/);
 assert.match(css,/@media\(max-width:750px\)[\s\S]*?\.commercial-card\{grid-template-columns:1fr\}/);
 assert.match(css,/@media\(max-width:520px\)[\s\S]*?\.subscription-actions\{grid-template-columns:1fr\}/);
});
