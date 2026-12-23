import { NextResponse } from "next/server";
import { isAdmin } from "../auth";
import { productionReadiness } from "@/lib/server-secrets";

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  return NextResponse.json(productionReadiness(), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
