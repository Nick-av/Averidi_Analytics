import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/auth";
import { db } from "@/lib/db/prisma";
import { cronSecretReady } from "@/lib/server-secrets";
import { submitIndexNow } from "@/lib/indexnow";

export async function POST(req: Request) {
  if (!cronSecretReady()) return NextResponse.json({ error: "Cron is not securely configured." }, { status: 503 });
  if (req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (req.headers.has("origin") && !sameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const now = new Date();
  const due = await db.article.findMany({
    where: { published: false, scheduledAt: { lte: now } },
    select: { id: true, slug: true },
    orderBy: { scheduledAt: "asc" },
  });
  const publishedSlugs: string[] = [];
  for (const article of due) {
    const result = await db.article.updateMany({
      where: { id: article.id, published: false, scheduledAt: { lte: now } },
      data: { published: true, publishedAt: now, scheduledAt: null },
    });
    if (result.count === 1) publishedSlugs.push(article.slug);
  }
  if (publishedSlugs.length) {
    await submitIndexNow(publishedSlugs.map((slug) => "/insights/" + slug));
  }

  return NextResponse.json({ ok: true, published: publishedSlugs.length, checked: due.length });
}
