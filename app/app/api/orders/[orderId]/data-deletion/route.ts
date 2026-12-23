import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin, getClientIp, consumeRateLimit } from "@/lib/auth";
import { getAuthorizedOrder } from "@/lib/orders/authorization";
import { notifyAdmin } from "@/lib/notifications";

export async function POST(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const limit = await consumeRateLimit("order:data-deletion:" + getClientIp(req), 5, 24 * 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many deletion requests. Please try again later." }, { status: 429 });
  }

  const { orderId } = await params;
  const authorized = await getAuthorizedOrder(req, orderId);
  if (!authorized) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (authorized.order.projectDataDeletedAt) {
    return NextResponse.json({ error: "Project data for this order has already been deleted." }, { status: 409 });
  }
  if (!["COMPLETED", "CANCELLED"].includes(authorized.order.workStatus)) {
    return NextResponse.json({ error: "Early project-data deletion can be requested after the project is completed or cancelled." }, { status: 409 });
  }

  const pending = authorized.order.dataDeletionRequests.find((item) => item.status === "REQUESTED");
  if (pending) return NextResponse.json({ ok: true, request: pending });

  let reason = "";
  try {
    const body = await req.json();
    reason = typeof body.reason === "string" ? body.reason.trim() : "";
  } catch {}
  if (reason.length > 1000) return NextResponse.json({ error: "Keep the deletion-request note under 1,000 characters." }, { status: 400 });

  const request = await db.$transaction(async (tx) => {
    const created = await tx.dataDeletionRequest.create({
      data: { orderId, userId: authorized.order.userId, reason: reason || null },
    });
    await tx.auditLog.create({
      data: {
        userId: authorized.order.userId,
        orderId,
        actorRole: "CUSTOMER",
        action: "PROJECT_DATA_DELETION_REQUESTED",
        metadata: JSON.stringify({ requestId: created.id, reason: reason || null }),
      },
    });
    return created;
  });

  await notifyAdmin(
    "PROJECT_DATA_DELETION_REQUESTED",
    "Early project-data deletion requested",
    "A customer requested early deletion of retained project files and deliverables for order #" + authorized.order.number + ".",
    orderId,
  );
  return NextResponse.json({ ok: true, request });
}
