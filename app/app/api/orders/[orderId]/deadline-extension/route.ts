import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { getAuthorizedOrder } from "@/lib/orders/authorization";
import { notifyAdmin } from "@/lib/notifications";
import { formatDeadlineDate } from "@/lib/orders/deadlines";

export async function POST(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const { orderId } = await params;
  const authorized = await getAuthorizedOrder(req, orderId);
  if (!authorized) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  try {
    const body = await req.json();
    const extensionId = typeof body.extensionId === "string" ? body.extensionId : "";
    const action = body.action === "ACCEPT" || body.action === "DECLINE" ? body.action : "";
    if (!extensionId || !action) return NextResponse.json({ error: "Choose a valid response." }, { status: 400 });

    const extension = await db.deadlineExtension.findFirst({
      where: { id: extensionId, orderId, status: "PENDING" },
    });
    if (!extension) return NextResponse.json({ error: "This deadline request is no longer awaiting a response." }, { status: 409 });

    const respondedAt = new Date();
    if (action === "ACCEPT") {
      await db.$transaction(async (tx) => {
        await tx.deadlineExtension.update({
          where: { id: extension.id },
          data: { status: "ACCEPTED", respondedAt },
        });
        await tx.order.update({
          where: { id: orderId },
          data: { confirmedDeadline: extension.proposedDeadline },
        });
        await tx.auditLog.create({
          data: {
            userId: authorized.order.userId,
            orderId,
            actorRole: "CUSTOMER",
            action: "DEADLINE_EXTENSION_ACCEPTED",
            metadata: JSON.stringify({
              extensionId: extension.id,
              previousDeadline: extension.previousDeadline?.toISOString() ?? null,
              confirmedDeadline: extension.proposedDeadline.toISOString(),
            }),
          },
        });
      });
      await notifyAdmin(
        "DEADLINE_EXTENSION_ACCEPTED",
        "Deadline extension accepted",
        "Order #" + authorized.order.number + " deadline is now " + formatDeadlineDate(extension.proposedDeadline) + ".",
        orderId,
      );
      return NextResponse.json({ ok: true, status: "ACCEPTED", confirmedDeadline: extension.proposedDeadline });
    }

    await db.$transaction(async (tx) => {
      await tx.deadlineExtension.update({
        where: { id: extension.id },
        data: { status: "DECLINED", respondedAt },
      });
      await tx.auditLog.create({
        data: {
          userId: authorized.order.userId,
          orderId,
          actorRole: "CUSTOMER",
          action: "DEADLINE_EXTENSION_DECLINED",
          metadata: JSON.stringify({
            extensionId: extension.id,
            proposedDeadline: extension.proposedDeadline.toISOString(),
          }),
        },
      });
    });
    await notifyAdmin(
      "DEADLINE_EXTENSION_DECLINED",
      "Deadline extension declined",
      "The customer declined the proposed deadline change for order #" + authorized.order.number + ". The confirmed deadline has not changed.",
      orderId,
    );
    return NextResponse.json({ ok: true, status: "DECLINED", confirmedDeadline: authorized.order.confirmedDeadline });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to respond to the deadline request." }, { status: 400 });
  }
}
