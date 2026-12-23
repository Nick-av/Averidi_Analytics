import { db } from "@/lib/db/prisma";
import { portfolioContent } from "@/lib/portfolio-content";

function bundledExample(item: (typeof portfolioContent)[number]) {
  return {
    id: `bundled:${item.slug}`,
    slug: item.slug,
    title: item.title,
    category: item.category,
    description: item.description,
    imageUrl: null,
    caseStudy: JSON.stringify(item.caseStudy),
    published: true,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

/** Missing bundled examples remain visible; explicitly unpublished DB entries stay hidden. */
export async function publishedPortfolioItems() {
  const records = await db.portfolioItem.findMany({ orderBy: { updatedAt: "desc" } });
  const known = new Set(records.map((record) => record.slug));
  return [
    ...records.filter((record) => record.published),
    ...portfolioContent.filter((item) => !known.has(item.slug)).map(bundledExample),
  ];
}

export async function publishedPortfolioItem(slug: string) {
  const record = await db.portfolioItem.findUnique({ where: { slug } });
  if (record) return record.published ? record : null;
  const bundled = portfolioContent.find((item) => item.slug === slug);
  return bundled ? bundledExample(bundled) : null;
}
