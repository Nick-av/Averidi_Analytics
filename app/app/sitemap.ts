import { MetadataRoute } from "next";
import { db } from "@/lib/db/prisma";
import { BRAND } from "@/lib/brand";
import { presentedServices } from "@/lib/service-presentation";
import { insightPillars } from "@/lib/insight-taxonomy";
import { publishedPortfolioItems } from "@/lib/published-portfolio";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = BRAND.siteUrl;
  const portfolios = await publishedPortfolioItems();
  const articles = await db.article.findMany({ where: { published: true, noIndex: false }, select: { slug: true, updatedAt: true } });

  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: base + "/services", changeFrequency: "weekly", priority: 0.9 },
    { url: base + "/services/averidi-analyst", changeFrequency: "weekly", priority: 0.9 },
    { url: base + "/start", changeFrequency: "monthly", priority: 0.8 },
    { url: base + "/contact", changeFrequency: "monthly", priority: 0.7 },
    { url: base + "/affiliate", changeFrequency: "monthly", priority: 0.6 },
    { url: base + "/affiliate/terms", changeFrequency: "yearly", priority: 0.4 },
    { url: base + "/support", changeFrequency: "monthly", priority: 0.6 },
    { url: base + "/about", changeFrequency: "monthly", priority: 0.7 },
    { url: base + "/methodology", changeFrequency: "monthly", priority: 0.6 },
    { url: base + "/editorial-standards", changeFrequency: "monthly", priority: 0.6 },
    { url: base + "/portfolio", changeFrequency: "monthly", priority: 0.7 },
    { url: base + "/portfolio/customer-churn-prediction", changeFrequency: "monthly", priority: 0.7 },
    { url: base + "/insights", changeFrequency: "weekly", priority: 0.7 },
    { url: base + "/privacy", changeFrequency: "yearly", priority: 0.3 },
    { url: base + "/terms", changeFrequency: "yearly", priority: 0.3 },
    ...insightPillars.map((pillar) => ({
      url: base + "/insights/topic/" + pillar.slug,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...presentedServices.map((service) => ({
      url: base + "/services/" + service.slug,
      changeFrequency: "monthly" as const,
      priority: service.slug === "data-business-check" ? 0.9 : 0.8,
    })),
    ...portfolios.map((item) => ({
      url: base + "/portfolio/" + item.slug,
      ...(item.id.startsWith("bundled:") ? {} : { lastModified: item.updatedAt }),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    ...articles.map((article) => ({
      url: base + "/insights/" + article.slug,
      lastModified: article.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
