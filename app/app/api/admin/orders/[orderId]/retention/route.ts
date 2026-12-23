import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../../../auth";
import { assertDeadlineNotPast, parseDeadlineInput } from "@/lib/orders/deadlines";
import { notifyOrder } from "@/lib/notifications";

export async function POST(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { orderId } = await params;
  try {
    const body = await req.json();
    const action = body.action === "HOLD" || body.action === "SCHEDULE" ? body.action : "";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (!action) return NextResponse.json({ error: "Choose a valid retention action." }, { status: 400 });
    if (reason.length < 5 || reason.length > 1000) return NextResponse.json({ error: "Add a clear retention reason." }, { status: 400 });

    const order = await db.order.findUnique({
      where: { id: orderId },
      select: { id: true, userId: true, workStatus: true, projectDataDeletedAt: true, projectDataRetentionDueAt: true },
    });
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (order.projectDataDeletedAt) return NextResponse.json({ error: "Project data has already been deleted." }, { status: 409 });
    if (!["COMPLETED", "CANCELLED"].includes(order.workStatus)) {
      return NextResponse.json({ error: "Retention changes are available after the project is completed or cancelled." }, { status: 409 });
    }

    if (action === "HOLD") {
      const holdAt = new Date();
      const updated = await db.$transaction(async (tx) => {
        const saved = await tx.order.update({
          where: { id: orderId },
          data: { projectDataRetentionHoldAt: holdAt, projectDataRetentionHoldReason: reason },
        });
        await tx.auditLog.create({
          data: {
            userId: order.userId,
            orderId,
            actorRole: "ADMIN",
            action: "PROJECT_DATA_RETENTION_HELD",
            metadata: JSON.stringify({
              holdAt: holdAt.toISOString(),
              previousDueAt: order.projectDataRetentionDueAt?.toISOString() ?? null,
              reason,
            }),
          },
        });
        return saved;
      });
      await notifyOrder(orderId, "PROJECT_DATA_RETENTION_UPDATED", "Project-data retention updated", "The automatic project-data deletion schedule is currently on hold. Your project workspace shows the current retention status.");
      return NextResponse.json({ ok: true, order: updated });
    }

    const dueAt = parseDeadlineInput(body.dueAt);
    assertDeadlineNotPast(dueAt);
    const updated = await db.$transaction(async (tx) => {
      const saved = await tx.order.update({
        where: { id: orderId },
        data: {
          projectDataRetentionDueAt: dueAt,
          projectDataRetentionHoldAt: null,
          projectDataRetentionHoldReason: null,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: order.userId,
          orderId,
          actorRole: "ADMIN",
          action: "PROJECT_DATA_RETENTION_RESCHEDULED",
          metadata: JSON.stringify({
            previousDueAt: order.projectDataRetentionDueAt?.toISOString() ?? null,
            dueAt: dueAt.toISOString(),
            reason,
          }),
        },
      });
      return saved;
    });
    await notifyOrder(orderId, "PROJECT_DATA_RETENTION_UPDATED", "Project-data retention updated", "The scheduled deletion date for retained project files is now " + dueAt.toISOString().slice(0, 10) + ". Your project workspace shows the current schedule.");
    return NextResponse.json({ ok: true, order: updated });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update retention." }, { status: 400 });
  }
}
