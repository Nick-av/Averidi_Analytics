import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { setOrderAccessCookie } from "@/lib/orders/access";
import { consumeRateLimit, getClientIp } from "@/lib/auth";

export async function GET(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";
  const next = url.searchParams.get("next") ?? "/orders/" + orderId;

  const limit = await consumeRateLimit("order:access:" + getClientIp(req), 20, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many order access attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const allowedNext =
    next === "/checkout/" + orderId ||
    next === "/orders/" + orderId ||
    next === "/payment/success?orderId=" + orderId ||
    next === "/payment/failed?orderId=" + orderId;

  if (!token || !allowedNext) {
    return NextResponse.json({ error: "Invalid order access request." }, { status: 400 });
  }

  const order = await db.order.findFirst({
    where: { id: orderId, accessToken: token },
    select: { id: true },
  });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const response = NextResponse.redirect(new URL(next, url.origin));
  return setOrderAccessCookie(response, orderId, token);
}
