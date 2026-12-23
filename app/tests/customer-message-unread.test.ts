import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const schema=fs.readFileSync("prisma/schema.prisma","utf8");
const layout=fs.readFileSync("app/account/layout.tsx","utf8");
const shell=fs.readFileSync("components/account/AccountPortalShell.tsx","utf8");
const messages=fs.readFileSync("app/account/messages/page.tsx","utf8");
const order=fs.readFileSync("app/orders/[orderId]/page.tsx","utf8");
const markRead=fs.readFileSync("app/api/orders/[orderId]/messages/read/route.ts","utf8");
const markReadClient=fs.readFileSync("components/account/MarkOrderMessagesRead.tsx","utf8");
const adminSend=fs.readFileSync("app/api/admin/orders/[orderId]/messages/route.ts","utf8");
const css=fs.readFileSync("app/globals.css","utf8");

test("order messages have explicit customer read state",()=>{
  assert.match(schema,/customerReadAt DateTime\?/);
  assert.match(schema,/@@index\(\[orderId, senderRole, customerReadAt\]\)/);
});

test("customer portal Messages badge counts unread admin order messages only",()=>{
  assert.match(layout,/db\.message\.count/);
  assert.match(layout,/senderRole: "ADMIN", customerReadAt: null/);
  assert.match(shell,/href === "\/account\/messages" && unread > 0/);
  assert.match(shell,/portal-message-badge/);
  assert.doesNotMatch(shell,/unread notification/);
  assert.match(css,/\.portal-message-badge/);
  assert.match(css,/background:#c62828/);
});

test("Messages page shows unread count per order conversation",()=>{
  assert.match(messages,/senderRole:"ADMIN",customerReadAt:null/);
  assert.match(messages,/o\._count\.messages/);
});

test("opening an owned order marks only that order's admin messages read through the authenticated endpoint",()=>{
  assert.match(order,/MarkOrderMessagesRead orderId=\{order\.id\}/);
  assert.match(order,/db\.message\.count\(\{where:\{order:\{userId:sessionUser\.id\},senderRole:"ADMIN",customerReadAt:null\}\}\)/);
  assert.doesNotMatch(order,/db\.message\.updateMany/);
  assert.match(markRead,/sameOrigin\(req\)/);
  assert.match(markRead,/getSessionUser\(\)/);
  assert.match(markRead,/where:\{id:orderId,userId:user\.id\}/);
  assert.match(markRead,/db\.message\.updateMany\(\{where:\{orderId,senderRole:"ADMIN",customerReadAt:null\}/);
  assert.match(markRead,/type:"ADMIN_MESSAGE",readAt:null/);
  assert.match(markReadClient,/fetch\("\/api\/orders\/"\+orderId\+"\/messages\/read",\{method:"POST"\}\)/);
  assert.match(markReadClient,/router\.refresh\(\)/);
});

test("admin message notifications are linked to their order",()=>{
  assert.match(adminSend,/notifyUser\([\s\S]*?"ADMIN_MESSAGE"[\s\S]*?orderId,/);
});
