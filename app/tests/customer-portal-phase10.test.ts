import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const dashboard=fs.readFileSync("app/account/page.tsx","utf8");
const notifications=fs.readFileSync("components/account/DashboardNotifications.tsx","utf8");
const notificationApi=fs.readFileSync("app/api/notifications/route.ts","utf8");
const accountLayout=fs.readFileSync("app/account/layout.tsx","utf8");
const supportLayout=fs.readFileSync("app/support/layout.tsx","utf8");
const authorization=fs.readFileSync("lib/orders/authorization.ts","utf8");
const analyst=fs.readFileSync("app/account/analyst/page.tsx","utf8");
const subscriptions=fs.readFileSync("app/account/subscriptions/page.tsx","utf8");

test("dashboard primary action follows the real customer lifecycle",()=>{
 assert.match(dashboard,/paymentRequired\?\{href:"\/checkout\/"\+paymentRequired\.id,label:"Complete payment"\}/);
 assert.match(dashboard,/current\?\{href:"\/orders\/"\+current\.id,label:"Open active project"\}/);
 assert.match(dashboard,/orders\.length===0\?\{href:"\/order",label:"Place an order"\}/);
 assert.match(dashboard,/completed\.length\?\{href:"\/order",label:"Place another order"\}/);
});

test("dashboard notifications can be consumed and stay user scoped",()=>{
 assert.match(dashboard,/DashboardNotifications initial=\{notes\}/);
 assert.match(notifications,/fetch\("\/api\/notifications"/);
 assert.match(notifications,/Mark all read/);
 assert.match(notifications,/Mark read/);
 assert.match(notifications,/router\.refresh\(\)/);
 assert.match(notifications,/href=\{"\/orders\/"\+n\.orderId\}/);
 assert.match(notificationApi,/where:\{id:String\(id\),userId:user\.id\}/);
 assert.match(notificationApi,/where:\{userId:user\.id,readAt:null\}/);
});

test("private account and support surfaces remain excluded from indexing",()=>{
 assert.match(accountLayout,/robots: \{ index: false, follow: false \}/);
 assert.match(supportLayout,/robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
});

test("order authorization keeps session ownership before external token fallback",()=>{
 const session=authorization.indexOf("if (sessionUser)");
 const token=authorization.indexOf("const token = getRequestOrderToken");
 assert.ok(session>=0&&token>session);
 assert.match(authorization,/where: \{ id: orderId, userId \}/);
});

test("Analyst-only and human-service subscription paths remain separate",()=>{
 assert.match(subscriptions,/s\.service\.slug==="averidi-analyst"/);
 assert.match(subscriptions,/s\.service\.slug==="monthly-analytics"/);
 assert.match(analyst,/Averidi Analyst/);
 assert.match(analyst,/You are not expected to clean columns, configure a schema or choose technical methods/);
});
