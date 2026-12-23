import { NextResponse } from "next/server";
import { getAuthorizedOrder } from "@/lib/orders/authorization";
import { sameOrigin, getClientIp, consumeRateLimit } from "@/lib/auth";
import { OrderWorkflowError, assertCustomerTransition } from "@/lib/orders/status";
import { projectDataRetentionDueAt } from "@/lib/data-retention";

export async function POST(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

  const limit = await consumeRateLimit("order:approve:" + getClientIp(req), 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many approval attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  try {
    const { orderId } = await params;
    const data = await req.json();
    const authorized = await getAuthorizedOrder(req, orderId, String(data.accessToken ?? ""));
    if (!authorized) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    if (authorized.order.workStatus !== "DELIVERED") {
      return NextResponse.json({ error: "Only delivered orders can be approved." }, { status: 400 });
    }

    assertCustomerTransition(authorized.order.workStatus, "COMPLETED");

    const completedAt = new Date();
    const db = (await import("@/lib/db/prisma")).db;
    await db.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          workStatus: "COMPLETED",
          completedAt,
          projectDataRetentionDueAt: projectDataRetentionDueAt(completedAt),
        },
      });
      await tx.auditLog.create({
        data: {
          userId: authorized.order.userId,
          orderId,
          actorRole: "CUSTOMER",
          action: "PROJECT_COMPLETED",
          metadata: JSON.stringify({
            completedAt: completedAt.toISOString(),
            projectDataRetentionDueAt: projectDataRetentionDueAt(completedAt).toISOString(),
          }),
        },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Unable to approve the order." },
      { status: caught instanceof OrderWorkflowError ? 400 : 500 },
    );
  }
}
