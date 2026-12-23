import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { notifyAdmin } from "@/lib/notifications";
import { getAuthorizedOrder } from "@/lib/orders/authorization";
import { sameOrigin, getClientIp, consumeRateLimit } from "@/lib/auth";
import { OrderWorkflowError, assertCustomerTransition } from "@/lib/orders/status";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

  const limit = await consumeRateLimit("order:revision:" + getClientIp(req), 20, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many revision requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  try {
    const data = await req.json();
    const orderId = String(data.orderId ?? "");
    const authorized = await getAuthorizedOrder(req, orderId, String(data.accessToken ?? ""));
    if (!authorized) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    const request = String(data.request ?? "").trim();
    if (!request || request.length > 5000) {
      return NextResponse.json({ error: "A revision request is required." }, { status: 400 });
    }

    if (!authorized.order.deliverables.length) {
      return NextResponse.json({ error: "There is no deliverable to revise yet." }, { status: 400 });
    }

    assertCustomerTransition(authorized.order.workStatus, "REVISION_REQUESTED");

    const revision = await db.revision.create({
      data: {
        orderId: authorized.order.id,
        deliverableId: authorized.order.deliverables[0].id,
        request,
        status: "REQUESTED",
      },
    });

    await db.order.update({
      where: { id: authorized.order.id },
      data: { workStatus: "REVISION_REQUESTED" },
    });

    await notifyAdmin(
      "REVISION_REQUESTED",
      "Revision requested",
      "A customer requested a revision for an order.",
      authorized.order.id,
    );

    return NextResponse.json({ ok: true, revision });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Unable to request revision." },
      { status: caught instanceof OrderWorkflowError ? 400 : 500 },
    );
  }
}
