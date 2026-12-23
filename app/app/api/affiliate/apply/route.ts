import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import { consumeRateLimit, getClientIp, sameOrigin } from "@/lib/auth";
import { sendEmail } from "@/lib/notifications";
import { destroyAffiliateRegistrationSession, createAffiliateSession, getAffiliateRegistrationSession } from "@/lib/affiliate/auth";

const CHANNELS = new Set(["website", "blog", "linkedin", "youtube", "podcast", "newsletter", "instagram", "facebook", "x", "other"]);
function optionalUrl(value: unknown) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const raw = value.trim();
  if (!raw) return null;
  if (raw.length > 500) return undefined;
  try { const url = new URL(raw); return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined; }
  catch { return undefined; }
}
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request." }, { status: 403 });
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  if (!adminEmail) return NextResponse.json({ error: "The affiliate application service is temporarily unavailable." }, { status: 503 });
  const registration = await getAffiliateRegistrationSession();
  if (!registration?.emailVerifiedAt || !registration.passwordHash) return NextResponse.json({ error: "Verify your email address before submitting an affiliate application." }, { status: 401 });
  const ipLimit = await consumeRateLimit("affiliate:apply:ip:" + getClientIp(req), 5, 60 * 60 * 1000);
  if (!ipLimit.allowed) return NextResponse.json({ error: "Too many applications have been submitted. Please try again later." }, { status: 429, headers: { "Retry-After": String(ipLimit.retryAfter) } });
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return NextResponse.json({ error: "Submit a valid application form." }, { status: 400 });
    const body = parsed as Record<string, unknown>;
    if (typeof body.companyWebsite === "string" && body.companyWebsite.trim()) return NextResponse.json({ ok: true });
    const name = String(body.name ?? "").trim();
    const websiteUrl = optionalUrl(body.websiteUrl);
    const promotionPlan = String(body.promotionPlan ?? "").trim();
    const rawChannels = Array.isArray(body.promotionChannels) ? body.promotionChannels : [];
    const promotionChannels = [...new Set(rawChannels.filter((item: unknown): item is string => typeof item === "string" && CHANNELS.has(item)))];
    if (name.length < 2 || name.length > 100) return NextResponse.json({ error: "Enter your full name." }, { status: 400 });
    if (websiteUrl === undefined) return NextResponse.json({ error: "Enter a valid website URL beginning with http:// or https://." }, { status: 400 });
    if (promotionChannels.length === 0 || promotionPlan.length < 30 || promotionPlan.length > 2000) return NextResponse.json({ error: "Select at least one promotion channel and describe your promotion plan in 30–2,000 characters." }, { status: 400 });
    if (body.acceptTerms !== true) return NextResponse.json({ error: "Please review and accept the affiliate program terms." }, { status: 400 });
    const settings = await db.affiliateProgramSettings.findUnique({ where: { id: "default" } });
    if (!settings) return NextResponse.json({ error: "The affiliate application service is temporarily unavailable." }, { status: 503 });
    if (typeof body.termsVersion !== "string" || body.termsVersion !== settings.termsVersion) return NextResponse.json({ error: "The affiliate program terms have been updated. Refresh this page, review the current terms, and submit again." }, { status: 409 });
    if (await db.affiliate.findUnique({ where: { email: registration.email }, select: { id: true } })) return NextResponse.json({ error: "An affiliate account already exists for this email address. Please sign in or contact support@averidi.com." }, { status: 409 });

    let affiliate: { id: string; name: string; email: string; appliedAt: Date } | null = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        affiliate = await db.affiliate.create({
          data: {
            name, email: registration.email, websiteUrl, promotionChannels: JSON.stringify(promotionChannels), promotionPlan,
            paypalEmail: null, userId: null, status: "PENDING", referralCode: null,
            passwordHash: registration.passwordHash, activatedAt: registration.emailVerifiedAt,
            termsVersion: settings.termsVersion, termsAcceptedAt: new Date(),
            termsAcceptances: { create: { version: settings.termsVersion, source: "APPLICATION" } },
          },
          select: { id: true, name: true, email: true, appliedAt: true },
        });
        break;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && attempt < 2) {
          if (await db.affiliate.findUnique({ where: { email: registration.email }, select: { id: true } })) return NextResponse.json({ error: "An affiliate account already exists for this email address. Please sign in or contact support@averidi.com." }, { status: 409 });
          continue;
        }
        throw error;
      }
    }
    if (!affiliate) throw new Error("Unable to create affiliate application.");
    await db.affiliateRegistrationSession.deleteMany({ where: { registrationId: registration.id } });
    await db.affiliateRegistration.delete({ where: { id: registration.id } });
    await destroyAffiliateRegistrationSession();
    await createAffiliateSession(affiliate.id);
    const adminMessage = [
      "A new Averidi Affiliate Program application has been submitted.", "",
      "Name: " + affiliate.name, "Email: " + affiliate.email, "Website: " + (websiteUrl || "Not provided"),
      "Promotion channels: " + promotionChannels.join(", "), "", "Promotion plan:", promotionPlan, "",
      "Application ID: " + affiliate.id, "Status: PENDING — manual review required.",
    ].join("\n");
    await Promise.all([
      sendEmail(adminEmail, "New affiliate application", adminMessage, "affiliate-application-admin:" + affiliate.id),
      sendEmail(affiliate.email, "Averidi Affiliate Program application received", [
        "Hello " + affiliate.name + ",", "", "Thank you for applying to the Averidi Affiliate Program.",
        "Your application has been received and is pending manual review.",
        "You can sign in to your affiliate account at " + (process.env.NEXT_PUBLIC_URL || "https://www.averidi.com") + "/affiliate/login to view its status.",
        "", "If you have questions, contact support@averidi.com.",
      ].join("\n"), "affiliate-application-applicant:" + affiliate.id),
    ]);
    return NextResponse.json({ ok: true, status: "PENDING" }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to submit your application right now. Please try again." }, { status: 500 });
  }
}
