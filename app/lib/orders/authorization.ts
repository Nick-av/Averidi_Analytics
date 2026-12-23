import { db } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth";
import { getRequestOrderToken } from "@/lib/orders/access";

type OrderWithWorkspace = NonNullable<Awaited<ReturnType<typeof findOrder>>>;

export type AuthorizedOrder = {
  order: OrderWithWorkspace;
  method: "session" | "token";
};

async function findOrder(orderId: string, userId?: string, accessToken?: string) {
  if (userId) {
    return db.order.findFirst({
      where: { id: orderId, userId },
      include: {
        service: true,
        items: { orderBy: { createdAt: "asc" }, include: { service: true, subscription:{select:{id:true,status:true,amount:true,currency:true,currentPeriodStart:true,currentPeriodEnd:true,cancelAtPeriodEnd:true,cancelRequestedAt:true,cancelEffectiveAt:true,cancelledAt:true,cycles:{orderBy:{periodStart:"desc"},select:{id:true,periodStart:true,periodEnd:true,status:true,dataReceivedAt:true,waitingForCustomerAt:true,deliveredAt:true,serviceIssueAt:true,serviceIssueReason:true,resolutionType:true,resolutionNote:true,resolutionRecordedAt:true,resolutionCompletedAt:true,notes:true,files:{where:{role:"DELIVERABLE"},orderBy:{version:"desc"},select:{id:true,name:true,size:true,mimeType:true,version:true,createdAt:true}}}}}} } },
        files: { orderBy: { createdAt: "asc" } },
        messages: { orderBy: { createdAt: "asc" }, include: { file: true } },
        deliverables: { orderBy: { version: "desc" } },
        revisions: { orderBy: { createdAt: "desc" } },
        deadlineExtensions: { orderBy: { requestedAt: "desc" } },
        dataDeletionRequests: { orderBy: { requestedAt: "desc" } },
        refundRequests: { orderBy: { createdAt: "desc" }, select: { id: true, reason: true, status: true, paidAmountCents: true, policyPercentage: true, policyAmountCents: true, approvedAmountCents: true, refundedAmountCents: true, decisionReason: true, exceptionReason: true, resolvedAt: true, createdAt: true } },
      },
    });
  }

  if (accessToken) {
    return db.order.findFirst({
      where: { id: orderId, accessToken },
      include: {
        service: true,
        items: { orderBy: { createdAt: "asc" }, include: { service: true, subscription:{select:{id:true,status:true,amount:true,currency:true,currentPeriodStart:true,currentPeriodEnd:true,cancelAtPeriodEnd:true,cancelRequestedAt:true,cancelEffectiveAt:true,cancelledAt:true,cycles:{orderBy:{periodStart:"desc"},select:{id:true,periodStart:true,periodEnd:true,status:true,dataReceivedAt:true,waitingForCustomerAt:true,deliveredAt:true,serviceIssueAt:true,serviceIssueReason:true,resolutionType:true,resolutionNote:true,resolutionRecordedAt:true,resolutionCompletedAt:true,notes:true,files:{where:{role:"DELIVERABLE"},orderBy:{version:"desc"},select:{id:true,name:true,size:true,mimeType:true,version:true,createdAt:true}}}}}} } },
        files: { orderBy: { createdAt: "asc" } },
        messages: { orderBy: { createdAt: "asc" }, include: { file: true } },
        deliverables: { orderBy: { version: "desc" } },
        revisions: { orderBy: { createdAt: "desc" } },
        deadlineExtensions: { orderBy: { requestedAt: "desc" } },
        dataDeletionRequests: { orderBy: { requestedAt: "desc" } },
        refundRequests: { orderBy: { createdAt: "desc" }, select: { id: true, reason: true, status: true, paidAmountCents: true, policyPercentage: true, policyAmountCents: true, approvedAmountCents: true, refundedAmountCents: true, decisionReason: true, exceptionReason: true, resolvedAt: true, createdAt: true } },
      },
    });
  }

  return null;
}

export async function getAuthorizedOrder(
  req: Request,
  orderId: string,
  explicitToken = "",
): Promise<AuthorizedOrder | null> {
  const sessionUser = await getSessionUser();

  if (sessionUser) {
    const accountOrder = await findOrder(orderId, sessionUser.id);
    if (accountOrder) return { order: accountOrder, method: "session" };
  }

  const token = getRequestOrderToken(req, orderId, explicitToken);
  if (!token) return null;

  const tokenOrder = await findOrder(orderId, undefined, token);
  if (!tokenOrder) return null;

  return { order: tokenOrder, method: "token" };
}

export async function getAuthorizedOrderForFile(req: Request, fileId: string, explicitToken = "") {
  const file = await db.file.findUnique({
    where: { id: fileId },
    select: { id: true, orderId: true, name: true, path: true, mimeType: true },
  });
  if (!file) return null;

  const authorized = await getAuthorizedOrder(req, file.orderId, explicitToken);
  if (!authorized) return null;

  return { ...authorized, file };
}
