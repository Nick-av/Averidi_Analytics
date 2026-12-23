import { NextResponse } from "next/server";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { submitIndexNow } from "@/lib/indexnow";
import { isAdmin } from "../../auth";
import { PUT as updateArticle } from "../route";

export async function PATCH(req: Request, { params }: { params: Promise<{ articleId: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { articleId } = await params;
  try {
    const body = await req.json();
    const existing = await db.article.findUnique({ where: { id: articleId } });
    if (!existing) return NextResponse.json({ error: "Article not found." }, { status: 404 });

    let relatedSlugs: string[] = [];
    try {
      const parsed = JSON.parse(existing.relatedSlugs || "[]");
      if (Array.isArray(parsed)) relatedSlugs = parsed.filter((slug): slug is string => typeof slug === "string");
    } catch {
      relatedSlugs = [];
    }

    const merged = {
      id: articleId,
      slug: Object.prototype.hasOwnProperty.call(body, "slug") ? body.slug : existing.slug,
      title: Object.prototype.hasOwnProperty.call(body, "title") ? body.title : existing.title,
      category: Object.prototype.hasOwnProperty.call(body, "category") ? body.category : existing.category,
      content: Object.prototype.hasOwnProperty.call(body, "content") ? body.content : existing.content,
      featuredImageUrl: Object.prototype.hasOwnProperty.call(body, "featuredImageUrl") ? body.featuredImageUrl : existing.featuredImageUrl,
      featuredImageAlt: existing.featuredImageAlt ?? "",
      excerpt: existing.excerpt ?? "",
      relatedSlugs,
      featured: existing.featured,
      seoTitle: Object.prototype.hasOwnProperty.call(body, "seoTitle") ? body.seoTitle : existing.seoTitle ?? "",
      metaDescription: Object.prototype.hasOwnProperty.call(body, "metaDescription") ? body.metaDescription : existing.metaDescription ?? "",
      noIndex: existing.noIndex,
      published: Object.prototype.hasOwnProperty.call(body, "published") ? body.published : existing.published,
      ...(Object.prototype.hasOwnProperty.call(body, "scheduledAt") ? { scheduledAt: body.scheduledAt } : {}),
    };

    const headers = new Headers(req.headers);
    headers.delete("content-length");
    const updateRequest = new Request(req.url, {
      method: "PUT",
      headers,
      body: JSON.stringify(merged),
    });
    return updateArticle(updateRequest);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update article." }, { status: 400 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ articleId: string }> }) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { articleId } = await params;
  try {
    const article = await db.article.findUnique({ where: { id: articleId } });
    if (!article) return NextResponse.json({ error: "Article not found." }, { status: 404 });

    await db.$transaction(async (tx) => {
      const candidates = await tx.article.findMany({ where: { id: { not: articleId } }, select: { id: true, relatedSlugs: true } });
      for (const candidate of candidates) {
        try {
          const related = JSON.parse(candidate.relatedSlugs || "[]");
          if (Array.isArray(related) && related.includes(article.slug)) {
            await tx.article.update({
              where: { id: candidate.id },
              data: { relatedSlugs: JSON.stringify(related.filter((slug) => slug !== article.slug)) },
            });
          }
        } catch {
          // Preserve unrelated legacy relationship data that cannot be parsed.
        }
      }
      await tx.articleRedirect.deleteMany({ where: { OR: [{ fromSlug: article.slug }, { toSlug: article.slug }] } });
      await tx.article.delete({ where: { id: articleId } });
    });

    if (article.published) await submitIndexNow(["/insights/" + article.slug]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to delete article." }, { status: 500 });
  }
}
