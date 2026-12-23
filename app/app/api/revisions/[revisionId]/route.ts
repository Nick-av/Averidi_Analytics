import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { isAdmin } from "../../admin/auth";
import { sameOrigin } from "@/lib/auth";

export async function PATCH(req: Request, { params }: { params: Promise<{ revisionId: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const { revisionId } = await params;
  const body = await req.json();
  const allowed = new Set(["REQUESTED", "IN_PROGRESS", "COMPLETED", "DECLINED"]);
  if (!allowed.has(body.status)) return NextResponse.json({ error: "Invalid revision status." }, { status: 400 });
  const revision = await db.revision.update({ where: { id: revisionId }, data: { status: body.status } });
  return NextResponse.json({ ok: true, revision });
}