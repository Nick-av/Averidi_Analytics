import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const chat=fs.readFileSync("app/api/chat/route.ts","utf8");
const shell=fs.readFileSync("components/admin/AdminShell.tsx","utf8");
const home=fs.readFileSync("app/admin/page.tsx","utf8");
const orders=fs.readFileSync("app/admin/orders/page.tsx","utf8");
const detail=fs.readFileSync("app/admin/orders/[orderId]/page.tsx","utf8");

test("customer order messages create admin notifications",()=>{
  assert.match(chat,/notifyAdmin\(/);
  assert.match(chat,/"CUSTOMER_MESSAGE"/);
  assert.match(chat,/authorized\.order\.id/);
});

test("admin shell surfaces unread notifications while admin is working",()=>{
  assert.match(shell,/fetch\("\/api\/admin\/notifications"/);
  assert.match(shell,/setInterval/);
  assert.match(shell,/unreadNotifications/);
  assert.match(shell,/admin-nav-badge/);
});

test("admin notifications link order messages back to the order conversation",()=>{
  assert.match(home,/orderId\?:string\|null/);
  assert.match(home,/href=\{"\/admin\/orders\/"\+x\.orderId\}/);
  assert.match(home,/Open order conversation/);
  assert.match(home,/Mark all read/);
});

test("admin order surfaces distinguish uploaded data from workflow state",()=>{
  assert.match(orders,/workStatus==="DATA_REQUIRED"&&order\.files\.length>0\?"Data received — awaiting commencement"/);
  assert.match(detail,/workStatus==="DATA_REQUIRED"&&o\.files\.length>0\?"Data received — awaiting commencement"/);
  assert.match(detail,/DATA RECEIVED — AWAITING COMMENCEMENT/);
});
