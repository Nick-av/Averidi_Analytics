import { NextResponse } from "next/server";
import { releaseMaturedAffiliateCommissions } from "@/lib/affiliate/commissions";
import { cronSecretReady } from "@/lib/server-secrets";

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!cronSecretReady()) {
    return NextResponse.json({ error: "Cron is not securely configured." }, { status: 503 });
  }
  if (req.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const released = await releaseMaturedAffiliateCommissions(new Date());
  return NextResponse.json({ ok: true, released });
}
