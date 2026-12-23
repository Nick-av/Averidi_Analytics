import { NextResponse } from "next/server";
import { dashboardAdminBridgeJwks } from "@/lib/dashboard-admin-bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(dashboardAdminBridgeJwks(), {
      headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=60" },
    });
  } catch {
    return NextResponse.json({ error: "ADMIN_BRIDGE_NOT_CONFIGURED" }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
