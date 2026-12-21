import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyDashboardAffiliateReferralToken } from "../src/features/affiliate/attribution";

test("Dashboard accepts only website-signed affiliate referral claims", () => {
 const previous=process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET;
 const secret="test-dashboard-affiliate-secret-with-more-than-32-bytes";
 process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET=secret;
 try {
  const now=Date.now(),claims={version:1,audience:"averidi-dashboard-signup",clickId:"cm123456789012345678901234",issuedAt:now-1000,clickExpiresAt:now+86400000};
  const payload=Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature=createHmac("sha256",secret).update(payload).digest("hex");
  assert.equal(verifyDashboardAffiliateReferralToken(payload+"."+signature),true);
  assert.equal(verifyDashboardAffiliateReferralToken(payload+"."+signature.slice(1)),false);
 } finally {
  if(previous===undefined)delete process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET;
  else process.env.AVERIDI_DASHBOARD_AFFILIATE_SECRET=previous;
 }
});
