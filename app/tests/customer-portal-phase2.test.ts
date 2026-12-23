import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const messages = fs.readFileSync("app/account/messages/page.tsx", "utf8");
const files = fs.readFileSync("app/account/files/page.tsx", "utf8");
const deliverables = fs.readFileSync("app/account/deliverables/page.tsx", "utf8");
const orderPage = fs.readFileSync("app/orders/[orderId]/page.tsx", "utf8");
const authorization = fs.readFileSync("lib/orders/authorization.ts", "utf8");
const fileRoute = fs.readFileSync("app/api/files/[fileId]/route.ts", "utf8");
const deliverableRoute = fs.readFileSync("app/api/deliverables/[deliverableId]/route.ts", "utf8");

test("authenticated account links do not expose order access tokens", () => {
  assert.match(messages, /href=\{"\/orders\/"\+o\.id\}/);
  assert.match(files, /href=\{"\/api\/files\/"\+f\.id\}/);
  assert.match(deliverables, /href=\{"\/api\/deliverables\/"\+d\.id\}/);
  assert.doesNotMatch(messages, /accessToken|\?token=/);
  assert.doesNotMatch(files, /accessToken|\?token=/);
  assert.doesNotMatch(deliverables, /accessToken|\?token=/);
});

test("session ownership remains the first authorization method", () => {
  const sessionCheck = authorization.indexOf("if (sessionUser)");
  const tokenCheck = authorization.indexOf("const token = getRequestOrderToken");
  assert.ok(sessionCheck >= 0);
  assert.ok(tokenCheck > sessionCheck);
  assert.match(authorization, /method: "session"/);
});

test("external order token fallback remains available", () => {
  assert.match(orderPage, /if\(token\) redirect\("\/api\/orders\/"\+orderId\+"\/access\?token="/);
  assert.match(authorization, /getRequestOrderToken/);
  assert.match(authorization, /method: "token"/);
});

test("protected downloads retain authorization and private no-store caching", () => {
  assert.match(fileRoute, /getAuthorizedOrderForFile/);
  assert.match(fileRoute, /"Cache-Control": "private, no-store"/);
  assert.match(deliverableRoute, /getAuthorizedOrder/);
  assert.match(deliverableRoute, /"Cache-Control": "private, no-store"/);
});
