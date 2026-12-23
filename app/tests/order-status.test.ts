import test from "node:test";
import assert from "node:assert/strict";
import { canCustomerTransition, assertCustomerTransition } from "../lib/orders/status";

test("does not use customer transitions for initial data or payment", () => {
  assert.equal(canCustomerTransition("DATA_REQUIRED", "READY_FOR_PAYMENT"), false);
  assert.equal(canCustomerTransition("DATA_REQUIRED", "DATA_REVIEW"), false);
});

test("allows delivery approval and revision requests", () => {
  assert.equal(canCustomerTransition("DELIVERED", "COMPLETED"), true);
  assert.equal(canCustomerTransition("DELIVERED", "REVISION_REQUESTED"), true);
});

test("rejects invalid customer transitions", () => {
  assert.equal(canCustomerTransition("COMPLETED", "ANALYSIS"), false);
  assert.throws(
    () => assertCustomerTransition("DATA_REQUIRED", "COMPLETED"),
    /cannot move/,
  );
});
