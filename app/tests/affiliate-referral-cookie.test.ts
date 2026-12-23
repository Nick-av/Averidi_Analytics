import test from "node:test";
import assert from "node:assert/strict";
import {
  AFFILIATE_REFERRAL_COOKIE,
  createAffiliateReferralCookieValue,
  getAffiliateClickIdFromRequest,
  readAffiliateReferralCookieValue,
} from "../lib/affiliate/cookies";

test("affiliate referral cookies are signed and expose only an unexpired click id", () => {
  const previousSecret = process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN = "affiliate-cookie-test-secret-at-least-32-characters";
  try {
    const expiresAt = new Date(Date.now() + 60_000);
    const value = createAffiliateReferralCookieValue("click_test_123", expiresAt);
    assert.equal(readAffiliateReferralCookieValue(value)?.clickId, "click_test_123");

    const request = new Request("https://www.averidi.com/", {
      headers: { cookie: AFFILIATE_REFERRAL_COOKIE + "=" + encodeURIComponent(value) },
    });
    assert.equal(getAffiliateClickIdFromRequest(request), "click_test_123");

    const tampered = value.replace("click_test_123", "click_test_456");
    assert.equal(readAffiliateReferralCookieValue(tampered), null);
    assert.equal(readAffiliateReferralCookieValue(value, expiresAt.getTime()), null);
    assert.equal(readAffiliateReferralCookieValue("not-a-valid-cookie"), null);
  } finally {
    if (previousSecret === undefined) delete process.env.ADMIN_TOKEN;
    else process.env.ADMIN_TOKEN = previousSecret;
  }
});

test("affiliate referral cookies fail closed when signing is not configured", () => {
  const previousSecret = process.env.ADMIN_TOKEN;
  delete process.env.ADMIN_TOKEN;
  try {
    assert.throws(() => createAffiliateReferralCookieValue("click_test_123", new Date(Date.now() + 60_000)));
    assert.equal(readAffiliateReferralCookieValue("click_test_123.9999999999999." + "a".repeat(64)), null);
  } finally {
    if (previousSecret !== undefined) process.env.ADMIN_TOKEN = previousSecret;
  }
});
