import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import { isAdmin } from "../auth";
import { sameOrigin, normalizeEmail, isValidEmail } from "@/lib/auth";
import { randomUUID } from "crypto";
import { parseOrderQuestionnaire, validateQuestionnaireAnswers } from "@/lib/orders/questionnaire";
import { notifyOrder } from "@/lib/notifications";
import { presentedServiceBySlug } from "@/lib/service-presentation";
import { assertDeadlineNotPast, parseDeadlineInput, standardConfirmedDeadline } from "@/lib/orders/deadlines";

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const orders = await db.order.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true, number: true, userId: true, serviceId: true, price: true, currency: true,
      paymentStatus: true, paymentSessionId: true, workStatus: true, projectInfo: true,
      questionnaireResponses: true, deadlinePreference: true, requestedDeadline: true,
      createdAt: true, updatedAt: true,
      user: { select: { id: true, email: true, name: true, companyName: true, industry: true, country: true, phone: true, role: true, emailVerifiedAt: true, createdAt: true, updatedAt: true, crmNotes: true, lastContactAt: true, nextFollowUpAt: true } },
      service: true,
      items: { orderBy: { createdAt: "asc" }, include: { subscription: true } },
      files: true, deliverables: true, revisions: true,
    },
  });
  return NextResponse.json(orders);
}

type AdminSelection = { serviceId?: unknown; serviceOption?: unknown; price?: unknown; questionnaire?: unknown };

function deadlineValue(preference: string, value: unknown) {
  if (preference !== "SPECIFIC") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Choose a valid requested deadline.");
  const parsed = parseDeadlineInput(value);
  assertDeadlineNotPast(parsed);
  return parsed;
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const body = await req.json();
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = normalizeEmail(body.email);
    const projectInfo = typeof body.projectInfo === "string" ? body.projectInfo.trim() : "";
    const deadlinePreference = ["STANDARD", "SPECIFIC", "FLEXIBLE"].includes(body.deadlinePreference) ? body.deadlinePreference : "STANDARD";
    const requestedDeadline = deadlineValue(deadlinePreference, body.requestedDeadline);

    const legacySelection = body.serviceId ? [{
      serviceId: body.serviceId,
      serviceOption: body.serviceOption,
      price: body.price,
      questionnaire: body.questionnaire,
    }] : [];
    const selections: AdminSelection[] = Array.isArray(body.selections) ? body.selections : legacySelection;

    if ((!userId && (!name || name.length > 100 || !isValidEmail(email))) || selections.length < 1 || selections.length > 8) {
      return NextResponse.json({ error: "Customer and between 1 and 8 services are required." }, { status: 400 });
    }
    if (projectInfo.length < 10) return NextResponse.json({ error: "Project information must be at least 10 characters." }, { status: 400 });
    if (projectInfo.length > 3000) return NextResponse.json({ error: "Project information is too long." }, { status: 400 });

    const result = await db.$transaction(async (tx) => {
      let user = userId ? await tx.user.findUnique({ where: { id: userId } }) : await tx.user.findUnique({ where: { email } });
      if (userId && !user) throw new Error("Customer not found");
      if (!user) user = await tx.user.create({ data: { name, email, role: "CUSTOMER" } });
      if (user.role !== "CUSTOMER") throw new Error("Selected user is not a customer.");

      const seen = new Set<string>();
      const prepared = [];
      for (const selection of selections) {
        const serviceId = typeof selection.serviceId === "string" ? selection.serviceId.trim() : "";
        const price = Number(selection.price);
        if (!serviceId || !Number.isInteger(price) || price < 0 || price > 100000000) throw new Error("Every selected service requires a valid non-negative price.");
        if (seen.has(serviceId)) throw new Error("The same service cannot be added twice.");
        seen.add(serviceId);

        const service = await tx.service.findUnique({ where: { id: serviceId } });
        if (!service || !service.active) throw new Error("Service not available");
        const presented = presentedServiceBySlug.get(service.slug);
        const requestedOption = typeof selection.serviceOption === "string" ? selection.serviceOption.trim() : "";
        let optionName = "";
        if (presented?.options?.length) {
          const option = presented.options.find((item) => item.name === requestedOption);
          if (!option) throw new Error("Choose a valid option for " + service.name + ".");
          optionName = option.name;
        } else if (requestedOption) {
          throw new Error(service.name + " does not have selectable order options.");
        }

        const questionnaire = selection.questionnaire && typeof selection.questionnaire === "object" && !Array.isArray(selection.questionnaire)
          ? selection.questionnaire as Record<string, string>
          : {};
        const questions = parseOrderQuestionnaire(service.orderQuestionnaire);
        const answers = validateQuestionnaireAnswers(questions, questionnaire);
        prepared.push({ service, price, optionName, answers, recurring: Boolean(presented?.recurring) });
      }

      const sequence = await tx.orderSequence.findUnique({ where: { id: "orders" } });
      const latest = await tx.order.findFirst({ orderBy: { number: "desc" }, select: { number: true } });
      const number = Math.max(sequence?.nextNumber ?? 1, (latest?.number ?? 0) + 1);
      if (sequence) await tx.orderSequence.update({ where: { id: "orders" }, data: { nextNumber: number + 1 } });
      else await tx.orderSequence.create({ data: { id: "orders", nextNumber: number + 1 } });

      const primary = prepared[0];
      const placedAt = new Date();
      const oneTimeTotal = prepared.filter((item) => !item.recurring).reduce((sum, item) => sum + item.price, 0);
      const confirmedDeadline = standardConfirmedDeadline(placedAt, deadlinePreference, oneTimeTotal > 0);
      const legacyResponses = { ...primary.answers } as Record<string, string>;
      if (primary.optionName) legacyResponses._serviceOption = primary.optionName;

      const order = await tx.order.create({
        data: {
          number,
          accessToken: randomUUID() + randomUUID(),
          userId: user.id,
          serviceId: primary.service.id,
          price: oneTimeTotal,
          currency: primary.service.currency,
          paymentStatus: oneTimeTotal > 0 ? "UNPAID" : "NOT_APPLICABLE",
          projectInfo,
          questionnaireResponses: JSON.stringify(legacyResponses),
          deadlinePreference,
          requestedDeadline,
          confirmedDeadline,
          createdAt: placedAt,
          workStatus: "DATA_REQUIRED",
          items: {
            create: prepared.map((item) => ({
              serviceId: item.service.id,
              serviceSlugSnapshot: item.service.slug,
              serviceNameSnapshot: item.service.name,
              optionName: item.optionName || null,
              price: item.price,
              currency: item.service.currency,
              billingType: item.recurring ? "RECURRING_MONTHLY" : "ONE_TIME",
              turnaroundSnapshot: item.service.turnaround,
              questionnaireResponses: JSON.stringify(item.answers),
            })),
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          orderId: order.id,
          actorRole: "ADMIN",
          action: "ORDER_CREATED_BY_ADMIN",
          metadata: JSON.stringify({ itemCount: prepared.length, oneTimeTotal, serviceIds: prepared.map((item) => item.service.id) }),
        },
      });
      return { order, user };
    });

    await notifyOrder(result.order.id, "ORDER_CREATED", "Order created", "An order has been created for you. You can review the project, complete any one-time payment and set up recurring services when ready.");

    return NextResponse.json({ ok: true, order: { id: result.order.id, number: result.order.number, userId: result.order.userId, price: result.order.price, currency: result.order.currency, paymentStatus: result.order.paymentStatus, workStatus: result.order.workStatus } }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "The order could not be created because of a conflict." }, { status: 409 });
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to create the order." }, { status: 400 });
  }
}
