import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { getAuthorizedOrder } from "@/lib/orders/authorization";
import { readFile } from "fs/promises";
import { resolveUploadPath } from "@/lib/storage";

export async function GET(req: Request, { params }: { params: Promise<{ deliverableId: string }> }) {
  const { deliverableId } = await params;
  const deliverable = await db.deliverable.findUnique({
    where: { id: deliverableId },
    select: { id: true, orderId: true, name: true, path: true, mimeType: true },
  });

  if (!deliverable) return NextResponse.json({ error: "Deliverable not found." }, { status: 404 });

  const authorized = await getAuthorizedOrder(
    req,
    deliverable.orderId,
    new URL(req.url).searchParams.get("token") ?? "",
  );

  if (!authorized) return NextResponse.json({ error: "Deliverable not found." }, { status: 404 });

  try {
    const content = await readFile(resolveUploadPath(deliverable.path));

    return new Response(content, {
      headers: {
        "Content-Type": deliverable.mimeType,
        "Content-Disposition":
          'attachment; filename="' + deliverable.name.replace(/["\\\r\n]/g, "_") + '"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Deliverable is unavailable." }, { status: 404 });
  }
}
