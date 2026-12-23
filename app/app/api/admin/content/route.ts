import { NextResponse } from "next/server";
import { readFile, stat } from "fs/promises";
import path from "path";
import { resolveUploadPath } from "@/lib/storage";
import { db } from "@/lib/db/prisma";
import { sameOrigin } from "@/lib/auth";
import { submitIndexNow } from "@/lib/indexnow";
import { insightSources } from "@/lib/editorial-evidence";
import { isAdmin } from "../auth";

class ArticleValidationError extends Error {}

function imagePathIsValid(value: string | null) {
  return !value || (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") && !/[\u0000-\u001f]/.test(value));
}

async function featuredImageExists(value: string) {
  try {
    const pathname = value.split(/[?#]/, 1)[0];
    let target: string;
    const uploaded = pathname.match(/^\/api\/insights\/images\/([0-9a-f-]{36}\.(?:jpg|png|webp|avif))$/i);
    if (uploaded) {
      target = resolveUploadPath(path.join("uploads/insights", uploaded[1]));
    } else {
      const publicRoot = path.resolve(process.cwd(), "public");
      target = path.resolve(publicRoot, decodeURIComponent(pathname.slice(1)));
      if (target !== publicRoot && !target.startsWith(publicRoot + path.sep)) return false;
    }
    if (!(await stat(target)).isFile()) return false;
    const bytes = await readFile(target);
    const extension = path.extname(target).toLowerCase();
    if (extension === ".jpg" || extension === ".jpeg") {
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    }
    if (extension === ".png") {
      return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    }
    if (extension === ".webp") {
      return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
    }
    if (extension === ".avif") {
      return bytes.toString("ascii", 4, 12).includes("ftyp") && /avif|avis/.test(bytes.toString("ascii", 8, 16));
    }
    if (extension === ".svg") {
      const svg = bytes.toString("utf8").replace(/^\uFEFF/, "").trimStart();
      return /^<svg[\s>]/i.test(svg) || /^<\?xml[^>]*>\s*<svg[\s>]/i.test(svg);
    }
    return false;
  } catch {
    return false;
  }
}

async function validateContentImages(content: string) {
  let inCodeBlock = false;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("```")) { inCodeBlock = !inCodeBlock; continue; }
    if (inCodeBlock) continue;
    const image = line.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
    if (!image) continue;
    const alt = image[1].trim();
    const src = image[2].trim();
    const caption = image[3] || "";
    if (!alt || alt.length > 250 || caption.length > 250 || !imagePathIsValid(src) || !(await featuredImageExists(src))) {
      throw new ArticleValidationError("Each article image needs descriptive alt text and an existing local image path.");
    }
  }
}

function readRelatedSlugs(value: unknown) {
  if (value === undefined || value === null || value === "") return [];
  if (!Array.isArray(value) || value.length > 50 || value.some((item) => typeof item !== "string" || !item.trim())) {
    throw new ArticleValidationError("Related articles must be selected from the article list.");
  }
  return [...new Set(value.map((item) => item.trim()))];
}

function readSources(value: unknown) {
  if (value === undefined || value === null || value === "") return [];
  if (!Array.isArray(value) || value.length > 30) throw new ArticleValidationError("Add no more than 30 article sources.");
  return value.map((item) => {
    if (!item || typeof item !== "object") throw new ArticleValidationError("Each source needs a title, publisher, URL and note.");
    const source = item as Record<string, unknown>;
    const title = typeof source.title === "string" ? source.title.trim() : "";
    const publisher = typeof source.publisher === "string" ? source.publisher.trim() : "";
    const url = typeof source.url === "string" ? source.url.trim() : "";
    const note = typeof source.note === "string" ? source.note.trim() : "";
    let parsed: URL;
    try { parsed = new URL(url); } catch { throw new ArticleValidationError("Each source must have a valid HTTP or HTTPS URL."); }
    if (!title || !publisher || !note || !["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
      throw new ArticleValidationError("Each source needs a title, publisher, valid HTTP or HTTPS URL and note.");
    }
    if (title.length > 200 || publisher.length > 160 || note.length > 1000 || url.length > 2048) {
      throw new ArticleValidationError("A source field is longer than the allowed limit.");
    }
    return { title, publisher, url: parsed.toString(), note };
  });
}

function readScheduledAt(value: unknown, published: boolean) {
  if (value === undefined || value === null || value === "") return null;
  if (published) throw new ArticleValidationError("Choose either publish now or schedule publication, not both.");
  if (typeof value !== "string") throw new ArticleValidationError("Choose a valid publication date and time.");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
    throw new ArticleValidationError("The scheduled publication time must be in the future.");
  }
  return date;
}

function validateArticleFields(title: string, category: string, content: string, excerpt: string, seoTitle: string, metaDescription: string) {
  if (!title || !category || !content.trim()) throw new ArticleValidationError("Title, category and article content are required.");
  if (title.length > 180 || category.length > 80 || content.length > 300000 || excerpt.length > 500 || seoTitle.length > 180 || metaDescription.length > 320) {
    throw new ArticleValidationError("One or more article fields exceed their allowed length.");
  }
}

async function validateRelatedSlugs(slugs: string[], currentSlug?: string) {
  if (currentSlug && slugs.includes(currentSlug)) throw new ArticleValidationError("An article cannot be related to itself.");
  if (!slugs.length) return;
  const matches = await db.article.findMany({ where: { slug: { in: slugs } }, select: { slug: true } });
  if (matches.length !== slugs.length) throw new ArticleValidationError("One or more related articles could not be found.");
}

function responseError(error: unknown, fallback: string) {
  if (error instanceof ArticleValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
    return NextResponse.json({ error: "That URL slug is already in use." }, { status: 409 });
  }
  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: "The article request is invalid." }, { status: 400 });
  }
  console.error("Admin article operation failed.", error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function GET(req: Request) {
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  return NextResponse.json(await db.article.findMany({ orderBy: { updatedAt: "desc" } }), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const body = await req.json();
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const category = typeof body.category === "string" ? body.category.trim() : "";
    const content = typeof body.content === "string" ? body.content : "";
    const excerpt = typeof body.excerpt === "string" ? body.excerpt.trim() : "";
    const seoTitle = typeof body.seoTitle === "string" ? body.seoTitle.trim() : "";
    const metaDescription = typeof body.metaDescription === "string" ? body.metaDescription.trim() : "";
    validateArticleFields(title, category, content, excerpt, seoTitle, metaDescription);
    if (slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return NextResponse.json({ error: "Use a lowercase URL slug with words separated by hyphens." }, { status: 400 });
    }
    const featuredImageUrl = body.featuredImageUrl ? String(body.featuredImageUrl).trim() : null;
    const featuredImageAlt = typeof body.featuredImageAlt === "string" ? body.featuredImageAlt.trim() : "";
    if (featuredImageAlt.length > 250) throw new ArticleValidationError("Featured image alt text must be 250 characters or fewer.");
    if ((featuredImageUrl && featuredImageUrl.length > 2048) || !imagePathIsValid(featuredImageUrl) || (featuredImageUrl && !(await featuredImageExists(featuredImageUrl)))) {
      return NextResponse.json({ error: "Choose an existing local image or upload it to the image library." }, { status: 400 });
    }
    await validateContentImages(content);
    const relatedSlugs = readRelatedSlugs(body.relatedSlugs);
    await validateRelatedSlugs(relatedSlugs, slug);
    const sources = readSources(body.sources);
    const published = body.published === true;
    const scheduledAt = readScheduledAt(body.scheduledAt, published);
    const article = await db.article.create({
      data: {
        slug, title, category, content, featuredImageUrl, featuredImageAlt: featuredImageAlt || null,
        excerpt: excerpt || null,
        relatedSlugs: JSON.stringify(relatedSlugs),
        sources: JSON.stringify(sources),
        featured: body.featured === true,
        seoTitle: seoTitle || null,
        metaDescription: metaDescription || null,
        noIndex: body.noIndex === true,
        published,
        publishedAt: published ? new Date() : null,
        scheduledAt,
      },
    });
    if (article.published) await submitIndexNow(["/insights/" + article.slug]);
    return NextResponse.json(article, { status: 201 });
  } catch (error) {
    return responseError(error, "Unable to create article.");
  }
}

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  if (!isAdmin(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const body = await req.json();
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const category = typeof body.category === "string" ? body.category.trim() : "";
    const content = typeof body.content === "string" ? body.content : "";
    const excerpt = typeof body.excerpt === "string" ? body.excerpt.trim() : "";
    const seoTitle = typeof body.seoTitle === "string" ? body.seoTitle.trim() : "";
    const metaDescription = typeof body.metaDescription === "string" ? body.metaDescription.trim() : "";
    if (!id) return NextResponse.json({ error: "Article ID is required." }, { status: 400 });
    validateArticleFields(title, category, content, excerpt, seoTitle, metaDescription);
    if (slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return NextResponse.json({ error: "Use a lowercase URL slug with words separated by hyphens." }, { status: 400 });
    }
    const existing = await db.article.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "Article not found." }, { status: 404 });
    const featuredImageUrl = body.featuredImageUrl ? String(body.featuredImageUrl).trim() : null;
    const featuredImageAlt = typeof body.featuredImageAlt === "string" ? body.featuredImageAlt.trim() : "";
    if (featuredImageAlt.length > 250) throw new ArticleValidationError("Featured image alt text must be 250 characters or fewer.");
    if ((featuredImageUrl && featuredImageUrl.length > 2048) || !imagePathIsValid(featuredImageUrl) || (featuredImageUrl && featuredImageUrl !== existing.featuredImageUrl && !(await featuredImageExists(featuredImageUrl)))) {
      return NextResponse.json({ error: "Choose an existing local image or upload it to the image library." }, { status: 400 });
    }
    await validateContentImages(content);
    const relatedSlugs = readRelatedSlugs(body.relatedSlugs);
    await validateRelatedSlugs(relatedSlugs, slug);
    const sources = body.sources === undefined
      ? (slug !== existing.slug && existing.sources === null ? JSON.stringify(insightSources[existing.slug] ?? []) : existing.sources)
      : JSON.stringify(readSources(body.sources));
    const published = body.published === undefined ? existing.published : body.published === true;
    const scheduledAt = body.scheduledAt === undefined
      ? (published || body.published === false ? null : existing.scheduledAt)
      : readScheduledAt(body.scheduledAt, published);
    const article = await db.$transaction(async (tx) => {
      const updated = await tx.article.update({
        where: { id },
        data: {
          slug, title, category, content, featuredImageUrl, featuredImageAlt: featuredImageAlt || null,
          excerpt: excerpt || null,
          relatedSlugs: JSON.stringify(relatedSlugs),
          sources,
          featured: body.featured === true,
          seoTitle: seoTitle || null,
          metaDescription: metaDescription || null,
          noIndex: body.noIndex === true,
          published,
          publishedAt: published ? existing.publishedAt ?? new Date() : null,
          scheduledAt,
        },
      });
      if (slug !== existing.slug) {
        const linkedArticles = await tx.article.findMany({
          where: { id: { not: id } },
          select: { id: true, relatedSlugs: true },
        });
        for (const linked of linkedArticles) {
          try {
            const linkedSlugs = JSON.parse(linked.relatedSlugs || "[]");
            if (Array.isArray(linkedSlugs) && linkedSlugs.includes(existing.slug)) {
              await tx.article.update({
                where: { id: linked.id },
                data: { relatedSlugs: JSON.stringify(linkedSlugs.map((item) => item === existing.slug ? slug : item)) },
              });
            }
          } catch {
            // Preserve unrelated legacy relationship data that cannot be parsed.
          }
        }
        await tx.articleRedirect.updateMany({ where: { toSlug: existing.slug }, data: { toSlug: slug } });
        await tx.articleRedirect.deleteMany({ where: { fromSlug: slug } });
        await tx.articleRedirect.upsert({
          where: { fromSlug: existing.slug },
          create: { fromSlug: existing.slug, toSlug: slug },
          update: { toSlug: slug },
        });
      }
      return updated;
    });
    if (existing.published || article.published) {
      await submitIndexNow([...new Set(["/insights/" + existing.slug, "/insights/" + article.slug])]);
    }
    return NextResponse.json(article);
  } catch (error) {
    return responseError(error, "Unable to update article.");
  }
}
