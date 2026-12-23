import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../../../auth";
import { notifyOrder } from "@/lib/notifications";
import { assertDeadlineNotPast, formatDeadlineDate, parseDeadlineInput } from "@/lib/orders/deadlines";

const terminalStatuses = new Set(["DELIVERED", "COMPLETED", "CANCELLED"]);

function reasonValue(value: unknown, minimum = 3) {
  const reason = typeof value === "string" ? value.trim() : "";
  if (reason.length < minimum || reason.length > 1000) {
    throw new Error(minimum >= 10 ? "Explain why the deadline extension is needed." : "Add a short reason for the deadline change.");
  }
  return reason;
}

export async function POST(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { orderId } = await params;
  try {
    const body = await req.json();
    const action = typeof body.action === "string" ? body.action : "";
    const before = await db.order.findUnique({
      where: { id: orderId },
      include: { items: { select: { billingType: true } } },
    });
    if (!before) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    if (action === "SET_DEADLINE") {
      const deadline = parseDeadlineInput(body.deadline);
      assertDeadlineNotPast(deadline);
      const reason = reasonValue(body.reason);
      const result = await db.$transaction(async (tx) => {
        await tx.deadlineExtension.updateMany({
          where: { orderId, status: "PENDING" },
          data: { status: "SUPERSEDED", respondedAt: new Date() },
        });
        const order = await tx.order.update({ where: { id: orderId }, data: { confirmedDeadline: deadline } });
        await tx.auditLog.create({
          data: {
            userId: before.userId,
            orderId,
            actorRole: "ADMIN",
            action: "CONFIRMED_DEADLINE_SET",
            metadata: JSON.stringify({
              previousDeadline: before.confirmedDeadline?.toISOString() ?? null,
              confirmedDeadline: deadline.toISOString(),
              reason,
            }),
          },
        });
        return order;
      });
      await notifyOrder(orderId, "DEADLINE_CONFIRMED", "Project deadline confirmed", "Your confirmed project deadline is " + formatDeadlineDate(deadline) + ".");
      return NextResponse.json({ ok: true, confirmedDeadline: result.confirmedDeadline });
    }

    if (action === "REQUEST_EXTENSION") {
      if (!before.confirmedDeadline) {
        return NextResponse.json({ error: "Set a confirmed deadline before requesting an extension." }, { status: 409 });
      }
      const proposedDeadline = parseDeadlineInput(body.deadline);
      assertDeadlineNotPast(proposedDeadline);
      if (proposedDeadline.getTime() <= before.confirmedDeadline.getTime()) {
        return NextResponse.json({ error: "The proposed extension must be later than the current confirmed deadline." }, { status: 400 });
      }
      const reason = reasonValue(body.reason, 10);
      const pending = await db.deadlineExtension.findFirst({ where: { orderId, status: "PENDING" }, select: { id: true } });
      if (pending) return NextResponse.json({ error: "A deadline extension request is already awaiting the customer." }, { status: 409 });

      const extension = await db.$transaction(async (tx) => {
        const created = await tx.deadlineExtension.create({
          data: {
            orderId,
            previousDeadline: before.confirmedDeadline,
            proposedDeadline,
            reason,
          },
        });
        await tx.auditLog.create({
          data: {
            userId: before.userId,
            orderId,
            actorRole: "ADMIN",
            action: "DEADLINE_EXTENSION_REQUESTED",
            metadata: JSON.stringify({
              extensionId: created.id,
              previousDeadline: before.confirmedDeadline?.toISOString() ?? null,
              proposedDeadline: proposedDeadline.toISOString(),
              reason,
            }),
          },
        });
        return created;
      });
      await notifyOrder(
        orderId,
        "DEADLINE_EXTENSION_REQUESTED",
        "Deadline extension requested",
        "Averidi has requested moving the project deadline from " + formatDeadlineDate(before.confirmedDeadline) + " to " + formatDeadlineDate(proposedDeadline) + ". Open your project workspace to review the reason and respond.",
      );
      return NextResponse.json({ ok: true, extension });
    }

    if (action === "COMMENCE") {
      if (before.commencedAt) return NextResponse.json({ ok: true, commencedAt: before.commencedAt, workStatus: before.workStatus });
      if (!["PAID", "NOT_APPLICABLE"].includes(before.paymentStatus)) {
        return NextResponse.json({ error: "The project cannot commence until required one-time payment is complete." }, { status: 409 });
      }
      if (terminalStatuses.has(before.workStatus)) {
        return NextResponse.json({ error: "This order cannot be commenced from its current status." }, { status: 409 });
      }
      const hasOneTimeWork = before.items.some((item) => item.billingType === "ONE_TIME") || before.price > 0;
      if (hasOneTimeWork && !before.confirmedDeadline) {
        return NextResponse.json({ error: "Set the confirmed project deadline before commencing work." }, { status: 409 });
      }
      const commencedAt = new Date();
      const nextStatus = ["DATA_REQUIRED", "ON_HOLD"].includes(before.workStatus) ? "DATA_REVIEW" : before.workStatus;
      const result = await db.$transaction(async (tx) => {
        const order = await tx.order.update({
          where: { id: orderId },
          data: { commencedAt, workStatus: nextStatus },
        });
        await tx.auditLog.create({
          data: {
            userId: before.userId,
            orderId,
            actorRole: "ADMIN",
            action: "PROJECT_COMMENCED",
            metadata: JSON.stringify({
              commencedAt: commencedAt.toISOString(),
              confirmedDeadline: before.confirmedDeadline?.toISOString() ?? null,
              previousStatus: before.workStatus,
              workStatus: nextStatus,
            }),
          },
        });
        return order;
      });
      const deadlineText = result.confirmedDeadline ? " The confirmed delivery deadline is " + formatDeadlineDate(result.confirmedDeadline) + "." : "";
      await notifyOrder(orderId, "PROJECT_COMMENCED", "Work has commenced", "Averidi has completed the initial project review and work has commenced." + deadlineText);
      return NextResponse.json({ ok: true, commencedAt: result.commencedAt, confirmedDeadline: result.confirmedDeadline, workStatus: result.workStatus });
    }

    return NextResponse.json({ error: "Invalid deadline action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update the project timeline." }, { status: 400 });
  }
}
