import type { Prisma } from "@prisma/client";
import { createHash } from "crypto";
import { db } from "@/lib/db/prisma";
import { sendEmail } from "@/lib/notifications";

export function hashAffiliateVisitorKey(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function activeAffiliateClick(clickId: string, now = new Date()) {
  const [click, settings] = await Promise.all([
    db.affiliateClick.findUnique({
      where: { id: clickId },
      include: { affiliate: { select: { referralCode: true, status: true, termsVersion: true } } },
    }),
    db.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { termsVersion: true } }),
  ]);
  if (!click || !settings || click.attributionExpiresAt <= now || click.affiliate.status !== "APPROVED" || !click.affiliate.referralCode || click.affiliate.termsVersion !== settings.termsVersion) {
    return null;
  }
  return click;
}

export async function attachAffiliateReferral(
  tx: Prisma.TransactionClient,
  customerUserId: string,
  clickId: string | null,
  now = new Date(),
) {
  if (!clickId) return null;

  const existing = await tx.affiliateReferral.findUnique({
    where: { customerUserId },
    select: { id: true },
  });
  if (existing) return existing;

  const [click, settings] = await Promise.all([
    tx.affiliateClick.findUnique({
      where: { id: clickId },
      include: { affiliate: { select: { id: true, referralCode: true, status: true, termsVersion: true } } },
    }),
    tx.affiliateProgramSettings.findUnique({ where: { id: "default" }, select: { termsVersion: true } }),
  ]);
  if (
    !click ||
    !settings ||
    click.attributionExpiresAt <= now ||
    click.affiliate.status !== "APPROVED" ||
    !click.affiliate.referralCode ||
    click.affiliate.termsVersion !== settings.termsVersion
  ) {
    return null;
  }

  await tx.affiliateReferral.createMany({
    data: [{
      affiliateId: click.affiliate.id,
      customerUserId,
      clickId: click.id,
      attributedAt: now,
      attributionExpiresAt: click.attributionExpiresAt,
    }],
    skipDuplicates: true,
  });

  return tx.affiliateReferral.findUnique({
    where: { customerUserId },
    select: { id: true },
  });
}


export async function linkAffiliateAccountToUser(
  tx: Prisma.TransactionClient,
  userId: string,
  email: string,
) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;

  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerifiedAt: true },
  });
  if (
    !user?.emailVerifiedAt ||
    user.email.trim().toLowerCase() !== normalizedEmail
  ) {
    return null;
  }

  const affiliate = await tx.affiliate.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, userId: true },
  });
  if (!affiliate || affiliate.userId) return affiliate;

  await tx.affiliate.updateMany({
    where: { id: affiliate.id, userId: null },
    data: { userId },
  });

  return tx.affiliate.findUnique({
    where: { id: affiliate.id },
    select: { id: true, userId: true },
  });
}


export async function reportAffiliateAssociationFailure(input: {
  flow: string;
  userId?: string | null;
  clickId?: string | null;
  error: unknown;
}) {
  const errorMessage = input.error instanceof Error
    ? input.error.message.slice(0, 400)
    : "Unknown affiliate association error";
  const metadata = JSON.stringify({
    flow: input.flow,
    userId: input.userId ?? null,
    clickId: input.clickId ?? null,
    error: errorMessage,
  });
  const body = [
    "Affiliate referral attribution or application linking failed.",
    "Flow: " + input.flow,
    "Customer user ID: " + (input.userId ?? "not available"),
    "Referral click ID: " + (input.clickId ?? "not available"),
    "Error: " + errorMessage,
    "The customer's normal action was allowed to continue. Review the affiliate association before treating the referral as attributed.",
  ].join("\n");

  const [auditResult, notificationResult] = await Promise.allSettled([
    db.auditLog.create({
      data: {
        userId: input.userId ?? null,
        actorRole: "SYSTEM",
        action: "AFFILIATE_ATTRIBUTION_FAILED",
        metadata,
      },
    }),
    db.adminNotification.create({
      data: {
        type: "AFFILIATE_ATTRIBUTION_FAILED",
        title: "Affiliate attribution requires review",
        body,
      },
    }),
  ]);

  if (process.env.ADMIN_EMAIL) {
    await sendEmail(
      process.env.ADMIN_EMAIL,
      "Affiliate attribution requires review",
      body,
      "affiliate-attribution-failure:" + input.flow + ":" + (input.clickId ?? input.userId ?? "unknown"),
    );
  }

  if (auditResult.status === "rejected" || notificationResult.status === "rejected") {
    console.error("Unable to persist affiliate attribution failure alert", {
      flow: input.flow,
      userId: input.userId ?? null,
      clickId: input.clickId ?? null,
      auditError: auditResult.status === "rejected" ? auditResult.reason : undefined,
      notificationError: notificationResult.status === "rejected" ? notificationResult.reason : undefined,
    });
  }
}

export async function runAffiliateAssociationSafely<T>(
  input: { flow: string; userId?: string | null; clickId?: string | null },
  operation: () => Promise<T>,
): Promise<T | null> {
  try {
    return await operation();
  } catch (error) {
    await reportAffiliateAssociationFailure({ ...input, error });
    return null;
  }
}
