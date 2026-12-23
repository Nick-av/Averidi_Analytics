import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("guest order form creates credentials and collects phone",()=>{
 const form=readFileSync("components/order/OrderForm.tsx","utf8");
 assert.match(form,/Phone number/);
 assert.match(form,/type="tel"/);
 assert.match(form,/Create your customer account/);
 assert.match(form,/order-password/);
 assert.match(form,/order-confirm-password/);
 assert.match(form,/The passwords do not match\. Enter the same password in both fields\./);
 assert.match(form,/initialCustomer\?undefined:form\.password/);
});

test("signed-in order pages preload customer identity",()=>{
 const general=readFileSync("app/order/page.tsx","utf8");
 const service=readFileSync("app/order/[serviceSlug]/page.tsx","utf8");
 assert.match(general,/getSessionUser\(\)/);
 assert.match(general,/initialCustomer=/);
 assert.match(service,/getSessionUser\(\)/);
 assert.match(service,/initialCustomer=/);
});

test("order API enforces and hashes credentials for a new customer",()=>{
 const route=readFileSync("app/api/orders/route.ts","utf8");
 const create=readFileSync("lib/orders/create.ts","utf8");
 assert.match(route,/isValidPassword\(password\)/);
 assert.match(route,/password !== confirmPassword/);
 assert.match(route,/hashPassword\(password\)/);
 assert.match(create,/passwordHash: newAccount\.passwordHash/);
 assert.match(create,/phone, passwordHash/);
 assert.match(create,/user && newAccount/);
 assert.match(create,/tx\.user\.update\(\{ where: \{ id: user\.id \}, data: \{ name, phone \} \}\)/);
});

test("new order accounts receive the existing email verification flow",()=>{
 const route=readFileSync("app/api/orders/route.ts","utf8");
 assert.match(route,/verificationToken\.create/);
 assert.match(route,/expiresAt: new Date\(Date\.now\(\) \+ 86400000\)/);
 assert.match(route,/Verify your account/);
 assert.match(route,/createSession\(result\.order\.userId\)/);
});

test("existing account collision protection remains in place",()=>{
 const route=readFileSync("app/api/orders/route.ts","utf8");
 assert.match(route,/code: "ACCOUNT_EXISTS"/);
 assert.match(route,/Please sign in to continue/);
});
