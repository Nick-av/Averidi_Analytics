import { db } from "../db/prisma";
import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { validateQuestionnaireAnswers } from "./questionnaire";
import { presentedServiceBySlug } from "../service-presentation";
import { canonicalQuestionnaireForService } from "../service-questionnaires";
import { orderTotals, resolveServiceSelections, type RequestedServiceSelection } from "./selections";
import { assertDeadlineNotPast, parseDeadlineInput, standardConfirmedDeadline } from "./deadlines";

type CreateOrderInput = {
  selections: RequestedServiceSelection[];
  deadlinePreference: "STANDARD" | "SPECIFIC" | "FLEXIBLE";
  requestedDeadline?: string;
  name: string;
  email: string;
  phone: string;
  projectInfo: string;
  questionnaires: Record<string, Record<string, string>>;
};

function deadlineDate(preference: CreateOrderInput["deadlinePreference"], value?: string) {
  if (preference !== "SPECIFIC") return null;
  if (!value) throw new Error("Choose the requested deadline.");
  const parsed = parseDeadlineInput(value);
  assertDeadlineNotPast(parsed);
  return parsed;
}

async function createOrderTransaction(input: CreateOrderInput, newAccount?: { passwordHash: string }) {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const phone = input.phone.trim();
  const projectInfo = input.projectInfo.trim();
  const resolved = resolveServiceSelections(input.selections);
  const totals = orderTotals(resolved);
  const requestedDeadline = deadlineDate(input.deadlinePreference, input.requestedDeadline);

  return db.$transaction(async (tx) => {
    const prepared = [];
    for (const item of resolved) {
      const presented = presentedServiceBySlug.get(item.serviceSlug)!;
      const serviceData = {
        name: presented.name,
        category: presented.category,
        description: presented.description,
        price: presented.price,
        currency: "USD",
        turnaround: presented.turnaround,
        inputs: JSON.stringify(presented.inputs),
        deliverables: JSON.stringify(presented.receive),
        suitableFor: JSON.stringify(presented.suitableFor),
        active: true,
      };
      const service = await tx.service.upsert({
        where: { slug: item.serviceSlug },
        update: serviceData,
        create: { slug: item.serviceSlug, ...serviceData },
      });
      const questions = canonicalQuestionnaireForService(item.serviceSlug) ?? [];
      const answers = validateQuestionnaireAnswers(questions, input.questionnaires[item.serviceSlug] ?? {});
      prepared.push({ item, service, answers });
    }

    let user = await tx.user.findUnique({ where: { email } });
    const isNewUser = !user;
    if (user && newAccount) throw new Error("ACCOUNT_EXISTS");
    if (!user) {
      if (!newAccount) throw new Error("Account credentials are required for a new customer.");
      user = await tx.user.create({ data: { email, name, phone, passwordHash: newAccount.passwordHash } });
    } else {
      user = await tx.user.update({ where: { id: user.id }, data: { name, phone } });
    }

    const sequence = await tx.orderSequence.findUnique({ where: { id: "orders" } });
    const latest = await tx.order.findFirst({ orderBy: { number: "desc" }, select: { number: true } });
    const number = Math.max(sequence?.nextNumber ?? 1, (latest?.number ?? 0) + 1);
    if (sequence) {
      await tx.orderSequence.update({ where: { id: "orders" }, data: { nextNumber: number + 1 } });
    } else {
      await tx.orderSequence.create({ data: { id: "orders", nextNumber: number + 1 } });
    }

    const primary = prepared[0];
    const placedAt = new Date();
    const confirmedDeadline = standardConfirmedDeadline(placedAt, input.deadlinePreference, totals.oneTime > 0);
    const legacyResponses = { ...primary.answers } as Record<string, string>;
    if (primary.item.serviceOption) legacyResponses._serviceOption = primary.item.serviceOption;

    const order = await tx.order.create({
      data: {
        number,
        accessToken: randomUUID() + randomUUID(),
        userId: user.id,
        serviceId: primary.service.id,
        price: totals.oneTime,
        currency: "USD",
        affiliateProductType: resolved.some((item) =>
          item.serviceSlug === "dashboards-reporting" &&
          item.serviceOption === "Business Dashboard" &&
          !item.recurring
        ) ? "CUSTOM_DASHBOARD" : null,
        paymentStatus: totals.oneTime > 0 ? "UNPAID" : "NOT_APPLICABLE",
        projectInfo,
        questionnaireResponses: JSON.stringify(legacyResponses),
        deadlinePreference: input.deadlinePreference,
        requestedDeadline,
        confirmedDeadline,
        createdAt: placedAt,
        items: {
          create: prepared.map(({ item, service, answers }) => ({
            serviceId: service.id,
            serviceSlugSnapshot: item.serviceSlug,
            serviceNameSnapshot: item.serviceName,
            optionName: item.serviceOption || null,
            price: item.price,
            currency: item.currency,
            billingType: item.recurring ? "RECURRING_MONTHLY" : "ONE_TIME",
            turnaroundSnapshot: item.turnaround,
            questionnaireResponses: JSON.stringify(answers),
          })),
        },
      },
      include: { items: true },
    });

    return { order, isNewUser, totals };
  });
}

export async function createOrder(input: CreateOrderInput, newAccount?: { passwordHash: string }) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await createOrderTransaction(input, newAccount);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && attempt === 0) continue;
      throw error;
    }
  }
  throw new Error("Unable to create order.");
}
