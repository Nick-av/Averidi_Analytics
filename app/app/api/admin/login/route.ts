import { NextResponse } from "next/server";
import { createAdminSession, COOKIE } from "@/lib/admin-session";
import { consumeRateLimit, getClientIp, sameOrigin } from "@/lib/auth";
import { logServerError } from "@/lib/dev-server-log";
import { adminConfigReady } from "@/lib/server-secrets";

const ADMIN_LOGIN_ATTEMPT_LIMIT = 7;
const ADMIN_LOGIN_RATE_WINDOW_MS = 10 * 60 * 1000;

export async function POST(req: Request) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    if (!adminConfigReady()) {
      return NextResponse.json({ error: "Admin login is not securely configured." }, { status: 503 });
    }

    const rate = await consumeRateLimit("admin-login:" + getClientIp(req), ADMIN_LOGIN_ATTEMPT_LIMIT, ADMIN_LOGIN_RATE_WINDOW_MS);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Try again later." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfter) } },
      );
    }

    const body = await req.json();
    if (
      String(body.email ?? "").toLowerCase() !== process.env.ADMIN_EMAIL!.toLowerCase()
      || String(body.password ?? "") !== process.env.ADMIN_PASSWORD
    ) {
      return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set(COOKIE, createAdminSession(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 8 * 60 * 60,
    });
    return response;
  } catch (error) {
    logServerError("api/admin/login", error);
    return NextResponse.json({ error: "Unable to sign in." }, { status: 500 });
  }
}
