import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const notifications = readFileSync("lib/notifications.ts", "utf8");

test("customer name lookup covers registered users and pre-order leads", () => {
  assert.match(notifications, /db\.user\.findFirst\([\s\S]*role:\{not:"ADMIN"\}/);
  assert.match(notifications, /db\.lead\.findFirst\(/);
});

test("every automated email transport formats the body for the recipient", () => {
  const formatterCalls = notifications.match(/await formatEmailForRecipient\(to,text\)/g) ?? [];
  assert.equal(formatterCalls.length, 3);
  assert.doesNotMatch(notifications, /text:appendAutomatedEmailSignature\(text\)/);
});
