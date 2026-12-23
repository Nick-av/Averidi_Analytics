import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { getAuthorizedOrder } from "@/lib/orders/authorization";
import { notifyAdmin } from "@/lib/notifications";
import { FileValidationError, storeOrderFiles } from "@/lib/orders/files";
import { sameOrigin, getClientIp, consumeRateLimit } from "@/lib/auth";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

  const limit = await consumeRateLimit("order:chat:" + getClientIp(req), 60, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many messages. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  try {
    const data = await req.formData();
    const orderId = String(data.get("orderId") ?? "");
    const authorized = await getAuthorizedOrder(req, orderId, String(data.get("accessToken") ?? ""));
    if (!authorized) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    const body = String(data.get("body") ?? "").trim();
    const attachment = data.get("file");
    const file = attachment instanceof File && attachment.size ? attachment : null;

    if (!body && !file) return NextResponse.json({ error: "Message or attachment is required." }, { status: 400 });
    if (body.length > 5000) return NextResponse.json({ error: "Message is too long." }, { status: 400 });

    if (file && authorized.order.projectDataDeletedAt) return NextResponse.json({ error: "Project attachments have been deleted and new project files cannot be added to this closed record." }, { status: 409 });
    if (file && ["COMPLETED", "CANCELLED"].includes(authorized.order.workStatus)) return NextResponse.json({ error: "New project attachments cannot be added after the project is closed." }, { status: 409 });

    let fileId: string | undefined;
    if (file) {
      const [created] = await storeOrderFiles(authorized.order.id, [file], authorized.order.service);
      fileId = created.id;
    }

    const message = await db.message.create({
      data: { orderId: authorized.order.id, senderRole: "CUSTOMER", body, fileId },
      include: { file: true },
    });

    await notifyAdmin(
      "CUSTOMER_MESSAGE",
      "New customer message",
      "A customer sent a new message about an order.",
      authorized.order.id,
    );

    return NextResponse.json({ message });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Unable to send message." },
      { status: caught instanceof FileValidationError ? 400 : 500 },
    );
  }
}
