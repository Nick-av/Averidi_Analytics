import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { notifyUser } from "@/lib/notifications";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { isAdmin } from "../../../auth";
import { resolveUploadPath } from "@/lib/storage";
import { sameOrigin } from "@/lib/auth";

const MAX = 25 * 1024 * 1024;
const EXT = new Set([".csv", ".xlsx", ".xls", ".json", ".txt", ".pdf"]);

function ext(name: string) {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i).toLowerCase() : "";
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ orderId: string }> },
) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const { orderId } = await params;
    const d = await req.formData();
    const body = String(d.get("body") ?? "").trim();
    const f = d.get("file");
    const o = await db.order.findUnique({ where: { id: orderId } });

    if (!o) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (!body && !(f instanceof File && f.size)) {
      return NextResponse.json({ error: "Message or attachment is required." }, { status: 400 });
    }
    if (body.length > 5000) {
      return NextResponse.json({ error: "Message is too long." }, { status: 400 });
    }

    if (f instanceof File && f.size && o.projectDataDeletedAt) {
      return NextResponse.json({ error: "Project data has been deleted; new project attachments cannot be added." }, { status: 409 });
    }
    if (f instanceof File && f.size && ["COMPLETED", "CANCELLED"].includes(o.workStatus)) {
      return NextResponse.json({ error: "New project attachments cannot be added after the project is closed." }, { status: 409 });
    }

    let fileId: string | undefined;

    if (f instanceof File && f.size) {
      if (f.size > MAX || !EXT.has(ext(f.name))) {
        return NextResponse.json({ error: "Invalid attachment." }, { status: 400 });
      }

      const dir = resolveUploadPath(path.join("uploads", orderId));
      await mkdir(dir, { recursive: true });

      const safe = f.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const rel = path.join("uploads", orderId, "chat-" + crypto.randomUUID() + "-" + safe);
      await writeFile(resolveUploadPath(rel), Buffer.from(await f.arrayBuffer()));

      fileId = (
        await db.file.create({
          data: {
            orderId,
            name: f.name,
            path: rel,
            size: f.size,
            mimeType: f.type || "application/octet-stream",
          },
        })
      ).id;
    }

    const m = await db.message.create({
      data: { orderId, senderRole: "ADMIN", body, fileId },
      include: { file: true },
    });

    await notifyUser(
      o.userId,
      "ADMIN_MESSAGE",
      "New message about your order",
      "You have a new message from Averidi.",
      orderId,
    );

    return NextResponse.json({ ok: true, message: m });
  } catch {
    return NextResponse.json({ error: "Unable to send message." }, { status: 500 });
  }
}
