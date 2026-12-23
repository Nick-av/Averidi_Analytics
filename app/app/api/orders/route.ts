import { NextResponse } from "next/server";
import { createHash, randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { orderSchema } from "@/lib/orders/validation";
import { createOrder } from "@/lib/orders/create";
import { createSession, getSessionUser, hashPassword, isValidPassword, normalizeEmail, sameOrigin, getClientIp, consumeRateLimit, isAdminImpersonating } from "@/lib/auth";
import { db } from "@/lib/db/prisma";
import { setOrderAccessCookie } from "@/lib/orders/access";
import { recordAnalyticsEvent } from "@/lib/analytics";
import { attributionFromRequest } from "@/lib/acquisition-attribution";
import { sendEmail } from "@/lib/notifications";
import { clearAffiliateReferralCookie, getAffiliateClickIdFromRequest } from "@/lib/affiliate/cookies";
import { attachAffiliateReferral, runAffiliateAssociationSafely } from "@/lib/affiliate/referrals";

export async function POST(req: Request) {
  if (!sameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const limit = await consumeRateLimit("order:create:" + getClientIp(req), 10, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many order attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  try {
    const input = orderSchema.parse(await req.json());
    const sessionUser = await getSessionUser();
    const email = normalizeEmail(input.email);

    if (sessionUser && normalizeEmail(sessionUser.email) !== email) {
      return NextResponse.json(
        { error: "When you are signed in, please use the email address on your account.", code: "EMAIL_MISMATCH", field: "email" },
        { status: 409 },
      );
    }

    const existingUser = await db.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser && (!sessionUser || sessionUser.id !== existingUser.id)) {
      return NextResponse.json(
        {
          error: "An account with this email already exists. Please sign in to continue.",
          code: "ACCOUNT_EXISTS",
          returnTo: "/account/orders",
        },
        { status: 409 },
      );
    }

    let newAccount: { passwordHash: string } | undefined;
    if (!existingUser) {
      const password = String(input.password ?? "");
      const confirmPassword = String(input.confirmPassword ?? "");
      if (!isValidPassword(password)) {
        return NextResponse.json({ error: "Choose a password between 8 and 128 characters.", field: "order-password" }, { status: 400 });
      }
      if (password !== confirmPassword) {
        return NextResponse.json({ error: "The passwords do not match. Enter the same password in both fields.", field: "order-confirm-password" }, { status: 400 });
      }
      newAccount = { passwordHash: hashPassword(password) };
    }

    const result = await createOrder(input, newAccount);
    const affiliateClickId = getAffiliateClickIdFromRequest(req);
    const referralAssociation = affiliateClickId
      ? await runAffiliateAssociationSafely(
          { flow: "order_creation", userId: result.order.userId, clickId: affiliateClickId },
          async () => {
            if (await isAdminImpersonating()) return null;
            return db.$transaction((tx) =>
              attachAffiliateReferral(tx, result.order.userId, affiliateClickId),
            );
          },
        )
      : null;

    let authenticated = Boolean(sessionUser && sessionUser.id === result.order.userId);
    if (result.isNewUser) {
      const raw = randomBytes(32).toString("hex");
      await db.verificationToken.deleteMany({ where: { userId: result.order.userId } });
      await db.verificationToken.create({
        data: {
          userId: result.order.userId,
          tokenHash: createHash("sha256").update(raw).digest("hex"),
          expiresAt: new Date(Date.now() + 86400000),
        },
      });
      const verificationUrl = (process.env.NEXT_PUBLIC_URL ?? new URL(req.url).origin)
        + "/account/verify?token=" + encodeURIComponent(raw);
      await sendEmail(
        email,
        "Verify your account",
        "Verify your account: " + verificationUrl,
        "order-account-verification:" + result.order.userId,
      );
      await createSession(result.order.userId);
      authenticated = true;
    }

    const response = NextResponse.json({
      order: {
        id: result.order.id,
        number: result.order.number,
        paymentStatus: result.order.paymentStatus,
        workStatus: result.order.workStatus,
        authenticated,
        isNewAccount: result.isNewUser,
        oneTimeTotal: result.totals.oneTime,
        recurringMonthly: result.totals.recurringMonthly,
        requiresPayment: result.totals.oneTime > 0,
      },
    });

    if (referralAssociation) clearAffiliateReferralCookie(response);
    setOrderAccessCookie(response, result.order.id, result.order.accessToken);
    await recordAnalyticsEvent({event:"ORDER_CREATED",path:"/order",userId:result.order.userId,metadata:{orderId:result.order.id,oneTimeTotal:result.totals.oneTime,recurringMonthly:result.totals.recurringMonthly,attribution:attributionFromRequest(req)}}).catch(()=>{});
    return response;
  } catch (error) {
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      const rawField = typeof issue?.path?.[0] === "string" ? issue.path[0] : undefined;
      const fieldMap: Record<string,string> = { selections: "service-selection", password: "order-password", confirmPassword: "order-confirm-password" };
      const field = rawField ? (fieldMap[rawField] ?? rawField) : undefined;
      const messages: Record<string,string> = {
        name: "Enter your name using at least 2 characters.",
        email: "Enter a valid email address.",
        phone: "Enter a phone number using at least 7 characters.",
        projectInfo: "Describe what you want to understand or accomplish using at least 10 characters.",
        requestedDeadline: "Choose your requested completion date.",
        "service-selection": "Select at least one service for this project.",
        "order-password": "Choose a password between 8 and 128 characters.",
        "order-confirm-password": "The passwords do not match. Enter the same password in both fields.",
      };
      const errorMessage = rawField === "selections" && issue?.code === "custom" ? issue.message : field && messages[field] ? messages[field] : "Please check the order details and try again.";
      return NextResponse.json(
        { error: errorMessage, field },
        { status: 400 },
      );
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "The order could not be created because of a conflict. Please try again." }, { status: 409 });
    }

    if (error instanceof Error && error.message === "ACCOUNT_EXISTS") {
      return NextResponse.json({ error: "An account with this email already exists. Please sign in to continue.", code: "ACCOUNT_EXISTS", returnTo: "/account/orders" }, { status: 409 });
    }

    if (error instanceof Error && error.message === "Service not available") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to create the order right now. Please try again." }, { status: 500 });
  }
}