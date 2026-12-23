import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../../../auth";
import { deleteOrderProjectData } from "@/lib/data-retention";
import { notifyOrder } from "@/lib/notifications";

export async function POST(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { orderId } = await params;
  try {
    const body = await req.json();
    const requestId = typeof body.requestId === "string" ? body.requestId : "";
    const action = body.action === "APPROVE" || body.action === "DECLINE" ? body.action : "";
    const resolutionNote = typeof body.resolutionNote === "string" ? body.resolutionNote.trim() : "";
    if (!requestId || !action) return NextResponse.json({ error: "Choose a valid deletion request action." }, { status: 400 });
    if (resolutionNote.length > 1000) return NextResponse.json({ error: "Keep the resolution note under 1,000 characters." }, { status: 400 });

    const request = await db.dataDeletionRequest.findFirst({
      where: { id: requestId, orderId, status: "REQUESTED" },
      include: { order: { select: { userId: true, number: true, workStatus: true, projectDataDeletedAt: true } } },
    });
    if (!request) return NextResponse.json({ error: "This deletion request is no longer pending." }, { status: 409 });

    if (action === "DECLINE") {
      const resolvedAt = new Date();
      await db.$transaction(async (tx) => {
        await tx.dataDeletionRequest.update({
          where: { id: request.id },
          data: { status: "DECLINED", resolvedAt, resolutionNote: resolutionNote || null },
        });
        await tx.auditLog.create({
          data: {
            userId: request.order.userId,
            orderId,
            actorRole: "ADMIN",
            action: "PROJECT_DATA_DELETION_DECLINED",
            metadata: JSON.stringify({ requestId: request.id, resolutionNote: resolutionNote || null }),
          },
        });
      });
      await notifyOrder(orderId, "PROJECT_DATA_DELETION_DECLINED", "Project-data deletion request reviewed", resolutionNote || "Your early project-data deletion request was not approved. The standard retention schedule remains in place.");
      return NextResponse.json({ ok: true, status: "DECLINED" });
    }

    if (!["COMPLETED", "CANCELLED"].includes(request.order.workStatus)) {
      return NextResponse.json({ error: "Project data cannot be deleted while the project is active." }, { status: 409 });
    }

    const result = await deleteOrderProjectData(orderId, "ADMIN", "Approved early-deletion request " + request.id);
    const resolvedAt = new Date();
    await db.$transaction(async (tx) => {
      await tx.dataDeletionRequest.update({
        where: { id: request.id },
        data: { status: "APPROVED", resolvedAt, resolutionNote: resolutionNote || null },
      });
      await tx.dataDeletionRequest.updateMany({
        where: { orderId, status: "REQUESTED", id: { not: request.id } },
        data: { status: "SUPERSEDED", resolvedAt, resolutionNote: "Project data was deleted under another approved request." },
      });
    });
    await notifyOrder(orderId, "PROJECT_DATA_DELETED", "Project data deleted", "Retained project files and deliverables for order #" + request.order.number + " have been deleted from active project storage. Order, payment, invoice, audit and other business records are retained separately where required.");
    return NextResponse.json({ ok: true, status: "APPROVED", ...result });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to process the deletion request." }, { status: 500 });
  }
}
