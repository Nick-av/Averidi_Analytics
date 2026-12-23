import { NextResponse } from "next/server";
import { getAuthorizedOrder } from "@/lib/orders/authorization";

export async function GET(req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const authorized = await getAuthorizedOrder(
    req,
    orderId,
    new URL(req.url).searchParams.get("token") ?? "",
  );

  if (!authorized) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const { accessToken: _accessToken, projectDataRetentionHoldReason: _holdReason, ...safeOrder } = authorized.order;
  return NextResponse.json(safeOrder);
}
