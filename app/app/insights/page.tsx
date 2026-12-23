import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db/prisma";
import { BRAND } from "@/lib/brand";
import { insightPillars } from "@/lib/insight-taxonomy";
import { serializeJsonLd } from "@/lib/json-ld";
import type { Metadata } from "next";

function parsePage(value?: string) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; page?: string }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const description = "Practical guides about business data analysis, KPIs, dashboards, reporting, forecasting and analytics for small and mid-sized businesses.";
  const page = parsePage(params.page);
  const filtered = Boolean(params.category);
  const canonical = filtered
    ? BRAND.siteUrl + "/insights"
    : BRAND.siteUrl + "/insights" + (page > 1 ? "?page=" + page : "");
  const title = page > 1 && !filtered ? "Insights — Page " + page : "Insights — Business Data & Analytics";
  return {
    title,
    description,
    alternates: { canonical },
    robots: filtered ? { index: false, follow: true } : undefined,
    openGraph: {
      title,
      description,
      url: canonical,
      type: "website",
      siteName: BRAND.name,
      images: [{ url: BRAND.socialImagePath }],
    },
    twitter: { card: "summary_large_image", title, description, images: [BRAND.socialImagePath] },
  };
}

function readingTime(content: string) {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

function visualClass(category: string) {
  if (category === "Sales Analysis") return "sales";
  if (category === "Dashboards") return "dashboard";
  if (category === "KPIs") return "kpi";
  return "general";
}

export default async function Insights({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; page?: string }>;
}) {
  const { category, page } = await searchParams;
  const currentPage = parsePage(page);
  const pageSize = 9;
  const articleWhere = {
    published: true,
    ...(category ? { category } : {}),
  };

  const [totalArticles, categories] = await Promise.all([
    db.article.count({ where: articleWhere }),
    db.article.findMany({
      where: { published: true },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(totalArticles / pageSize));

  if (currentPage > totalPages) {
    notFound();
  }

  const articles = await db.article.findMany({
    where: articleWhere,
    orderBy: [{ featured: "desc" }, { publishedAt: "desc" }],
    skip: (currentPage - 1) * pageSize,
    take: pageSize,
  });

  const featured = !category && currentPage === 1 ? articles.find((article) => article.featured) : null;
  const gridArticles = featured
    ? articles.filter((article) => article.id !== featured.id)
    : articles;
  const collectionUrl = category
    ? BRAND.siteUrl + "/insights"
    : BRAND.siteUrl + "/insights" + (currentPage > 1 ? "?page=" + currentPage : "");
  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": collectionUrl + "#page",
    url: collectionUrl,
    name: "Averidi Insights",
    description: "Practical guides about business data analysis, KPIs, dashboards, reporting, forecasting and analytics for small and mid-sized businesses.",
    inLanguage: "en-US",
    isPartOf: { "@id": BRAND.siteUrl + "/#website" },
    publisher: { "@id": BRAND.siteUrl + "/#organization" },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: articles.map((article, index) => ({
        "@type": "ListItem",
        position: (currentPage - 1) * pageSize + index + 1,
        url: BRAND.siteUrl + "/insights/" + article.slug,
        name: article.title,
      })),
    },
  };

  return (
    <main className="page-shell insights-directory">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionSchema) }} />
      <section className="directory-hero">
        <div>
          <p className="eyebrow">INSIGHTS</p>
          <h1>Practical guidance for using business data.</h1>
          <p className="directory-lead">
            Clear explanations of analysis, reporting, dashboards, KPIs,
            forecasting and how to get useful information from the data you
            already have.
          </p>
        </div>
        <div className="directory-facts">
          <span><b>Owners &amp; managers</b> making decisions</span>
          <span><b>Sales &amp; marketing</b> teams</span>
          <span><b>Operations &amp; reporting</b> teams</span>
        </div>
      </section>

      <section className="section" aria-labelledby="insight-pillars-title">
        <div className="section-heading split-heading">
          <div>
            <p className="eyebrow">EXPLORE BY BUSINESS PROBLEM</p>
            <h2 id="insight-pillars-title">Four analytical topics connect the guides.</h2>
          </div>
          <p>Each topic groups practical guides around a business question, then connects the reading to the relevant analytical method, service and related analysis.</p>
        </div>
        <div className="related-grid">
          {insightPillars.map((pillar, index) => (
            <Link className="related-card" href={"/insights/topic/" + pillar.slug} key={pillar.slug}>
              <span>{String(index + 1).padStart(2, "0")} · {pillar.shortName}</span>
              <strong>{pillar.name}</strong>
              <small>{pillar.question} ↗</small>
            </Link>
          ))}
        </div>
      </section>

      <nav className="insights-categories" aria-label="Insight categories">
        <Link className={!category ? "active" : ""} href="/insights">All insights</Link>
        {categories.map(({ category: item }) => (
          <Link
            className={category === item ? "active" : ""}
            href={"/insights?category=" + encodeURIComponent(item)}
            key={item}
          >
            {item}
          </Link>
        ))}
      </nav>

      {featured && (
        <section className="insights-featured" aria-labelledby="featured-insight">
          <div className={"article-feature-visual " + visualClass(featured.category)}>
            <span>FEATURED</span>
            <b>{featured.category}</b>
            <div className="feature-bars" aria-hidden="true">
              {[34, 48, 41, 61, 56, 76, 69, 88].map((height, index) => (
                <i key={index} style={{ height: height + "%" }} />
              ))}
            </div>
            <small>BUSINESS DATA / PRACTICAL GUIDE</small>
          </div>
          <div className="article-feature-copy">
            <p className="eyebrow">START HERE</p>
            <h2 id="featured-insight">{featured.title}</h2>
            <p>{featured.excerpt || featured.metaDescription}</p>
            <div className="article-card-meta">
              <span>{readingTime(featured.content)} min read</span>
              {featured.publishedAt && (
                <time dateTime={featured.publishedAt.toISOString()}>
                  {featured.publishedAt.toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })}
                </time>
              )}
            </div>
            <Link className="button" href={"/insights/" + featured.slug}>
              Read the guide ↗
            </Link>
          </div>
        </section>
      )}

      <section className="insights-library" aria-labelledby="insights-library-title">
        <div className="directory-section-head">
          <div>
            <span className="directory-index">01</span>
            <p className="eyebrow">THE LIBRARY</p>
            <h2 id="insights-library-title">
              {category ? category : "Business data, explained clearly."}
            </h2>
          </div>
          <p>
            Each guide starts with a practical business question and connects
            the available data to an understandable next step.
          </p>
        </div>

        {gridArticles.length ? (
          <div className="article-grid">
            {gridArticles.map((article, index) => (
              <article className="article-card" key={article.id}>
                <Link href={"/insights/" + article.slug}>
                  {article.featuredImageUrl ? (
                    <Image
                      src={article.featuredImageUrl}
                      alt={article.featuredImageAlt || article.title + " preview"}
                      width={1200}
                      height={630}
                      sizes="(max-width: 650px) 100vw, (max-width: 900px) 50vw, 33vw"
                      style={{
                        display: "block",
                        width: "100%",
                        height: "185px",
                        objectFit: "cover",
                      }}
                    />
                  ) : (
                    <div
                      className={
                        "article-card-visual " + visualClass(article.category)
                      }
                      aria-hidden="true"
                    >
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <b>{article.category}</b>
                      <div className="article-visual-bars">
                        {[42, 63, 51, 74, 58].map((height, n) => (
                          <i key={n} style={{ height: height + "%" }} />
                        ))}
                      </div>
                      <div className="article-visual-line" />
                    </div>
                  )}
                  <div>
                    <span className="service-category">{article.category}</span>
                    <h2>{article.title}</h2>
                    <p>
                      {article.excerpt ||
                        article.metaDescription ||
                        "Practical guidance for small and mid-sized businesses."}
                    </p>
                    <div className="article-card-meta">
                      <span>{readingTime(article.content)} min read</span>
                      {article.publishedAt && (
                        <time dateTime={article.publishedAt.toISOString()}>
                          {article.publishedAt.toLocaleDateString("en-US", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </time>
                      )}
                    </div>
                    <span className="work-link">Read article ↗</span>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <div className="insights-empty">
            <p className="eyebrow">NO GUIDES YET</p>
            <h3>There are no published insights in this category.</h3>
            <Link className="text-link" href="/insights">View all insights ↗</Link>
          </div>
        )}

        {totalPages > 1 && (
          <nav className="insights-pagination" aria-label="Insight pages">
            {currentPage > 1 && (
              <Link
                href={"/insights?" + new URLSearchParams({
                  ...(category ? { category } : {}),
                  page: String(currentPage - 1),
                }).toString()}
              >
                ← Previous
              </Link>
            )}
            <span>Page {currentPage} of {totalPages}</span>
            {currentPage < totalPages && (
              <Link
                href={"/insights?" + new URLSearchParams({
                  ...(category ? { category } : {}),
                  page: String(currentPage + 1),
                }).toString()}
              >
                Next →
              </Link>
            )}
          </nav>
        )}
      </section>

      <section className="directory-cta">
        <div>
          <p className="eyebrow">FROM READING TO ACTION</p>
          <h2>Know the question but need help with the analysis?</h2>
          <p>
            Start with the business question. The services cover data
            preparation, analysis, reporting, dashboards and forecasting.
          </p>
        </div>
        <div className="cta-row">
          <Link className="button" href="/services">Explore services ↗</Link>
          <Link className="button secondary" href="/start">Find a starting service ↗</Link>
        </div>
      </section>
    </main>
  );
}
