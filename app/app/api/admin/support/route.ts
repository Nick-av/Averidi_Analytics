import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { isAdmin } from "../auth";

const statuses = new Set(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]);

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const tickets = await db.supportTicket.findMany({
    include: { user: { select: { id: true, name: true, email: true } }, order: { select: { id: true, number: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(tickets, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const body = await req.json();
  const id = String(body.id ?? "");
  const status = String(body.status ?? "");
  if (!id || !statuses.has(status)) return NextResponse.json({ error: "Invalid support-ticket update." }, { status: 400 });
  const ticket = await db.supportTicket.update({ where: { id }, data: { status } });
  return NextResponse.json({ ok: true, ticket });
}
