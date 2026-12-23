import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  assertDeadlineNotPast,
  parseDeadlineInput,
  standardConfirmedDeadline,
} from "../lib/orders/deadlines";

test("standard one-time work gets a confirmed deadline seven days from order placement", () => {
  const placedAt = new Date("2026-09-28T03:00:00.000Z");
  assert.equal(
    standardConfirmedDeadline(placedAt, "STANDARD", true)?.toISOString(),
    "2026-10-05T03:00:00.000Z",
  );
});

test("specific and flexible timing remain unconfirmed until reviewed", () => {
  const placedAt = new Date("2026-09-28T03:00:00.000Z");
  assert.equal(standardConfirmedDeadline(placedAt, "SPECIFIC", true), null);
  assert.equal(standardConfirmedDeadline(placedAt, "FLEXIBLE", true), null);
  assert.equal(standardConfirmedDeadline(placedAt, "STANDARD", false), null);
});

test("deadline input uses a stable UTC date representation", () => {
  assert.equal(parseDeadlineInput("2026-10-05").toISOString(), "2026-10-05T12:00:00.000Z");
  assert.throws(() => parseDeadlineInput("10/05/2026"), /valid deadline/);
  assert.throws(() => parseDeadlineInput("2026-02-30"), /valid deadline/);
  assert.throws(() => parseDeadlineInput(""), /valid deadline/);
});

test("past deadlines are rejected by the timeline rules", () => {
  assert.throws(
    () => assertDeadlineNotPast(new Date("2026-09-27T12:00:00.000Z"), new Date("2026-09-28T03:00:00.000Z")),
    /past/,
  );
  assert.doesNotThrow(
    () => assertDeadlineNotPast(new Date("2026-09-28T12:00:00.000Z"), new Date("2026-09-28T03:00:00.000Z")),
  );
});

test("phase 4 persists requested, confirmed and commencement dates separately", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  assert.match(schema, /requestedDeadline\s+DateTime\?/);
  assert.match(schema, /confirmedDeadline\s+DateTime\?/);
  assert.match(schema, /commencedAt\s+DateTime\?/);
  assert.match(schema, /model DeadlineExtension/);
  assert.match(schema, /previousDeadline\s+DateTime\?/);
  assert.match(schema, /proposedDeadline\s+DateTime/);
});

test("admin timeline actions are protected and active work requires commencement", () => {
  const deadlineRoute = readFileSync("app/api/admin/orders/[orderId]/deadline/route.ts", "utf8");
  const orderRoute = readFileSync("app/api/admin/orders/[orderId]/route.ts", "utf8");
  const deliverableRoute = readFileSync("app/api/deliverables/route.ts", "utf8");
  assert.match(deadlineRoute, /sameOrigin\(req\)/);
  assert.match(deadlineRoute, /isAdmin\(req\)/);
  assert.match(deadlineRoute, /PROJECT_COMMENCED/);
  assert.match(deadlineRoute, /DEADLINE_EXTENSION_REQUESTED/);
  assert.match(orderRoute, /Commence the project before moving it into active analytical work/);
  assert.match(deliverableRoute, /Commence the project before uploading a deliverable/);
});

test("customer extension response is authorized and acceptance updates the confirmed deadline", () => {
  const route = readFileSync("app/api/orders/[orderId]/deadline-extension/route.ts", "utf8");
  assert.match(route, /getAuthorizedOrder\(req, orderId\)/);
  assert.match(route, /sameOrigin\(req\)/);
  assert.match(route, /DEADLINE_EXTENSION_ACCEPTED/);
  assert.match(route, /confirmedDeadline: extension\.proposedDeadline/);
  assert.match(route, /DEADLINE_EXTENSION_DECLINED/);
});
