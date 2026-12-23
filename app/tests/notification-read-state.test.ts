import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const schema=fs.readFileSync("prisma/schema.prisma","utf8");
const customerChat=fs.readFileSync("app/api/chat/route.ts","utf8");
const adminOrder=fs.readFileSync("app/admin/orders/[orderId]/page.tsx","utf8");
const adminRead=fs.readFileSync("app/api/admin/orders/[orderId]/messages/read/route.ts","utf8");
const adminShell=fs.readFileSync("components/admin/AdminShell.tsx","utf8");
const supportCreate=fs.readFileSync("app/api/support/route.ts","utf8");
const supportAdmin=fs.readFileSync("app/admin/support/page.tsx","utf8");
const supportRead=fs.readFileSync("app/api/admin/support/read/route.ts","utf8");
const migration=fs.readFileSync("prisma/migrations/20260930140000_normalize_message_notification_read_state/migration.sql","utf8");

test("order messages track read state for both customer and admin",()=>{
  assert.match(schema,/customerReadAt DateTime\?/);
  assert.match(schema,/adminReadAt\s+DateTime\?/);
  assert.match(schema,/@@index\(\[orderId, senderRole, adminReadAt\]\)/);
  assert.match(customerChat,/senderRole: "CUSTOMER"/);
  assert.match(adminOrder,/MarkAdminOrderMessagesRead orderId=\{id\}/);
  assert.match(adminRead,/senderRole:"CUSTOMER",adminReadAt:null/);
  assert.match(adminRead,/type:"CUSTOMER_MESSAGE",readAt:null/);
});

test("admin order read endpoint is scoped and updates the shell count immediately",()=>{
  assert.match(adminRead,/sameOrigin\(req\)/);
  assert.match(adminRead,/isAdmin\(req\)/);
  assert.match(adminRead,/where:\{id:orderId\}/);
  assert.match(adminRead,/db\.adminNotification\.count\(\{where:\{readAt:null\}\}\)/);
  assert.match(adminShell,/averidi:admin-notifications/);
});

test("support notifications are linked to their exact ticket",()=>{
  assert.match(schema,/supportTicketId String\?/);
  assert.match(schema,/supportTicket\s+SupportTicket\?/);
  assert.match(schema,/adminNotifications AdminNotification\[\]/);
  assert.match(supportCreate,/ticket\.id/);
  assert.match(supportRead,/supportTicketId,type:"SUPPORT_TICKET",readAt:null/);
});

test("support remains a ticket workflow and handling a ticket clears only its notification",()=>{
  assert.match(supportAdmin,/await markRead\(id\)/);
  assert.match(supportAdmin,/Mark in progress/);
  assert.match(supportAdmin,/Mark resolved/);
  assert.match(supportAdmin,/Close/);
  assert.doesNotMatch(supportAdmin,/Message the customer|Send message/);
  assert.doesNotMatch(supportRead,/id==="all"/);
});

test("migration is additive and preserves existing read data",()=>{
  assert.match(migration,/ADD COLUMN "adminReadAt"/);
  assert.match(migration,/ADD COLUMN "supportTicketId"/);
  assert.doesNotMatch(migration,/DROP TABLE|DROP COLUMN|DELETE FROM|TRUNCATE/i);
});
