import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import {
  createAffiliatePasswordResetToken,
  createAffiliateSession,
  destroyAffiliateSession,
  hashAffiliatePassword,
  hashAffiliateToken,
  validAffiliatePassword,
  verifyAffiliatePassword,
} from "@/lib/affiliate/auth";
import { consumeRateLimit, getClientIp, isValidEmail, normalizeEmail, sameOrigin } from "@/lib/auth";
import { sendEmail } from "@/lib/notifications";
import { canAffiliateSignIn } from "@/lib/affiliate/access";

type Context = { params: Promise<{ action: string }> };
const genericRecoveryMessage = "If an eligible affiliate account exists for that email address, an account link will be sent shortly.";
const baseUrl = () => (process.env.NEXT_PUBLIC_URL || "https://www.averidi.com").replace(/\/$/, "");

async function readBody(req: Request) {
  try {
    const body = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export async function POST(req: Request, context: Context) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request." }, { status: 403 });
  const { action } = await context.params;
  if (!["logout", "login", "forgot-password", "reset-password"].includes(action)) {
    return NextResponse.json({ error: "Unknown affiliate authentication action." }, { status: 404 });
  }
  const ip = getClientIp(req);
  const ipLimit = await consumeRateLimit("affiliate-auth:" + action + ":ip:" + ip, 20, 15 * 60 * 1000);
  if (!ipLimit.allowed) return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429, headers: { "Retry-After": String(ipLimit.retryAfter) } });
  const body = await readBody(req);
  if (!body) return NextResponse.json({ error: "Submit a valid request." }, { status: 400 });

  if (action === "logout") {
    await destroyAffiliateSession();
    return NextResponse.json({ ok: true });
  }

  if (action === "login") {
    const email = normalizeEmail(body.email);
    const password = typeof body.password === "string" ? body.password : "";
    if (!isValidEmail(email) || !password || password.length > 128) return NextResponse.json({ error: "Enter your affiliate email and password." }, { status: 400 });
    const emailLimit = await consumeRateLimit("affiliate-auth:login:email:" + createHash("sha256").update(email).digest("hex"), 8, 15 * 60 * 1000);
    if (!emailLimit.allowed) return NextResponse.json({ error: "Too many sign-in attempts. Please try again later." }, { status: 429, headers: { "Retry-After": String(emailLimit.retryAfter) } });
    const affiliate = await db.affiliate.findUnique({ where: { email }, select: { id: true, status: true, passwordHash: true, activatedAt: true } });
    if (!affiliate || !canAffiliateSignIn(affiliate.status, affiliate.activatedAt, affiliate.passwordHash) || !verifyAffiliatePassword(password, affiliate.passwordHash!)) {
      return NextResponse.json({ error: "The email or password is incorrect, or the affiliate account is not active." }, { status: 401 });
    }
    await createAffiliateSession(affiliate.id);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (action === "forgot-password") {
    const email = normalizeEmail(body.email);
    if (!isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    const emailLimit = await consumeRateLimit("affiliate-auth:recovery:email:" + createHash("sha256").update(email).digest("hex"), 4, 60 * 60 * 1000);
    if (!emailLimit.allowed) return NextResponse.json({ message: genericRecoveryMessage }, { headers: { "Cache-Control": "no-store" } });
    const affiliate = await db.affiliate.findUnique({ where: { email }, select: { id: true, name: true, email: true, status: true, activatedAt: true, passwordHash: true } });
    if (affiliate && affiliate.activatedAt && affiliate.passwordHash) {
      const token = await createAffiliatePasswordResetToken(affiliate.id);
      const url = baseUrl() + "/affiliate/reset-password?token=" + encodeURIComponent(token);
      const subject = "Reset your Averidi affiliate password";
      const message = [
        "Hello " + affiliate.name + ",",
        "",
        "We received a request to reset the password for your Averidi affiliate account.",
        "",
        url,
        "",
        "This link expires in 1 hour and can only be used once.",
        "If you did not request this, you can ignore this email.",
        "",
        "For assistance, contact support@averidi.com.",
      ].join("\n");
      let sent = false;
      try {
        sent = await sendEmail(affiliate.email, subject, message, "affiliate-auth-link:" + affiliate.id + ":" + token);
      } catch (error) {
        console.error("Affiliate account recovery email could not be delivered.", { affiliateId: affiliate.id, action, error });
      }
      if (!sent) {
        await db.affiliatePasswordResetToken.deleteMany({ where: { affiliateId: affiliate.id } });
        console.error("Affiliate account recovery email could not be delivered.", { affiliateId: affiliate.id, action });
      }
    }
    return NextResponse.json({ message: genericRecoveryMessage }, { headers: { "Cache-Control": "no-store" } });
  }

  if (action === "reset-password") {
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!/^[a-f0-9]{64}$/.test(token)) return NextResponse.json({ error: "This account link is invalid or has expired. Request a new link." }, { status: 400 });
    if (!validAffiliatePassword(password)) return NextResponse.json({ error: "Use a password between 10 and 128 characters." }, { status: 400 });
    const tokenHash = hashAffiliateToken(token);
    const record = await db.affiliatePasswordResetToken.findUnique({ where: { tokenHash }, include: { affiliate: true } });
    if (!record || record.expiresAt <= new Date() || !record.affiliate.activatedAt || !record.affiliate.passwordHash) {
      return NextResponse.json({ error: "This password reset link is invalid or has expired. Request a new link." }, { status: 400 });
    }
    try {
      await db.$transaction(async (tx) => {
        const consumed = await tx.affiliatePasswordResetToken.deleteMany({ where: { id: record.id, expiresAt: { gt: new Date() } } });
        if (consumed.count !== 1) throw new Error("Password reset link has already been used.");
        const updated = await tx.affiliate.updateMany({ where: { id: record.affiliateId, activatedAt: { not: null } }, data: { passwordHash: hashAffiliatePassword(password) } });
        if (updated.count !== 1) throw new Error("Affiliate account is no longer eligible for password reset.");
        await tx.affiliateSession.deleteMany({ where: { affiliateId: record.affiliateId } });
      });
    } catch {
      return NextResponse.json({ error: "This password reset link has already been used or is no longer valid. Request a new link." }, { status: 400 });
    }
    await createAffiliateSession(record.affiliateId);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({ error: "Unknown affiliate authentication action." }, { status: 404 });
}
