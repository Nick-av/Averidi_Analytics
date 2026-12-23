import { NextResponse } from "next/server";
import { getSessionUser, isAdminImpersonating, sameOrigin } from "@/lib/auth";
import { db } from "@/lib/db/prisma";

const LIMITS = { name: 120, companyName: 160, industry: 120, country: 120, phone: 40 } as const;
type EditableField = keyof typeof LIMITS;

function profile(user: { id:string; name:string; email:string; companyName:string|null; industry:string|null; country:string|null; phone:string|null }) {
  return { id:user.id, name:user.name, email:user.email, companyName:user.companyName, industry:user.industry, country:user.country, phone:user.phone };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  return NextResponse.json({ user: profile(user) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (await isAdminImpersonating()) return NextResponse.json({ error: "Profile changes are disabled while viewing as a customer." }, { status: 403 });

  try {
    const body = await req.json();
    const data: { name?: string; companyName?: string | null; industry?: string | null; country?: string | null; phone?: string | null } = {};

    for (const field of Object.keys(LIMITS) as EditableField[]) {
      if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
      const value = String(body[field] ?? "").trim();
      if (value.length > LIMITS[field]) return NextResponse.json({ error: field + " is too long." }, { status: 400 });
      if (field === "name") {
        if (!value) return NextResponse.json({ error: "Name is required." }, { status: 400 });
        data.name = value;
      } else {
        data[field] = value || null;
      }
    }

    if (!Object.keys(data).length) return NextResponse.json({ user: profile(user) });
    const updated = await db.user.update({ where: { id: user.id }, data });
    return NextResponse.json({ ok: true, user: profile(updated) });
  } catch {
    return NextResponse.json({ error: "Unable to update profile." }, { status: 400 });
  }
}
