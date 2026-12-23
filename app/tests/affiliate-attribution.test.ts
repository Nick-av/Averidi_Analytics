import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "crypto";
import { db } from "../lib/db/prisma";
import { activeAffiliateClick, attachAffiliateReferral, linkAffiliateAccountToUser } from "../lib/affiliate/referrals";

test("affiliate attribution keeps the first valid click and links an application to its account", async () => {
  const suffix = randomUUID().replace(/-/g, "");
  const customerEmail = "affiliate-customer-" + suffix + "@example.com";
  const applicantEmail = "affiliate-applicant-" + suffix + "@example.com";
  let customerId: string | null = null;
  let applicantUserId: string | null = null;
  let suspendedCustomerId: string | null = null;
  let affiliateId: string | null = null;
  let secondAffiliateId: string | null = null;
  const clickIds: string[] = [];
  const acceptedTermsAffiliateIds: string[] = [];

  try {
    const programSettings = await db.affiliateProgramSettings.upsert({
      where: { id: "default" },
      create: { id: "default" },
      update: {},
      select: { termsVersion: true },
    });
    const acceptedAt = new Date();
    const customer = await db.user.create({ data: { name: "Referral Customer", email: customerEmail } });
    customerId = customer.id;

    const affiliate = await db.affiliate.create({
      data: {
        name: "Approved Partner",
        email: "affiliate-owner-" + suffix + "@example.com",
        status: "APPROVED",
        referralCode: "T" + suffix.slice(0, 11).toUpperCase(),
        termsVersion: programSettings.termsVersion,
        termsAcceptedAt: acceptedAt,
      },
    });
    affiliateId = affiliate.id;
    await db.affiliateTermsAcceptance.create({ data: { affiliateId: affiliate.id, version: programSettings.termsVersion, acceptedAt, source: "TEST_FIXTURE" } });
    acceptedTermsAffiliateIds.push(affiliate.id);

    const secondAffiliate = await db.affiliate.create({
      data: {
        name: "Second Approved Partner",
        email: "affiliate-second-owner-" + suffix + "@example.com",
        status: "APPROVED",
        referralCode: "S" + suffix.slice(0, 11).toUpperCase(),
        termsVersion: programSettings.termsVersion,
        termsAcceptedAt: acceptedAt,
      },
    });
    secondAffiliateId = secondAffiliate.id;
    await db.affiliateTermsAcceptance.create({ data: { affiliateId: secondAffiliate.id, version: programSettings.termsVersion, acceptedAt, source: "TEST_FIXTURE" } });
    acceptedTermsAffiliateIds.push(secondAffiliate.id);

    const firstClick = await db.affiliateClick.create({
      data: {
        affiliateId: affiliate.id,
        visitorKeyHash: createHash("sha256").update("first-" + suffix).digest("hex"),
        landingPath: "/",
        attributionExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    clickIds.push(firstClick.id);

    const secondClick = await db.affiliateClick.create({
      data: {
        affiliateId: secondAffiliate.id,
        visitorKeyHash: createHash("sha256").update("second-" + suffix).digest("hex"),
        landingPath: "/",
        attributionExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    clickIds.push(secondClick.id);

    const firstReferral = await db.$transaction((tx) => attachAffiliateReferral(tx, customer.id, firstClick.id));
    assert.ok(firstReferral);

    const repeatedAttribution = await db.$transaction((tx) => attachAffiliateReferral(tx, customer.id, secondClick.id));
    assert.equal(repeatedAttribution?.id, firstReferral.id);

    const storedReferral = await db.affiliateReferral.findUnique({ where: { customerUserId: customer.id } });
    assert.equal(storedReferral?.clickId, firstClick.id);
    assert.equal(storedReferral?.affiliateId, affiliate.id);

    const applicant = await db.affiliate.create({
      data: {
        name: "Applicant",
        email: applicantEmail,
        status: "PENDING",
        referralCode: "P" + suffix.slice(0, 11).toUpperCase(),
      },
    });
    const applicantUser = await db.user.create({ data: { name: "Applicant", email: applicantEmail } });
    applicantUserId = applicantUser.id;

    const unverifiedLink = await db.$transaction((tx) => linkAffiliateAccountToUser(tx, applicantUser.id, applicantUser.email));
    assert.equal(unverifiedLink, null);

    await db.user.update({
      where: { id: applicantUser.id },
      data: { emailVerifiedAt: new Date() },
    });
    const linked = await db.$transaction((tx) => linkAffiliateAccountToUser(tx, applicantUser.id, applicantUser.email));
    assert.equal(linked?.id, applicant.id);
    assert.equal(linked?.userId, applicantUser.id);

    const expiredClick = await db.affiliateClick.create({
      data: {
        affiliateId: affiliate.id,
        visitorKeyHash: createHash("sha256").update("expired-" + suffix).digest("hex"),
        landingPath: "/",
        attributionExpiresAt: new Date(Date.now() - 1000),
      },
    });
    clickIds.push(expiredClick.id);
    const expiredReferral = await db.$transaction((tx) => attachAffiliateReferral(tx, applicantUser.id, expiredClick.id));
    assert.equal(expiredReferral, null);

    const suspendedClick = await db.affiliateClick.create({
      data: {
        affiliateId: affiliate.id,
        visitorKeyHash: createHash("sha256").update("suspended-" + suffix).digest("hex"),
        landingPath: "/",
        attributionExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    clickIds.push(suspendedClick.id);
    await db.affiliate.update({ where: { id: affiliate.id }, data: { status: "SUSPENDED" } });

    assert.equal(await activeAffiliateClick(suspendedClick.id), null);
    const suspendedCustomer = await db.user.create({
      data: { name: "Suspended Referral Customer", email: "affiliate-suspended-" + suffix + "@example.com" },
    });
    suspendedCustomerId = suspendedCustomer.id;
    const suspendedReferral = await db.$transaction((tx) => attachAffiliateReferral(tx, suspendedCustomer.id, suspendedClick.id));
    assert.equal(suspendedReferral, null);
  } finally {
    const customerReferrals = customerId
      ? await db.affiliateReferral.deleteMany({ where: { customerUserId: customerId } })
      : null;
    const applicantReferrals = applicantUserId
      ? await db.affiliateReferral.deleteMany({ where: { customerUserId: applicantUserId } })
      : null;
    const suspendedCustomerReferrals = suspendedCustomerId
      ? await db.affiliateReferral.deleteMany({ where: { customerUserId: suspendedCustomerId } })
      : null;
    void customerReferrals;
    void applicantReferrals;
    void suspendedCustomerReferrals;
    if (acceptedTermsAffiliateIds.length) await db.affiliateTermsAcceptance.deleteMany({ where: { affiliateId: { in: acceptedTermsAffiliateIds } } });
    if (clickIds.length) await db.affiliateClick.deleteMany({ where: { id: { in: clickIds } } });
    if (affiliateId) await db.affiliate.deleteMany({ where: { id: affiliateId } });
    if (secondAffiliateId) await db.affiliate.deleteMany({ where: { id: secondAffiliateId } });
    await db.affiliate.deleteMany({ where: { email: applicantEmail } });
    if (customerId) await db.user.deleteMany({ where: { id: customerId } });
    if (applicantUserId) await db.user.deleteMany({ where: { id: applicantUserId } });
    if (suspendedCustomerId) await db.user.deleteMany({ where: { id: suspendedCustomerId } });
  }
});
