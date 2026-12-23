import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const page = fs.readFileSync("app/support/page.tsx", "utf8");
const form = fs.readFileSync("components/support/SupportForm.tsx", "utf8");
const route = fs.readFileSync("app/api/support/route.ts", "utf8");
const adminRoute = fs.readFileSync("app/api/admin/support/route.ts", "utf8");
const messages = fs.readFileSync("app/account/messages/page.tsx", "utf8");

test("support remains general and directs project-specific communication to Messages", () => {
  assert.match(form, /general help with Averidi/);
  assert.match(form, /specific project, use Messages/);
  assert.doesNotMatch(form, /include the order number/i);
  assert.doesNotMatch(form, /order selector/i);
});

test("authenticated support presentation does not ask for editable identity", () => {
  assert.match(page, /account=\{user\?\{name:user\.name,email:user\.email\}:null\}/);
  assert.match(form, /Submitting as/);
  assert.match(form, /account\?\{subject:form\.subject,body:form\.body\}/);
});

test("authenticated support identity is derived server-side", () => {
  assert.match(route, /const user = await getSessionUser\(\)/);
  assert.match(route, /if \(user\) \{/);
  assert.match(route, /requesterName = user\.name \|\| null/);
  assert.match(route, /requesterEmail = normalizeEmail\(user\.email\)/);
  assert.doesNotMatch(route, /When signed in, use the email address on your account/);
});

test("guest support retains validated name and email", () => {
  assert.match(route, /const name = String\(body\.name \?\? ""\)\.trim\(\)/);
  assert.match(route, /const email = normalizeEmail\(body\.email\)/);
  assert.match(route, /isValidEmail\(email\)/);
  assert.match(form, /autoComplete="name"/);
  assert.match(form, /autoComplete="email"/);
});

test("support security and admin workflow remain intact", () => {
  assert.match(route, /sameOrigin\(req\)/);
  assert.match(route, /consumeRateLimit/);
  assert.match(route, /notifyAdmin/);
  assert.match(adminRoute, /db\.supportTicket\.findMany/);
  assert.match(messages, /project conversations/);
});
