import { createHash, randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { consumeRateLimit, getClientIp, isValidEmail, normalizeEmail, sameOrigin } from "@/lib/auth";
import { createAffiliateActivationToken, createAffiliateRegistrationSession, createAffiliateSession, hashAffiliatePassword, hashAffiliateToken, validAffiliatePassword } from "@/lib/affiliate/auth";
import { sendEmail } from "@/lib/notifications";

type Context = { params: Promise<{ action: string }> };
const genericMessage = "If this email address can be used to start an affiliate application, a verification link will be sent shortly.";
const baseUrl = () => (process.env.NEXT_PUBLIC_URL || "https://www.averidi.com").replace(/\/$/, "");

export async function POST(req: Request, context: Context) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request." }, { status: 403 });
  const { action } = await context.params;
  if (action !== "request" && action !== "verify") return NextResponse.json({ error: "Unknown registration action." }, { status: 404 });
  const ipLimit = await consumeRateLimit("affiliate-registration:" + action + ":ip:" + getClientIp(req), 8, 60 * 60 * 1000);
  if (!ipLimit.allowed) return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429, headers: { "Retry-After": String(ipLimit.retryAfter) } });
  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid body");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Submit a valid request." }, { status: 400 }); }

  if (action === "request") {
    const email = normalizeEmail(body.email);
    if (!isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    const emailHash = createHash("sha256").update(email).digest("hex");
    const emailLimit = await consumeRateLimit("affiliate-registration:email:" + emailHash, 3, 60 * 60 * 1000);
    if (!emailLimit.allowed) return NextResponse.json({ message: genericMessage }, { headers: { "Cache-Control": "no-store" } });
    const existingAffiliate = await db.affiliate.findUnique({
      where: { email }, select: { id: true, name: true, passwordHash: true, activatedAt: true },
    });
    if (existingAffiliate) {
      if (!existingAffiliate.passwordHash || !existingAffiliate.activatedAt) {
        const token = await createAffiliateActivationToken(existingAffiliate.id);
        const url = baseUrl() + "/affiliate/verify-email?existing=1&token=" + encodeURIComponent(token);
        const sent = await sendEmail(email, "Verify your email and set up your Averidi affiliate sign-in", [
          "Hello " + existingAffiliate.name + ",", "",
          "You have an existing Averidi affiliate application that needs an independent sign-in password.",
          "Verify your email and create your affiliate password using the secure link below.",
          "", url, "", "This link expires in 24 hours and can only be used once.",
          "If you did not request this, you can ignore this email.",
          "", "For assistance, contact support@averidi.com.",
        ].join("\n"), "affiliate-existing-account-verification:" + existingAffiliate.id + ":" + token);
        if (!sent) {
          await db.affiliateActivationToken.deleteMany({ where: { affiliateId: existingAffiliate.id } });
          return NextResponse.json({ error: "We could not send the verification email. Please try again later." }, { status: 503 });
        }
      }
      return NextResponse.json({ message: genericMessage }, { headers: { "Cache-Control": "no-store" } });
    }
    const registration = await db.affiliateRegistration.upsert({
      where: { email }, create: { email }, update: { passwordHash: null, emailVerifiedAt: null },
      select: { id: true, email: true },
    });
    await db.affiliateRegistrationSession.deleteMany({ where: { registrationId: registration.id } });
    await db.affiliateRegistrationToken.deleteMany({ where: { registrationId: registration.id } });
    const token = randomBytes(32).toString("hex");
    await db.affiliateRegistrationToken.create({
      data: { registrationId: registration.id, tokenHash: hashAffiliateToken(token), expiresAt: new Date(Date.now() + 30 * 60 * 1000) },
    });
    const url = baseUrl() + "/affiliate/verify-email?token=" + encodeURIComponent(token);
    const sent = await sendEmail(email, "Verify your email for the Averidi Affiliate Program", [
      "Hello,", "",
      "You requested to start an Averidi Affiliate Program application.",
      "Verify your email using the secure link below. You will then create your affiliate password and complete your application.",
      "", url, "", "This link expires in 30 minutes and can only be used once.",
      "If you did not request this, you can ignore this email.",
      "", "For assistance, contact support@averidi.com.",
    ].join("\n"), "affiliate-email-verification:" + registration.id + ":" + token);
    if (!sent) {
      await db.affiliateRegistrationToken.deleteMany({ where: { registrationId: registration.id } });
      return NextResponse.json({ error: "We could not send the verification email. Please try again later." }, { status: 503 });
    }
    return NextResponse.json({ message: genericMessage }, { headers: { "Cache-Control": "no-store" } });
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (body.existingAccount === true) {
    if (!/^[a-f0-9]{64}$/.test(token) || !validAffiliatePassword(password)) {
      return NextResponse.json({ error: "This verification link is invalid or has expired. Request a new link." }, { status: 400 });
    }
    const legacy = await db.affiliateActivationToken.findUnique({ where: { tokenHash: hashAffiliateToken(token) }, include: { affiliate: true } });
    if (!legacy || legacy.expiresAt <= new Date() || (legacy.affiliate.passwordHash && legacy.affiliate.activatedAt)) {
      return NextResponse.json({ error: "This verification link is invalid or has expired. Request a new link." }, { status: 400 });
    }
    try {
      await db.$transaction(async tx => {
        const consumed = await tx.affiliateActivationToken.deleteMany({ where: { id: legacy.id, expiresAt: { gt: new Date() } } });
        if (consumed.count !== 1) throw new Error("Verification link already used.");
        const updated = await tx.affiliate.updateMany({
          where: { id: legacy.affiliateId, OR: [{ passwordHash: null }, { activatedAt: null }] },
          data: { passwordHash: hashAffiliatePassword(password), activatedAt: new Date() },
        });
        if (updated.count !== 1) throw new Error("Affiliate account already activated.");
      });
    } catch {
      return NextResponse.json({ error: "This verification link has already been used or is no longer valid. Request a new link." }, { status: 400 });
    }
    await createAffiliateSession(legacy.affiliateId);
    return NextResponse.json({ ok: true, existingAccount: true }, { headers: { "Cache-Control": "no-store" } });
  }
  if (!/^[a-f0-9]{64}$/.test(token)) return NextResponse.json({ error: "This verification link is invalid or has expired. Request a new link." }, { status: 400 });
  if (!validAffiliatePassword(password)) return NextResponse.json({ error: "Choose a password between 10 and 128 characters." }, { status: 400 });
  const record = await db.affiliateRegistrationToken.findUnique({ where: { tokenHash: hashAffiliateToken(token) }, include: { registration: true } });
  if (!record || record.expiresAt <= new Date() || record.registration.emailVerifiedAt) {
    return NextResponse.json({ error: "This verification link is invalid or has expired. Request a new link." }, { status: 400 });
  }
  try {
    await db.$transaction(async tx => {
      const consumed = await tx.affiliateRegistrationToken.deleteMany({ where: { id: record.id, expiresAt: { gt: new Date() } } });
      if (consumed.count !== 1) throw new Error("Verification link already used.");
      await tx.affiliateRegistration.update({ where: { id: record.registrationId }, data: { passwordHash: hashAffiliatePassword(password), emailVerifiedAt: new Date() } });
    });
  } catch {
    return NextResponse.json({ error: "This verification link has already been used or is no longer valid. Request a new link." }, { status: 400 });
  }
  await createAffiliateRegistrationSession(record.registrationId);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
