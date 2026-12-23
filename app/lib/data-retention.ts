import { unlink } from "fs/promises";
import { db } from "@/lib/db/prisma";
import { resolveUploadPath } from "@/lib/storage";

export const PROJECT_DATA_RETENTION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export function projectDataRetentionDueAt(completedAt: Date) {
  return new Date(completedAt.getTime() + PROJECT_DATA_RETENTION_DAYS * DAY_MS);
}

async function securelyRemoveStoredPaths(paths: string[]) {
  for (const storedPath of paths) {
    try {
      await unlink(resolveUploadPath(storedPath));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT") throw error;
    }
  }
}

export async function deleteOrderProjectData(
  orderId: string,
  actorRole: "ADMIN" | "SYSTEM",
  reason: string,
) {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      userId: true,
      projectDataDeletedAt: true,
      files: { select: { id: true, path: true } },
      deliverables: { select: { id: true, path: true } },
    },
  });
  if (!order) throw new Error("Order not found.");
  if (order.projectDataDeletedAt) {
    return { deletedFiles: 0, deletedDeliverables: 0, deletedAt: order.projectDataDeletedAt, alreadyDeleted: true };
  }

  const storedPaths = [
    ...order.files.map((file) => file.path),
    ...order.deliverables.map((file) => file.path),
  ];
  await securelyRemoveStoredPaths(storedPaths);
  const deletedAt = new Date();

  await db.$transaction(async (tx) => {
    await tx.file.deleteMany({ where: { orderId } });
    await tx.deliverable.deleteMany({ where: { orderId } });
    await tx.order.update({
      where: { id: orderId },
      data: { projectDataDeletedAt: deletedAt, projectDataRetentionDueAt: null, projectDataRetentionHoldAt: null, projectDataRetentionHoldReason: null },
    });
    await tx.auditLog.create({
      data: {
        userId: order.userId,
        orderId,
        actorRole,
        action: "PROJECT_DATA_DELETED",
        metadata: JSON.stringify({
          deletedCustomerFileCount: order.files.length,
          deletedDeliverableCount: order.deliverables.length,
          deletedAt: deletedAt.toISOString(),
          reason,
        }),
      },
    });
  });

  return {
    deletedFiles: order.files.length,
    deletedDeliverables: order.deliverables.length,
    deletedAt,
    alreadyDeleted: false,
  };
}

export async function deleteMonthlyCycleData(cycleId: string) {
  const cycle = await db.monthlyCycle.findUnique({
    where: { id: cycleId },
    select: {
      id: true,
      dataDeletedAt: true,
      files: { select: { id: true, path: true } },
    },
  });
  if (!cycle) throw new Error("Monthly cycle not found.");
  if (cycle.dataDeletedAt) {
    return { deletedFiles: 0, deletedAt: cycle.dataDeletedAt, alreadyDeleted: true };
  }

  const analystVersions = await db.analyticsDatasetVersion.findMany({
    where: { sourceCycleId: cycleId },
    select: { id: true, path: true, runs: { select: { messageId: true } } },
  });
  await securelyRemoveStoredPaths([...cycle.files.map((file) => file.path), ...analystVersions.map((version) => version.path)]);
  const deletedAt = new Date();
  const analystMessageIds = analystVersions.flatMap((version) => version.runs.map((run) => run.messageId));
  const analystVersionIds = analystVersions.map((version) => version.id);
  const analystSummaries = analystVersionIds.length ? await db.analystSummary.findMany({
    where: { OR: analystVersionIds.map((id) => ({ sourceVersionIdsJson: { contains: id } })) },
    select: { id: true },
  }) : [];
  const analystForecasts = analystVersionIds.length ? await db.analystForecast.findMany({
    where: { OR: analystVersionIds.map((id) => ({ sourceVersionIdsJson: { contains: id } })) },
    select: { id: true },
  }) : [];
  const analystAnomalies = analystVersionIds.length ? await db.analystAnomaly.findMany({
    where: { OR: analystVersionIds.map((id) => ({ sourceVersionIdsJson: { contains: id } })) },
    select: { id: true },
  }) : [];
  await db.$transaction([
    ...(analystMessageIds.length ? [db.analystMessage.deleteMany({ where: { id: { in: analystMessageIds } } })] : []),
    ...(analystSummaries.length ? [db.analystSummary.deleteMany({ where: { id: { in: analystSummaries.map((summary) => summary.id) } } })] : []),
    ...(analystForecasts.length ? [db.analystForecast.deleteMany({ where: { id: { in: analystForecasts.map((forecast) => forecast.id) } } })] : []),
    ...(analystAnomalies.length ? [db.analystAnomaly.deleteMany({ where: { id: { in: analystAnomalies.map((anomaly) => anomaly.id) } } })] : []),
    ...(analystVersionIds.length ? [db.analystDataReceipt.deleteMany({ where: { datasetVersionId: { in: analystVersionIds } } })] : []),
    db.analyticsDatasetVersion.deleteMany({ where: { sourceCycleId: cycleId } }),
    db.cycleFile.deleteMany({ where: { cycleId } }),
    db.monthlyCycle.update({ where: { id: cycleId }, data: { dataDeletedAt: deletedAt } }),
  ]);
  return { deletedFiles: cycle.files.length + analystVersions.length, deletedAt, alreadyDeleted: false };
}

export async function deleteAnalystWorkspaceData(workspaceId:string){
  const workspace=await db.analyticsWorkspace.findUnique({where:{id:workspaceId},include:{datasets:{include:{versions:{select:{path:true,sourcePath:true}}}},user:{select:{id:true}}}});
  if(!workspace)return {deletedFiles:0,alreadyDeleted:true};
  const paths=workspace.datasets.flatMap(dataset=>dataset.versions.flatMap(version=>[version.path,version.sourcePath].filter((value):value is string=>!!value)));
  await securelyRemoveStoredPaths([...new Set(paths)]);
  await db.analyticsWorkspace.delete({where:{id:workspaceId}});
  await db.auditLog.create({data:{userId:workspace.user.id,actorRole:"SYSTEM",action:"ANALYST_WORKSPACE_DATA_DELETED",metadata:JSON.stringify({workspaceId,deletedFiles:paths.length,reason:"Standalone Analyst 90-day post-subscription retention period expired."})}});
  return {deletedFiles:paths.length,alreadyDeleted:false};
}
