import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { db } from "../lib/db/prisma";
import { getAffiliatePortalAccess } from "../lib/affiliate/access";

test("affiliate lifecycle keeps status access explicit and invalidates sessions on suspension", async () => {
  const suffix = randomUUID().replace(/-/g, "");
  const email = "affiliate-lifecycle-" + suffix + "@example.com";
  let affiliateId: string | null = null;
  let sessionId: string | null = null;
  let termsAcceptanceId: string | null = null;

  try {
    const settings = await db.affiliateProgramSettings.upsert({
      where: { id: "default" },
      create: { id: "default" },
      update: {},
      select: { termsVersion: true },
    });
    const affiliate = await db.affiliate.create({
      data: {
        name: "Lifecycle Test Affiliate",
        email,
        status: "PENDING",
        passwordHash: "test-password-hash",
        activatedAt: new Date(),
        referralCode: "L" + suffix.slice(0, 11).toUpperCase(),
        termsVersion: settings.termsVersion,
        termsAcceptedAt: new Date(),
      },
    });
    affiliateId = affiliate.id;

    assert.equal(getAffiliatePortalAccess(affiliate.status), "STATUS_ONLY");

    const acceptance = await db.affiliateTermsAcceptance.create({
      data: {
        affiliateId: affiliate.id,
        version: settings.termsVersion,
        source: "TEST_FIXTURE",
      },
    });
    termsAcceptanceId = acceptance.id;

    await db.affiliate.update({
      where: { id: affiliate.id },
      data: { status: "APPROVED", approvedAt: new Date() },
    });
    const approved = await db.affiliate.findUniqueOrThrow({
      where: { id: affiliate.id },
      select: { status: true, termsVersion: true, termsAcceptedAt: true },
    });
    assert.equal(approved.status, "APPROVED");
    assert.equal(approved.termsVersion, settings.termsVersion);
    assert.ok(approved.termsAcceptedAt);
    assert.equal(getAffiliatePortalAccess(approved.status), "FULL");

    const session = await db.affiliateSession.create({
      data: {
        affiliateId: affiliate.id,
        tokenHash: createHash("sha256").update("lifecycle-session-" + suffix).digest("hex"),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    sessionId = session.id;

    await db.$transaction(async (tx) => {
      await tx.affiliate.update({
        where: { id: affiliate.id },
        data: { status: "SUSPENDED", suspendedAt: new Date() },
      });
      await tx.affiliateSession.deleteMany({ where: { affiliateId: affiliate.id } });
    });

    const suspended = await db.affiliate.findUniqueOrThrow({
      where: { id: affiliate.id },
      select: { status: true },
    });
    assert.equal(suspended.status, "SUSPENDED");
    assert.equal(getAffiliatePortalAccess(suspended.status), "STATUS_ONLY");
    assert.equal(await db.affiliateSession.count({ where: { affiliateId: affiliate.id } }), 0);

    await db.affiliate.update({
      where: { id: affiliate.id },
      data: { status: "APPROVED", suspendedAt: null, approvedAt: new Date() },
    });
    const reinstated = await db.affiliate.findUniqueOrThrow({
      where: { id: affiliate.id },
      select: { status: true },
    });
    assert.equal(reinstated.status, "APPROVED");
    assert.equal(getAffiliatePortalAccess(reinstated.status), "FULL");

    await db.affiliate.update({
      where: { id: affiliate.id },
      data: { status: "REJECTED", rejectedAt: new Date() },
    });
    const rejected = await db.affiliate.findUniqueOrThrow({
      where: { id: affiliate.id },
      select: { status: true },
    });
    assert.equal(rejected.status, "REJECTED");
    assert.equal(getAffiliatePortalAccess(rejected.status), "STATUS_ONLY");
  } finally {
    if (affiliateId) {
      await db.affiliateSession.deleteMany({ where: { affiliateId } });
      await db.affiliateTermsAcceptance.deleteMany({ where: { affiliateId } });
      await db.affiliate.delete({ where: { id: affiliateId } }).catch(() => {});
    }
    if (sessionId) await db.affiliateSession.deleteMany({ where: { id: sessionId } });
    if (termsAcceptanceId) await db.affiliateTermsAcceptance.deleteMany({ where: { id: termsAcceptanceId } });
  }
});
