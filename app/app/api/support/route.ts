import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { notifyAdmin } from "@/lib/notifications";
import { consumeRateLimit, getClientIp, getSessionUser, isValidEmail, normalizeEmail, sameOrigin } from "@/lib/auth";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ authenticated: false }, { headers: { "Cache-Control": "private, no-store" } });
  return NextResponse.json(
    { authenticated: true, user: { name: user.name, email: user.email } },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const rate = await consumeRateLimit("support:" + getClientIp(req), 8, 60 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many support requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfter) } },
    );
  }

  try {
    const body = await req.json();
    const user = await getSessionUser();
    const requestType = String(body.requestType ?? "").trim();
    const serviceProviderRequest = requestType === "SERVICE_PROVIDER_INFORMATION";
    const subject = serviceProviderRequest ? "Service Provider Information Request" : String(body.subject ?? "").trim();
    const company = String(body.company ?? "").trim();
    const address = String(body.address ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const reason = String(body.reason ?? "").trim();
    const message = serviceProviderRequest
      ? ["Company / organization: "+company,"Address: "+address,"Phone number: "+phone,"Reason for request: "+reason].join("\n")
      : String(body.body ?? "").trim();

    let requesterName: string | null;
    let requesterEmail: string;

    if (serviceProviderRequest) {
      const name = String(body.name ?? "").trim();
      const email = normalizeEmail(body.email);
      if (!name || name.length > 120 || !company || company.length > 160 || address.length < 5 || address.length > 500 || phone.length < 5 || phone.length > 40 || !isValidEmail(email) || reason.length < 5 || reason.length > 3000) {
        return NextResponse.json({ error: "Complete all required service provider information request fields." }, { status: 400 });
      }
      requesterName = name;
      requesterEmail = email;
    } else if (user) {
      requesterName = user.name || null;
      requesterEmail = normalizeEmail(user.email);
    } else {
      const name = String(body.name ?? "").trim();
      const email = normalizeEmail(body.email);
      if (name.length > 120 || !isValidEmail(email)) {
        return NextResponse.json({ error: "Enter a valid name and email address." }, { status: 400 });
      }
      requesterName = name || null;
      requesterEmail = email;
    }

    if (subject.length < 2 || subject.length > 200 || message.length < 5 || message.length > 5000) {
      return NextResponse.json({ error: "Enter a valid subject and support message." }, { status: 400 });
    }

    const ticket = await db.supportTicket.create({
      data: {
        userId: user?.id,
        requesterName,
        requesterEmail,
        subject,
        body: message,
      },
    });

    await notifyAdmin(
      "SUPPORT_TICKET",
      "New support request",
      "Support request from " + (requesterName || "customer") + " (" + requesterEmail + "): " + subject,
      undefined,
      ticket.id,
    );
    return NextResponse.json({ ok: true, id: ticket.id });
  } catch {
    return NextResponse.json({ error: "Unable to create support request." }, { status: 500 });
  }
}
