import { NextResponse } from "next/server";
import Stripe from "stripe";
import { db } from "@/lib/db/prisma";
import { getAuthorizedOrder } from "@/lib/orders/authorization";
import { sameOrigin, getClientIp, consumeRateLimit } from "@/lib/auth";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

  const limit = await consumeRateLimit("order:payment:" + getClientIp(req), 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many payment attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  try {
    const form = await req.formData();
    const orderId = String(form.get("orderId") ?? "");
    const authorized = await getAuthorizedOrder(req, orderId, String(form.get("accessToken") ?? ""));

    if (!authorized) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    const order = await db.order.findUnique({
      where: { id: authorized.order.id },
      include: { service: true, user: true, items: { orderBy: { createdAt: "asc" } }, files: { select: { id: true } } },
    });
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    if (order.paymentStatus === "NOT_APPLICABLE" || order.price <= 0) {
      return NextResponse.redirect(new URL("/orders/" + order.id, req.url), 303);
    }

    if (["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(order.paymentStatus)) {
      return NextResponse.redirect(new URL("/checkout/" + order.id, req.url), 303);
    }

    if (!process.env.STRIPE_SECRET_KEY) {
      return NextResponse.json(
        { error: "Stripe is not configured. Add STRIPE_SECRET_KEY to .env." },
        { status: 503 },
      );
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

    if (order.paymentStatus === "PENDING" && order.paymentSessionId) {
      if (order.paymentSessionId.startsWith("PAYPAL-")) {
        return NextResponse.json({ error: "A PayPal payment is already in progress. Cancel it before starting Stripe." }, { status: 409 });
      }
      const existing = await stripe.checkout.sessions.retrieve(order.paymentSessionId);
      if (existing.status === "open" && existing.url) {
        return NextResponse.redirect(existing.url, 303);
      }
      if (existing.payment_status === "paid") {
        return NextResponse.redirect(
          new URL("/payment/success?orderId=" + encodeURIComponent(order.id) + "&session_id=" + encodeURIComponent(existing.id), req.url),
          303,
        );
      }
      if (existing.status === "complete") {
        return NextResponse.json({ error: "Your payment is still being confirmed. Please wait a moment and refresh." }, { status: 409 });
      }

      await db.order.updateMany({
        where: { id: order.id, paymentStatus: "PENDING" },
        data: { paymentStatus: "FAILED", paymentSessionId: null },
      });
    }

    const claimed = await db.order.updateMany({
      where: {
        id: order.id,
        paymentStatus: { in: ["UNPAID", "FAILED"] },
      },
      data: { paymentStatus: "PENDING", paymentSessionId: null },
    });

    if (!claimed.count) {
      const pending = await db.order.findUnique({
        where: { id: order.id },
        select: { paymentStatus: true, paymentSessionId: true },
      });

      if (pending?.paymentStatus === "PENDING" && pending.paymentSessionId) {
        if (pending.paymentSessionId.startsWith("PAYPAL-")) {
          return NextResponse.json({ error: "A PayPal payment is already in progress. Cancel it before starting Stripe." }, { status: 409 });
        }
        const existing = await stripe.checkout.sessions.retrieve(pending.paymentSessionId);
        if (existing.status === "open" && existing.url) {
          return NextResponse.redirect(existing.url, 303);
        }
        if (existing.payment_status === "paid") {
          return NextResponse.redirect(
            new URL("/payment/success?orderId=" + encodeURIComponent(order.id) + "&session_id=" + encodeURIComponent(existing.id), req.url),
            303,
          );
        }
        if (existing.status === "complete") {
          return NextResponse.json({ error: "Your payment is still being confirmed. Please wait a moment and refresh." }, { status: 409 });
        }
      }

      return NextResponse.json(
        { error: "A payment session is already being prepared. Please try again in a moment." },
        { status: 409 },
      );
    }

    const baseUrl = process.env.NEXT_PUBLIC_URL ?? new URL(req.url).origin;
    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: order.user.email,
        line_items: (order.items.length
          ? order.items.filter((item) => item.billingType !== "RECURRING_MONTHLY").map((item) => ({
              price_data: {
                currency: item.currency.toLowerCase(),
                product_data: { name: item.serviceNameSnapshot + (item.optionName ? " — " + item.optionName : "") },
                unit_amount: item.price * 100,
              },
              quantity: 1,
            }))
          : [{
              price_data: {
                currency: order.currency.toLowerCase(),
                product_data: { name: order.service.name },
                unit_amount: order.price * 100,
              },
              quantity: 1,
            }]),
        metadata: { orderId: order.id, orderNumber: String(order.number) },
        success_url: baseUrl + "/payment/success?orderId=" + encodeURIComponent(order.id) + "&session_id={CHECKOUT_SESSION_ID}",
        cancel_url: baseUrl + "/payment/failed?orderId=" + encodeURIComponent(order.id),
      });

      await db.order.update({
        where: { id: order.id },
        data: { paymentSessionId: session.id },
      });

      return NextResponse.redirect(session.url!, 303);
    } catch (error) {
      await db.order.updateMany({
        where: { id: order.id, paymentStatus: "PENDING" },
        data: { paymentStatus: "UNPAID", paymentSessionId: null },
      });
      throw error;
    }
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Unable to start payment." },
      { status: 500 },
    );
  }
}
