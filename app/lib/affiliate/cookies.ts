import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

export const AFFILIATE_REFERRAL_COOKIE = "averidi_affiliate_referral";

function signingSecret() {
  const secret = process.env.ADMIN_TOKEN || "";
  return secret.length >= 32 ? secret : null;
}

function signature(payload: string) {
  const secret = signingSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function createAffiliateReferralCookieValue(clickId: string, expiresAt: Date) {
  const expires = String(expiresAt.getTime());
  const payload = clickId + "." + expires;
  const signed = signature(payload);
  if (!signed) throw new Error("Affiliate referral signing is not configured.");
  return payload + "." + signed;
}

export function readAffiliateReferralCookieValue(value: string | null | undefined, now = Date.now()) {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [clickId, expiresText, suppliedSignature] = parts;
  if (!clickId || !/^\d{13}$/.test(expiresText) || !/^[a-f0-9]{64}$/.test(suppliedSignature)) return null;
  const expiresAt = Number(expiresText);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return null;
  const expected = signature(clickId + "." + expiresText);
  if (!expected || expected.length !== suppliedSignature.length) return null;
  if (!timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(suppliedSignature, "hex"))) return null;
  return { clickId, expiresAt: new Date(expiresAt) };
}

export function clearAffiliateReferralCookie(response: NextResponse) {
  response.cookies.set(AFFILIATE_REFERRAL_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function getAffiliateClickIdFromRequest(req: Request) {
  const cookieHeader = req.headers.get("cookie") || "";
  const entry = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(AFFILIATE_REFERRAL_COOKIE + "="));
  if (!entry) return null;
  const raw = entry.slice(AFFILIATE_REFERRAL_COOKIE.length + 1);
  try {
    return readAffiliateReferralCookieValue(decodeURIComponent(raw))?.clickId ?? null;
  } catch {
    return null;
  }
}
