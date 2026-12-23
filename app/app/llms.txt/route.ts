import { db } from "@/lib/db/prisma";
import { BRAND } from "@/lib/brand";
import { insightPillars } from "@/lib/insight-taxonomy";
import { presentedServices } from "@/lib/service-presentation";

export const dynamic = 'force-dynamic';

export const revalidate = 3600;

export async function GET() {
  const articles = await db.article.findMany({
    where: { published: true, noIndex: false },
    orderBy: { publishedAt: "desc" },
    select: { title: true, slug: true, category: true, excerpt: true, publishedAt: true },
  });

  const lines = [
    "# " + BRAND.name,
    "",
    "> " + BRAND.description,
    "",
    "Canonical website: " + BRAND.siteUrl,
    "Language: English (en-US)",
    "",
    "## About",
    "",
    BRAND.name + " provides practical business data and analytics guidance for small and mid-sized businesses. Its content covers business performance, data foundations, reporting, dashboards, forecasting and predictive modeling.",
    "",
    "## Core pages",
    "",
    "- Home: " + BRAND.siteUrl,
    "- Insights: " + BRAND.siteUrl + "/insights",
    "- Methodology: " + BRAND.siteUrl + "/methodology",
    "- Editorial standards: " + BRAND.siteUrl + "/editorial-standards",
    "- Services: " + BRAND.siteUrl + "/services",
    "- Sitemap: " + BRAND.siteUrl + "/sitemap.xml",
    "",
    "## Insight topics",
    "",
    ...insightPillars.map((pillar) => "- " + pillar.name + ": " + BRAND.siteUrl + "/insights/topic/" + pillar.slug + " — " + pillar.description),
    "",
    "## Published articles",
    "",
    ...articles.map((article) => "- [" + article.title + "](" + BRAND.siteUrl + "/insights/" + article.slug + ")" + (article.excerpt ? " — " + article.excerpt : "") + " (Category: " + article.category + ")"),
    "",
    "## Services",
    "",
    ...presentedServices.map((service) => "- " + service.name + ": " + BRAND.siteUrl + "/services/" + service.slug),
    "",
    "## Editorial and evidence approach",
    "",
    "- Distinguish observed evidence from interpretation, assumptions and estimates.",
    "- Prefer primary or authoritative sources for external factual claims.",
    "- Explain analytical methods and relevant limitations.",
    "- Do not present illustrative examples as measured customer results.",
    "- Cite the published article and its linked primary references when summarizing factual claims.",
    "",
    "## Contact",
    "",
    BRAND.contact.email,
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
