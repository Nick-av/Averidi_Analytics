import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NDA_MAX_FILE_SIZE, NDA_SOURCES, sanitizeNdaVersion } from "../lib/nda";

test("NDA documents have an isolated contractual storage model", () => {
  const schema=readFileSync("prisma/schema.prisma","utf8");
  assert.match(schema,/model NdaDocument/);
  assert.match(schema,/ndaDocuments\s+NdaDocument\[\]/);
  assert.match(schema,/userId\s+String\?/);
  assert.match(schema,/leadId\s+String\?/);
  assert.match(schema,/lead\s+Lead\?/);
  assert.match(schema,/counterpartyName\s+String/);
  assert.match(schema,/counterpartyEmail\s+String/);
  assert.match(schema,/onDelete: SetNull/);
  assert.match(schema,/signedByAveridiAt\s+DateTime\?/);
  assert.match(schema,/signedByCustomerAt\s+DateTime\?/);
  assert.match(schema,/recipientEmail\s+String\?/);
  assert.match(schema,/supersededAt\s+DateTime\?/);
});

test("NDA storage is PDF-only, bounded and separate from project order storage", () => {
  const helper=readFileSync("lib/nda.ts","utf8");
  assert.equal(NDA_MAX_FILE_SIZE,10*1024*1024);
  assert.match(helper,/uploads", "nda", userId/);
  assert.match(helper,/validateFileSignature\("\.pdf"/);
  assert.match(helper,/NDA documents must be uploaded as PDF files/);
  assert.equal(sanitizeNdaVersion("  2026-09  "),"2026-09");
});

test("NDA workflow models standard, countersigned and customer-provided documents", () => {
  assert.deepEqual([...NDA_SOURCES],[
    "STANDARD_MUTUAL_SIGNED_BY_AVERIDI",
    "STANDARD_MUTUAL_COUNTERSIGNED",
    "CUSTOMER_PROVIDED",
    "CUSTOMER_PROVIDED_SIGNED_BY_AVERIDI",
  ]);
  const route=readFileSync("app/api/admin/customers/[userId]/nda/route.ts","utf8");
  assert.match(route,/STANDARD_MUTUAL_COUNTERSIGNED/);
  assert.match(route,/Accept the customer-provided NDA/);
  assert.match(route,/NDA_DOCUMENT_SUPERSEDED/);
  assert.match(route,/Record a reason when declining/);
});

test("NDA mutations and downloads require admin authorization", () => {
  const route=readFileSync("app/api/admin/customers/[userId]/nda/route.ts","utf8");
  const download=readFileSync("app/api/admin/customers/[userId]/nda/[ndaId]/route.ts","utf8");
  const send=readFileSync("app/api/admin/customers/[userId]/nda/[ndaId]/send/route.ts","utf8");
  assert.match(route,/isAdmin\(req\)/);
  assert.match(route,/sameOrigin\(req\)/);
  assert.match(download,/isAdmin\(req\)/);
  assert.match(download,/Cache-Control":"private, no-store"/);
  assert.match(send,/isAdmin\(req\)/);
  assert.match(send,/sameOrigin\(req\)/);
});

test("signed NDA email is sent only to the registered customer email with the PDF attached", () => {
  const send=readFileSync("app/api/admin/customers/[userId]/nda/[ndaId]/send/route.ts","utf8");
  const notifications=readFileSync("lib/notifications.ts","utf8");
  assert.match(send,/sendEmailWithAttachment\(user\.email/);
  assert.match(send,/recipientEmail:user\.email/);
  assert.match(send,/NDA_SENT/);
  assert.match(send,/NDA_EMAIL_FAILED/);
  assert.match(notifications,/attachments:/);
  assert.match(notifications,/content\.toString\("base64"\)/);
});

test("admin UI confirms recipient and version before sending a signed NDA", () => {
  const page=readFileSync("app/admin/customers/page.tsx","utf8");
  assert.match(page,/Send Signed NDA/);
  assert.match(page,/registered email/);
  assert.match(page,/document\.version/);
  assert.match(page,/selected\.email/);
  assert.match(page,/Accept for signing/);
  assert.match(page,/Supersede/);
});

test("published legal pages distinguish optional NDA terms from baseline confidentiality and retention", () => {
  const terms=readFileSync("app/terms/page.tsx","utf8");
  const privacy=readFileSync("app/privacy/page.tsx","utf8");
  assert.match(terms,/non-disclosure agreement is optional/);
  assert.match(terms,/customer-provided terms apply only if Averidi accepts them in writing/);
  assert.match(privacy,/NDA records and signed NDA PDFs are treated as contractual\/confidentiality records/);
  assert.match(privacy,/not automatically deleted on the 90-day project-data schedule/);
});

test("repository NDA template cannot be mistaken for an execution-ready agreement", () => {
  const template=readFileSync("legal/standard-mutual-nda-template.md","utf8");
  assert.match(template,/DRAFT — REQUIRES PROFESSIONAL LEGAL REVIEW/);
  assert.match(template,/\[AVERIDI LEGAL ENTITY\]/);
  assert.match(template,/\[GOVERNING JURISDICTION\]/);
  assert.match(template,/The application must not generate or send this Markdown file as an executed NDA/);
});

test("NDA workflow also supports pre-order leads", () => {
  const route=readFileSync("app/api/admin/leads/[leadId]/nda/route.ts","utf8");
  const send=readFileSync("app/api/admin/leads/[leadId]/nda/[ndaId]/send/route.ts","utf8");
  const page=readFileSync("app/admin/leads/page.tsx","utf8");
  assert.match(route,/leadId/);
  assert.match(route,/sameOrigin\(req\)/);
  assert.match(route,/LEAD_NDA_DOCUMENT_UPLOADED/);
  assert.match(send,/sendEmailWithAttachment\(lead\.email/);
  assert.match(send,/LEAD_NDA_SENT/);
  assert.match(page,/before consultation, quoting, account creation, ordering or data transfer/);
  assert.match(page,/Send Signed NDA/);
});
