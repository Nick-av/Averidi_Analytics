import assert from "node:assert/strict";
import test from "node:test";
import { analystBillingAmounts } from "../lib/analyst/pricing";

test("Averidi Analyst founding price bills exactly $9.99", () => {
  assert.deepEqual(analystBillingAmounts(999), { amountCents: 999, amount: 10 });
});

test("Analyst pricing rejects invalid cent values", () => {
  for (const value of [0, -1, 9.99, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => analystBillingAmounts(value), RangeError);
  }
});
