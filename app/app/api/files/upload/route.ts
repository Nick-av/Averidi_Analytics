import { NextResponse } from "next/server";
import { getAuthorizedOrder } from "@/lib/orders/authorization";
import { FileValidationError, storeOrderFiles } from "@/lib/orders/files";
import { sameOrigin, getClientIp, consumeRateLimit } from "@/lib/auth";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });

  const limit = await consumeRateLimit("order:upload:" + getClientIp(req), 30, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many upload attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  try {
    const data = await req.formData();
    const orderId = String(data.get("orderId") ?? "");
    if (!orderId) return NextResponse.json({ error: "Order ID is required." }, { status: 400 });

    const authorized = await getAuthorizedOrder(req, orderId, String(data.get("accessToken") ?? ""));
    if (!authorized) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    if (authorized.order.projectDataDeletedAt) return NextResponse.json({ error: "Project data for this order has been deleted." }, { status: 409 });
    if (["COMPLETED", "CANCELLED"].includes(authorized.order.workStatus)) return NextResponse.json({ error: "New project files cannot be added after the project is closed." }, { status: 409 });

    const files = data.getAll("files").filter((value): value is File => value instanceof File);
    const createdFiles = await storeOrderFiles(orderId, files, authorized.order.items.length ? authorized.order.items.map((item) => item.service) : authorized.order.service);

    return NextResponse.json({
      ok: true,
      files: createdFiles.map((file) => ({
        id: file.id,
        name: file.name,
        size: file.size,
        mimeType: file.mimeType,
      })),
    });
  } catch (caught) {
    if (caught instanceof FileValidationError) {
      return NextResponse.json({ error: caught.message }, { status: 400 });
    }
    console.error("Order file upload failed.", caught);
    return NextResponse.json(
      { error: "Upload failed. Please try again." },
      { status: 500 },
    );
  }
}

