import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PROJECT_DATA_RETENTION_DAYS, projectDataRetentionDueAt } from "../lib/data-retention";

test("project data retention is 90 days from project closure", () => {
  const completedAt = new Date("2026-09-28T12:00:00.000Z");
  assert.equal(PROJECT_DATA_RETENTION_DAYS, 90);
  assert.equal(projectDataRetentionDueAt(completedAt).toISOString(), "2026-12-27T12:00:00.000Z");
});

test("retention lifecycle is persisted separately from business records", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  assert.match(schema, /completedAt\s+DateTime\?/);
  assert.match(schema, /projectDataRetentionDueAt\s+DateTime\?/);
  assert.match(schema, /projectDataRetentionHoldAt\s+DateTime\?/);
  assert.match(schema, /projectDataRetentionHoldReason\s+String\?/);
  assert.match(schema, /projectDataDeletedAt\s+DateTime\?/);
  assert.match(schema, /model DataDeletionRequest/);
  assert.match(schema, /dataDeletedAt\s+DateTime\?/);
});

test("retention deletion removes stored bytes and project file records", () => {
  const retention = readFileSync("lib/data-retention.ts", "utf8");
  assert.match(retention, /unlink\(resolveUploadPath\(storedPath\)\)/);
  assert.match(retention, /tx\.file\.deleteMany/);
  assert.match(retention, /tx\.deliverable\.deleteMany/);
  assert.match(retention, /PROJECT_DATA_DELETED/);
  assert.match(retention, /projectDataRetentionHoldAt: null/);
  assert.match(retention, /db\.cycleFile\.deleteMany/);
});

test("automatic retention is secret-protected and honors holds", () => {
  const cron = readFileSync("app/api/cron/retention/route.ts", "utf8");
  assert.match(cron, /cronSecretReady\(\)/);
  assert.match(cron, /authorization/);
  assert.match(cron, /projectDataRetentionHoldAt: null/);
  assert.match(cron, /projectDataRetentionDueAt: \{ lte: now \}/);
  assert.match(cron, /deleteOrderProjectData/);
  assert.match(cron, /deleteMonthlyCycleData/);
});

test("early deletion requires an authorized closed project and admin approval", () => {
  const customer = readFileSync("app/api/orders/[orderId]/data-deletion/route.ts", "utf8");
  const admin = readFileSync("app/api/admin/orders/[orderId]/data-deletion/route.ts", "utf8");
  assert.match(customer, /sameOrigin\(req\)/);
  assert.match(customer, /getAuthorizedOrder\(req, orderId\)/);
  assert.match(customer, /\["COMPLETED", "CANCELLED"\]/);
  assert.match(admin, /isAdmin\(req\)/);
  assert.match(admin, /deleteOrderProjectData/);
  assert.match(admin, /PROJECT_DATA_DELETION_DECLINED/);
});

test("retention exceptions are auditable and excluded from automatic deletion", () => {
  const route = readFileSync("app/api/admin/orders/[orderId]/retention/route.ts", "utf8");
  assert.match(route, /PROJECT_DATA_RETENTION_HELD/);
  assert.match(route, /PROJECT_DATA_RETENTION_RESCHEDULED/);
  assert.match(route, /projectDataRetentionHoldReason/);
  assert.match(route, /auditLog\.create/);
});

test("closed projects cannot receive new retained project files", () => {
  const upload = readFileSync("app/api/files/route.ts", "utf8");
  const chat = readFileSync("app/api/chat/route.ts", "utf8");
  const adminChat = readFileSync("app/api/admin/orders/[orderId]/messages/route.ts", "utf8");
  const legacyUpload = readFileSync("app/api/files/upload/route.ts", "utf8");
  assert.match(upload, /New project files cannot be added after the project is closed/);
  assert.match(chat, /New project attachments cannot be added after the project is closed/);
  assert.match(adminChat, /New project attachments cannot be added after the project is closed|File attachments are closed for this completed project/);
  assert.doesNotMatch(legacyUpload, /workStatus: "DATA_REVIEW"/);
});


test("customer project responses do not expose internal retention hold reasons or access tokens", () => {
  const api = readFileSync("app/api/orders/[orderId]/route.ts", "utf8");
  const page = readFileSync("app/orders/[orderId]/page.tsx", "utf8");
  assert.match(api, /accessToken: _accessToken/);
  assert.match(api, /projectDataRetentionHoldReason: _holdReason/);
  assert.match(page, /accessToken:_accessToken/);
  assert.match(page, /projectDataRetentionHoldReason:_holdReason/);
  assert.match(page, /OrderWorkspace order=\{\{\.\.\.customerOrder/);
});

test("published policies match the implemented retention and ownership rules", () => {
  const privacy = readFileSync("app/privacy/page.tsx", "utf8");
  const terms = readFileSync("app/terms/page.tsx", "utf8");
  assert.match(privacy, /90 days after the project closes/);
  assert.match(privacy, /different period may apply where required by law/);
  assert.match(privacy, /business records follow separate retention periods/);
  assert.match(terms, /Ownership of customer-specific deliverables created for an order transfers to you automatically upon delivery/);
  assert.match(terms, /normally removed from active project storage 90 days after the project is completed or cancelled/);
});
