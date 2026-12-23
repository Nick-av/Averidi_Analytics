import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { cronSecretReady } from "@/lib/server-secrets";
import {
  deleteMonthlyCycleData,
  deleteAnalystWorkspaceData,
  deleteOrderProjectData,
  projectDataRetentionDueAt,
} from "@/lib/data-retention";
import { notifyOrder } from "@/lib/notifications";

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!cronSecretReady()) return NextResponse.json({ error: "Cron is not securely configured." }, { status: 503 });
  if (req.headers.get("authorization") !== "Bearer " + secret) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const now = new Date();

  // Backfill a due date for closed projects created before the retention lifecycle existed.
  const closedWithoutSchedule = await db.order.findMany({
    where: {
      workStatus: { in: ["COMPLETED", "CANCELLED"] },
      projectDataDeletedAt: null,
      projectDataRetentionDueAt: null,
    },
    select: { id: true, completedAt: true, updatedAt: true },
  });
  for (const order of closedWithoutSchedule) {
    const anchor = order.completedAt ?? order.updatedAt;
    await db.order.update({
      where: { id: order.id },
      data: { projectDataRetentionDueAt: projectDataRetentionDueAt(anchor) },
    });
  }

  const dueOrders = await db.order.findMany({
    where: {
      workStatus: { in: ["COMPLETED", "CANCELLED"] },
      projectDataDeletedAt: null,
      projectDataRetentionHoldAt: null,
      projectDataRetentionDueAt: { lte: now },
    },
    select: { id: true, number: true },
  });

  let deletedOrderFiles = 0;
  let deletedDeliverables = 0;
  let deletedOrders = 0;
  const errors: Array<{ scope: string; id: string; error: string }> = [];
  for (const order of dueOrders) {
    try {
      const result = await deleteOrderProjectData(order.id, "SYSTEM", "Standard 90-day project-data retention period expired.");
      deletedOrderFiles += result.deletedFiles;
      deletedDeliverables += result.deletedDeliverables ?? 0;
      deletedOrders++;
      await notifyOrder(
        order.id,
        "PROJECT_DATA_DELETED",
        "Project data retention completed",
        "Retained project files and deliverables for order #" + order.number + " were deleted after the standard 90-day post-project retention period. Order, payment, invoice, audit and other business records are retained separately where required.",
      );
    } catch (error) {
      errors.push({ scope: "order", id: order.id, error: error instanceof Error ? error.message : "Unknown error" });
    }
  }

  const cycleCutoff = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const dueCycles = await db.monthlyCycle.findMany({
    where: { deliveredAt: { lte: cycleCutoff }, dataDeletedAt: null, files: { some: {} } },
    select: { id: true },
  });
  let deletedCycleFiles = 0;
  let deletedCycles = 0;
  for (const cycle of dueCycles) {
    try {
      const result = await deleteMonthlyCycleData(cycle.id);
      deletedCycleFiles += result.deletedFiles;
      deletedCycles++;
    } catch (error) {
      errors.push({ scope: "monthly-cycle", id: cycle.id, error: error instanceof Error ? error.message : "Unknown error" });
    }
  }

  const dueAnalystWorkspaces=await db.analyticsWorkspace.findMany({where:{retentionDueAt:{lte:now}},select:{id:true,userId:true}});
  let deletedAnalystWorkspaces=0,deletedAnalystFiles=0;
  for(const workspace of dueAnalystWorkspaces){
    const active=await db.subscription.findFirst({where:{userId:workspace.userId,status:{in:["ACTIVE","CANCELLATION_SCHEDULED"]},service:{slug:"averidi-analyst"}}});
    if(active){await db.analyticsWorkspace.update({where:{id:workspace.id},data:{retentionDueAt:null}});continue}
    try{const result=await deleteAnalystWorkspaceData(workspace.id);deletedAnalystFiles+=result.deletedFiles;deletedAnalystWorkspaces++}catch(error){errors.push({scope:"analyst-workspace",id:workspace.id,error:error instanceof Error?error.message:"Unknown error"})}
  }

  return NextResponse.json({
    ok: errors.length === 0,
    retentionDays: 90,
    deletedOrders,
    deletedOrderFiles,
    deletedDeliverables,
    deletedCycles,
    deletedCycleFiles,
    deletedAnalystWorkspaces,
    deletedAnalystFiles,
    errors,
  }, { status: errors.length ? 207 : 200 });
}
