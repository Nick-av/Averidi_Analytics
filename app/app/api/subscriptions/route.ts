import { NextResponse } from "next/server";
import Stripe from "stripe";
import { db } from "@/lib/db/prisma";
import { getSessionUser, sameOrigin, getClientIp, consumeRateLimit } from "@/lib/auth";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const user = await getSessionUser();
  if (!user) {
    const login = new URL("/account/login", req.url);
    login.searchParams.set("returnTo", "/account/orders");
    return NextResponse.redirect(login, 303);
  }

  const limit = await consumeRateLimit("subscription:create:" + getClientIp(req), 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many subscription attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const contentType = req.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json")
    ? await req.json()
    : Object.fromEntries((await req.formData()).entries());
  const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
  const orderItemId = typeof body.orderItemId === "string" ? body.orderItemId.trim() : "";
  if (!orderId || !orderItemId) {
    return NextResponse.json({ error: "Order and recurring service are required." }, { status: 400 });
  }

  const item = await db.orderItem.findFirst({
    where: { id: orderItemId, orderId, order: { userId: user.id }, billingType: "RECURRING_MONTHLY" },
    include: { service: true, subscription: true },
  });
  if (!item) return NextResponse.json({ error: "Recurring service not found on this order." }, { status: 404 });

  if (item.subscription && ["ACTIVE","CANCELLATION_SCHEDULED","PAST_DUE"].includes(item.subscription.status)) {
    return NextResponse.redirect(new URL("/orders/" + orderId + "?subscription="+item.subscription.status.toLowerCase(), req.url), 303);
  }
  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json({ error: "Stripe is not configured." }, { status: 503 });
  }

  let subscription = item.subscription;
  let created = false;
  const previousStatus = subscription?.status ?? null;
  if (subscription) {
    subscription = await db.subscription.update({
      where: { id: subscription.id },
      data: { status: "PENDING", amount: item.price, currency: item.currency, serviceId: item.serviceId, providerSubscriptionId:null, currentPeriodStart:null, currentPeriodEnd:null, cancelAtPeriodEnd:false, cancelRequestedAt:null, cancelEffectiveAt:null, cancelledAt:null },
    });
  } else {
    subscription = await db.subscription.create({
      data: {
        userId: user.id,
        serviceId: item.serviceId,
        orderItemId: item.id,
        amount: item.price,
        currency: item.currency,
      },
    });
    created = true;
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const base = process.env.NEXT_PUBLIC_URL ?? new URL(req.url).origin;
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer_email: user.email,
      line_items: [{
        price_data: {
          currency: item.currency.toLowerCase(),
          product_data: { name: item.serviceNameSnapshot + (item.optionName ? " — " + item.optionName : "") },
          unit_amount: item.price * 100,
          recurring: { interval: "month" },
        },
        quantity: 1,
      }],
      metadata: { subscriptionId: subscription.id, orderId, orderItemId: item.id },
      subscription_data: { metadata: { averidiSubscriptionId: subscription.id, orderId, orderItemId: item.id } },
      success_url: base + "/orders/" + encodeURIComponent(orderId) + "?subscription=success",
      cancel_url: base + "/orders/" + encodeURIComponent(orderId) + "?subscription=cancelled",
    });

    if (contentType.includes("application/json")) return NextResponse.json({ url: session.url });
    return NextResponse.redirect(session.url!, 303);
  } catch (error) {
    if (created) {
      await db.subscription.delete({ where: { id: subscription.id } }).catch(() => undefined);
    } else {
      await db.subscription.update({
        where: { id: subscription.id },
        data: { status: previousStatus ?? "PENDING" },
      }).catch(() => undefined);
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to start subscription checkout." },
      { status: 500 },
    );
  }
}
