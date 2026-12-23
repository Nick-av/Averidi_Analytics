import test from "node:test";
import assert from "node:assert/strict";
import {
  hashAffiliatePassword,
  validAffiliatePassword,
  verifyAffiliatePassword,
} from "../lib/affiliate/auth";
import { canAffiliateSignIn, getAffiliatePortalAccess } from "../lib/affiliate/access";

test("affiliate passwords are salted, verifiable, and reject malformed hashes", () => {
  const password = "A-strong-affiliate-password-2026";
  const firstHash = hashAffiliatePassword(password);
  const secondHash = hashAffiliatePassword(password);

  assert.notEqual(firstHash, secondHash);
  assert.equal(verifyAffiliatePassword(password, firstHash), true);
  assert.equal(verifyAffiliatePassword(password, secondHash), true);
  assert.equal(verifyAffiliatePassword("a-different-password", firstHash), false);
  assert.equal(verifyAffiliatePassword(password, "malformed"), false);
  assert.equal(verifyAffiliatePassword(password, "a".repeat(32) + "$" + "b".repeat(128)), false);
});

test("affiliate password policy enforces the configured length bounds", () => {
  assert.equal(validAffiliatePassword("123456789"), false);
  assert.equal(validAffiliatePassword("1234567890"), true);
  assert.equal(validAffiliatePassword("a".repeat(128)), true);
  assert.equal(validAffiliatePassword("a".repeat(129)), false);
});

test("affiliate sign-in explicitly supports all account states while limiting portal access", () => {
  const activatedAt = new Date("2026-11-01T00:00:00.000Z");
  const passwordHash = hashAffiliatePassword("A-strong-affiliate-password-2026");

  assert.equal(getAffiliatePortalAccess("APPROVED"), "FULL");
  assert.equal(getAffiliatePortalAccess("PENDING"), "STATUS_ONLY");
  assert.equal(getAffiliatePortalAccess("REJECTED"), "STATUS_ONLY");
  assert.equal(getAffiliatePortalAccess("SUSPENDED"), "STATUS_ONLY");
  assert.equal(getAffiliatePortalAccess("UNKNOWN"), "DENIED");

  for (const status of ["APPROVED", "PENDING", "REJECTED", "SUSPENDED"]) {
    assert.equal(canAffiliateSignIn(status, activatedAt, passwordHash), true, status + " account can sign in to the appropriate portal view");
    assert.equal(canAffiliateSignIn(status, null, passwordHash), false, status + " account without email activation cannot sign in");
    assert.equal(canAffiliateSignIn(status, activatedAt, null), false, status + " account without a password cannot sign in");
  }
  assert.equal(canAffiliateSignIn("UNKNOWN", activatedAt, passwordHash), false);
});
