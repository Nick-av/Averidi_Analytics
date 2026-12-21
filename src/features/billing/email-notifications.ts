import type {Prisma} from "@prisma/client";
import {dashboardDb} from "../../server/db";

const MAX_ATTEMPTS = 10;
const LEASE_MS = 300000;
let lastReminderSweepAt = 0;
const SIGNATURE = [
  "Averidi",
  "Data analysis for better business decisions",
  "averidi.com",
  "support@averidi.com",
  "+1 214-795-3393"
].join("\n");

type NotificationKind =
  | "TRIAL_WELCOME"
  | "TRIAL_EXPIRY_REMINDER"
  | "SUBSCRIPTION_WELCOME"
  | "SUBSCRIPTION_EXPIRY_REMINDER"
  | "SUBSCRIPTION_RENEWAL"
  | "PAYMENT_RECEIPT"
  | "SUBSCRIPTION_CANCELLATION"
  | "ADMIN_ALERT";

type Payload = Record<string, string | number | boolean | null | undefined>;

export async function enqueueDashboardEmailNotification(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  eventKey: string,
  kind: NotificationKind,
  payload: Payload,
  availableAt = new Date()
) {
  const owner = await tx.dashboardMembership.findFirst({
    where: {
      workspaceId,
      role: "OWNER",
      user: { emailVerifiedAt: { not: null }, erasureRequestedAt: null, email: { not: null } }
    },
    orderBy: { id: "asc" },
    include: { user: { select: { email: true, displayName: true } } }
  });
  if (!owner?.user.email) return false;
  await tx.dashboardEmailNotification.createMany({
    data: [{
      eventKey,
      workspaceId,
      kind,
      recipientUserId: owner.userId,
      recipientEmail: owner.user.email,
      recipientName: owner.user.displayName,
      payload: payload as unknown as import('@prisma/client').Prisma.InputJsonObject,
      availableAt,
      updatedAt: new Date()
    }],
    skipDuplicates: true
  });
  return true;
}

const ADMIN_NOTIFICATION_DEFAULT = "support@averidi.com";

function adminNotificationRecipient() {
  const recipient = process.env.ADMIN_EMAIL?.trim().toLowerCase() || ADMIN_NOTIFICATION_DEFAULT;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient) ? recipient : ADMIN_NOTIFICATION_DEFAULT;
}

export async function enqueueDashboardAdminEmailNotification(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  eventKey: string,
  subject: string,
  details: Payload
) {
  const workspace = await tx.dashboardWorkspace.findUnique({
    where: { id: workspaceId },
    select: {
      name: true,
      subscription: { select: { planCode: true } },
      memberships: {
        where: { role: "OWNER" },
        orderBy: { id: "asc" },
        take: 1,
        select: { user: { select: { displayName: true, email: true } } }
      }
    }
  });
  if (!workspace) return false;
  const owner = workspace.memberships[0]?.user;
  const payload: Payload = {
    subject,
    workspaceName: workspace.name,
    customerName: owner?.displayName ?? "Not available",
    customerEmail: owner?.email ?? "Not available",
    planCode: workspace.subscription?.planCode ?? "Not available",
    ...details
  };
  await tx.dashboardEmailNotification.createMany({
    data: [{
      eventKey,
      workspaceId,
      kind: "ADMIN_ALERT",
      recipientUserId: null,
      recipientEmail: adminNotificationRecipient(),
      recipientName: "Averidi Dashboard Administration",
      payload: payload as unknown as import("@prisma/client").Prisma.InputJsonObject,
      availableAt: new Date(),
      updatedAt: new Date()
    }],
    skipDuplicates: true
  });
  return true;
}

export async function enqueueDashboardAdminAccountEmailNotification(
  tx: Prisma.TransactionClient,
  userId: string,
  eventKey: string,
  subject: string,
  details: Payload
) {
  const user = await tx.dashboardUser.findUnique({
    where: { id: userId },
    select: { displayName: true, email: true }
  });
  if (!user) return false;
  await tx.dashboardEmailNotification.createMany({
    data: [{
      eventKey,
      workspaceId: null,
      kind: "ADMIN_ALERT",
      recipientUserId: null,
      recipientEmail: adminNotificationRecipient(),
      recipientName: "Averidi Dashboard Administration",
      payload: {
        subject,
        customerName: user.displayName,
        customerEmail: user.email,
        workspaceName: "Not created",
        planCode: "Not subscribed",
        ...details
      } as unknown as import("@prisma/client").Prisma.InputJsonObject,
      availableAt: new Date(),
      updatedAt: new Date()
    }],
    skipDuplicates: true
  });
  return true;
}

function senderConfiguration() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  const publicUrl = process.env.DASHBOARD_PUBLIC_URL?.trim();
  if (!apiKey || !from || !publicUrl) return null;
  let origin: URL;
  try { origin = new URL(publicUrl); } catch { throw new Error("DASHBOARD_EMAIL_CONFIGURATION_INVALID"); }
  if (origin.protocol !== "https:" || origin.username || origin.password ||
      origin.pathname !== "/" || origin.search || origin.hash ||
      !/^([^<>]+<)?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/.test(from)) {
    throw new Error("DASHBOARD_EMAIL_CONFIGURATION_INVALID");
  }
  return { apiKey, from };
}

function value(payload: Record<string, unknown>, key: string, fallback = "Not available") {
  const item = payload[key];
  return item === null || item === undefined || item === "" ? fallback : String(item);
}

function notificationMessage(kind: string, name: string | null, payload: Record<string, unknown>) {
  const greeting = name?.trim() ? "Hi " + name.trim() + "," : "Hello,";
  const plan = value(payload, "planName", value(payload, "planCode", "Averidi Dashboard"));
  const lines: string[] = [];
  let subject = "";
  if (kind === "TRIAL_WELCOME") {
    subject = "Welcome to Averidi Dashboard — Your Free Trial Has Started";
    lines.push("Welcome to Averidi Dashboard!", "", "Your free trial has started successfully. You can now access the features included in your trial plan.", "", "Your subscription details:", "Plan: " + plan, "Trial start date: " + value(payload, "trialStartDate"), "Trial end date: " + value(payload, "trialEndDate"), "Next step: Sign in to Averidi Dashboard to set up your workspace and explore your trial.", "", "Your trial gives you the opportunity to explore Averidi Dashboard before choosing a paid subscription.", "", "We look forward to helping you make better business decisions with your data.");
  } else if (kind === "TRIAL_EXPIRY_REMINDER") {
    subject = "Your Averidi Dashboard Free Trial Expires in 3 Days";
    lines.push("This is a reminder that your Averidi Dashboard free trial is due to expire in three days.", "", "Your trial details:", "Plan: " + plan, "Trial end date: " + value(payload, "trialEndDate"), "", "To continue using the paid features available in Averidi Dashboard after your trial ends, choose a subscription plan before the expiry date.", "", "You can review the available plans and upgrade from your Dashboard account.", "", "Thank you for trying Averidi Dashboard.");
  } else if (kind === "SUBSCRIPTION_WELCOME") {
    subject = "Welcome to Averidi Dashboard — Your Subscription Is Active";
    lines.push("Thank you for subscribing to Averidi Dashboard.", "", "Your subscription has been successfully activated. You can now access the features included in your selected plan.", "", "Your subscription details:", "Plan: " + plan, "Subscription start date: " + value(payload, "periodStart"), "Next billing date: " + value(payload, "nextBillingDate"), "Subscription amount: " + value(payload, "amount"), "Billing frequency: " + value(payload, "billingFrequency"), "Payment method: " + value(payload, "paymentMethod"), "", "You can manage your subscription and billing details from your Averidi Dashboard account.", "", "Thank you for choosing Averidi.");
  } else if (kind === "SUBSCRIPTION_EXPIRY_REMINDER") {
    subject = "Your Averidi Dashboard Subscription Expires in 3 Days";
    lines.push("This is a reminder that your Averidi Dashboard subscription is due to expire in three days.", "", "Your subscription details:", "Plan: " + plan, "Subscription end date: " + value(payload, "subscriptionEndDate"), "Subscription status: " + value(payload, "subscriptionStatus"), "", "Your subscription is scheduled not to renew. Your Dashboard access remains available until the end of the current paid period.", "", "You can manage your subscription from your Averidi Dashboard account.", "", "Thank you for being an Averidi customer.");
  } else if (kind === "SUBSCRIPTION_RENEWAL") {
    subject = "Your Averidi Dashboard Subscription Has Been Renewed";
    lines.push("Your Averidi Dashboard subscription has been successfully renewed.", "", "Renewal details:", "Plan: " + plan, "Amount paid: " + value(payload, "amount"), "Payment date: " + value(payload, "paymentDate"), "New subscription period: " + value(payload, "periodStart") + " to " + value(payload, "periodEnd"), "Next billing date: " + value(payload, "nextBillingDate"), "Payment method: " + value(payload, "paymentMethod"), "", "Your subscription remains active, and you can continue using the features included in your plan.", "", "Thank you for continuing with Averidi.");
  } else if (kind === "PAYMENT_RECEIPT") {
    subject = "Payment Receipt — Averidi Dashboard";
    lines.push("Thank you for your payment. We have successfully received your payment for Averidi Dashboard.", "", "Payment receipt:", "Receipt number: " + value(payload, "receiptNumber"), "Customer: " + (name?.trim() || value(payload, "customerName", "Customer")), "Plan: " + plan, "Description: " + value(payload, "description", "Averidi Dashboard subscription payment"), "Payment date: " + value(payload, "paymentDate"), "Payment method: " + value(payload, "paymentMethod"), "Transaction reference: " + value(payload, "transactionReference"), "Subtotal: " + value(payload, "subtotal"), "Discount: " + value(payload, "discount", "0"), "Tax: " + value(payload, "tax", "0"), "Total paid: " + value(payload, "totalPaid"), "", "Subscription period: " + value(payload, "periodStart") + " to " + value(payload, "periodEnd"), "", "Please keep this email for your records. You can also review your subscription details from your Averidi Dashboard account.", "", "Thank you for your business.");
  } else if (kind === "SUBSCRIPTION_CANCELLATION") {
    subject = "Your Averidi Dashboard Subscription Cancellation Is Confirmed";
    lines.push("Your request to cancel your Averidi Dashboard " + plan + " subscription has been confirmed.", "", "Your subscription will remain active until " + value(payload, "subscriptionEndDate") + ". It will not renew for the next billing period, and no further subscription renewal payment will be collected.", "", "You can continue using your subscription features until the end of your current paid period.", "", "Thank you for being an Averidi customer.");
  } else if (kind === "ADMIN_ALERT") {
    subject = "Averidi Dashboard — " + value(payload, "subject", "Administration notification");
    lines.push("An Averidi Dashboard account or billing event requires your attention.", "", "Customer: " + value(payload, "customerName"), "Customer email: " + value(payload, "customerEmail"), "Workspace: " + value(payload, "workspaceName"), "Plan: " + value(payload, "planCode"), ...Object.entries(payload).filter(([key, item]) => !["subject", "customerName", "customerEmail", "workspaceName", "planCode"].includes(key) && item !== null && item !== undefined && item !== "").map(([key, item]) => key.replace(/([A-Z])/g, " $1").replace(/^./, first => first.toUpperCase()) + ": " + String(item)));
  } else {
    throw new Error("DASHBOARD_EMAIL_KIND_INVALID");
  }
  return { subject, text: [greeting, "", ...lines, "", SIGNATURE].join("\n") };
}


async function scheduleExistingExpiryReminders(now: Date) {
  const threshold = new Date(now.getTime() + 3 * 86400000);
  const trials = await dashboardDb.dashboardWorkspace.findMany({
    where: {
      trialStartedAt: { not: null },
      subscription: { is: { planCode: "TRIAL", status: "ACTIVE", currentPeriodEnd: { gte: threshold } } }
    },
    select: { id: true, subscription: { select: { currentPeriodEnd: true } }, memberships: { where: { role: "OWNER" }, select: { userId: true }, take: 1 } },
    take: 500
  });
  for (const workspace of trials) {
    const expiry = workspace.subscription?.currentPeriodEnd;
    const ownerId = workspace.memberships[0]?.userId;
    if (!expiry || !ownerId) continue;
    await dashboardDb.$transaction(tx => enqueueDashboardEmailNotification(
      tx, workspace.id, "trial-expiry-3d:" + ownerId, "TRIAL_EXPIRY_REMINDER",
      { planName: "Free Trial", trialEndDate: expiry.toISOString() },
      new Date(expiry.getTime() - 3 * 86400000)
    ));
  }
  const cancellations = await dashboardDb.dashboardBillingBinding.findMany({
    where: {
      cancelAtPeriodEnd: true,
      workspace: { subscription: { is: { status: "ACTIVE", currentPeriodEnd: { gt: threshold } } } }
    },
    select: {
      workspaceId: true,
      customer: { select: { provider: true } },
      externalSubscriptionId: true,
      workspace: { select: { subscription: { select: { planCode: true, currentPeriodEnd: true, billingPlan: { select: { name: true } } } } } }
    },
    take: 500
  });
  for (const binding of cancellations) {
    const subscription = binding.workspace.subscription;
    if (!subscription?.currentPeriodEnd) continue;
    const provider = binding.customer.provider.toLowerCase();
    await dashboardDb.$transaction(tx => enqueueDashboardEmailNotification(
      tx, binding.workspaceId, "subscription-expiry-3d:" + provider + ":" + binding.externalSubscriptionId,
      "SUBSCRIPTION_EXPIRY_REMINDER",
      { planCode: subscription.planCode, planName: subscription.billingPlan?.name ?? subscription.planCode, subscriptionEndDate: subscription.currentPeriodEnd!.toISOString(), subscriptionStatus: "Scheduled cancellation" },
      new Date(subscription.currentPeriodEnd!.getTime() - 3 * 86400000)
    ));
  }
}

export async function dispatchDueDashboardEmailNotifications(now = new Date(), limit = 50) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime()) || !Number.isInteger(limit) || limit < 1 || limit > 200) {
    throw new Error("DASHBOARD_EMAIL_DISPATCH_ARGUMENTS_INVALID");
  }
  const config = senderConfiguration();
  if (!config) return 0;
  if (now.getTime() - lastReminderSweepAt >= 3600000) {
    await scheduleExistingExpiryReminders(now);
    lastReminderSweepAt = now.getTime();
  }
  const due = await dashboardDb.dashboardEmailNotification.findMany({
    where: {
      OR: [
        { status: "PENDING", availableAt: { lte: now } },
        { status: "SENDING", leaseUntil: { lte: now } }
      ]
    },
    orderBy: [{ availableAt: "asc" }, { id: "asc" }],
    take: limit,
    select: { id: true, attempts: true }
  });
  let delivered = 0;
  for (const candidate of due) {
    const claimed = await dashboardDb.dashboardEmailNotification.updateMany({
      where: {
        id: candidate.id,
        OR: [
          { status: "PENDING", availableAt: { lte: now } },
          { status: "SENDING", leaseUntil: { lte: now } }
        ]
      },
      data: { status: "SENDING", leaseUntil: new Date(now.getTime() + LEASE_MS), attempts: { increment: 1 } }
    });
    if (claimed.count !== 1) continue;
    const item = await dashboardDb.dashboardEmailNotification.findUnique({ where: { id: candidate.id } });
    if (!item) continue;
    const isAdminAlert = item.kind === "ADMIN_ALERT" && item.recipientUserId === null && item.recipientEmail === adminNotificationRecipient();
    const recipient = item.recipientUserId ? await dashboardDb.dashboardUser.findUnique({
      where: { id: item.recipientUserId },
      select: { email: true, emailVerifiedAt: true, erasureRequestedAt: true }
    }) : null;
    if (!isAdminAlert && (!recipient || recipient.email !== item.recipientEmail || !recipient.emailVerifiedAt || recipient.erasureRequestedAt)) {
      await dashboardDb.dashboardEmailNotification.updateMany({where:{id:item.id,status:"SENDING"},data:{status:"CANCELLED",leaseUntil:null,lastErrorCode:"RECIPIENT_UNAVAILABLE"}});
      continue;
    }
    try {
      const payload = item.payload as unknown as Record<string, unknown>;
      const message = notificationMessage(item.kind, item.recipientName, payload);
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: "Bearer " + config.apiKey, "Content-Type": "application/json", "Idempotency-Key": "dashboard-email-" + item.eventKey },
        body: JSON.stringify({ from: config.from, to: [item.recipientEmail], ...message }),
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) throw new Error("EMAIL_PROVIDER_REJECTED");
      const completed = await dashboardDb.dashboardEmailNotification.updateMany({
        where: { id: item.id, status: "SENDING" },
        data: { status: "SENT", sentAt: new Date(), leaseUntil: null, lastErrorCode: null }
      });
      if (completed.count === 1) delivered++;
    } catch {
      const attempt = candidate.attempts + 1;
      await dashboardDb.dashboardEmailNotification.updateMany({
        where: { id: candidate.id, status: "SENDING" },
        data: {
          status: attempt >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          availableAt: new Date(now.getTime() + Math.min(3600000, 30000 * 2 ** Math.min(attempt, 7))),
          leaseUntil: null,
          lastErrorCode: "EMAIL_DELIVERY_FAILED"
        }
      });
    }
  }
  return delivered;
}
