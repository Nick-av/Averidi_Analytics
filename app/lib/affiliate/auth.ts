import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db/prisma";

const COOKIE = "averidi_affiliate_session";
const SESSION_DAYS = 30;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function hashAffiliatePassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return salt + "$" + derived;
}

export function verifyAffiliatePassword(password: string, stored: string) {
  const [salt, key] = stored.split("$");
  if (!salt || !key || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(key)) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(key, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function createAffiliateSession(affiliateId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.affiliateSession.create({ data: { affiliateId, tokenHash: hashToken(token), expiresAt } });
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function getAffiliateSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await db.affiliateSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { affiliate: true },
  });
  if (!session) return null;
  if (session.expiresAt <= new Date()) {
    await db.affiliateSession.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return session.affiliate;
}

export async function destroyAffiliateSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.affiliateSession.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.set(COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function createAffiliateActivationToken(affiliateId: string) {
  const token = randomBytes(32).toString("hex");
  await db.affiliateActivationToken.deleteMany({ where: { affiliateId } });
  await db.affiliateActivationToken.create({
    data: { affiliateId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
  });
  return token;
}

export async function createAffiliatePasswordResetToken(affiliateId: string) {
  const token = randomBytes(32).toString("hex");
  await db.affiliatePasswordResetToken.deleteMany({ where: { affiliateId } });
  await db.affiliatePasswordResetToken.create({
    data: { affiliateId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
  });
  return token;
}

export function hashAffiliateToken(token: string) {
  return hashToken(token);
}

export function validAffiliatePassword(password: string) {
  return password.length >= 10 && password.length <= 128;
}


const REGISTRATION_COOKIE = "averidi_affiliate_registration";
const REGISTRATION_SESSION_MINUTES = 120;

export async function createAffiliateRegistrationSession(registrationId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + REGISTRATION_SESSION_MINUTES * 60_000);
  await db.affiliateRegistrationSession.create({ data: { registrationId, tokenHash: hashToken(token), expiresAt } });
  const jar = await cookies();
  jar.set(REGISTRATION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: REGISTRATION_SESSION_MINUTES * 60,
  });
}

export async function getAffiliateRegistrationSession() {
  const jar = await cookies();
  const token = jar.get(REGISTRATION_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await db.affiliateRegistrationSession.findUnique({
    where: { tokenHash: hashToken(token) }, include: { registration: true },
  });
  if (!session) return null;
  if (session.expiresAt <= new Date() || !session.registration.emailVerifiedAt || !session.registration.passwordHash) {
    await db.affiliateRegistrationSession.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return session.registration;
}

export async function destroyAffiliateRegistrationSession() {
  const jar = await cookies();
  const token = jar.get(REGISTRATION_COOKIE)?.value;
  if (token) await db.affiliateRegistrationSession.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.set(REGISTRATION_COOKIE, "", {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: "/", maxAge: 0,
  });
}
