import test from "node:test";
import assert from "node:assert/strict";
import {
  affiliateCurrencyExponent,
  decimalAmountToMinor,
} from "../lib/affiliate/commissions";

test("affiliate money conversion respects currency minor-unit precision", () => {
  assert.equal(affiliateCurrencyExponent("USD"), 2);
  assert.equal(affiliateCurrencyExponent("JPY"), 0);
  assert.equal(affiliateCurrencyExponent("KWD"), 3);
  assert.equal(decimalAmountToMinor("12.34", "USD"), BigInt(1234));
  assert.equal(decimalAmountToMinor("12", "JPY"), BigInt(12));
  assert.equal(decimalAmountToMinor("1.234", "KWD"), BigInt(1234));
  assert.equal(decimalAmountToMinor("12.340", "USD"), BigInt(1234));
});

test("affiliate money conversion rejects malformed or over-precise amounts", () => {
  assert.throws(() => decimalAmountToMinor("-1.00", "USD"));
  assert.throws(() => decimalAmountToMinor("1.001", "USD"));
  assert.throws(() => decimalAmountToMinor("1.2.3", "USD"));
  assert.throws(() => decimalAmountToMinor("1.00", "INVALID"));
  assert.throws(() => affiliateCurrencyExponent("US"));
});
