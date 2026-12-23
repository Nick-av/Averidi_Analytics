import { normalizeInsightSeoTitle } from "@/lib/insight-seo-title";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { db } from "@/lib/db/prisma";
import type { Metadata } from "next";
import TrackEventLink from "@/components/analytics/TrackEventLink";
import ShareArticle from "@/components/analytics/ShareArticle";
import ArticleTableOfContents from "@/components/ArticleTableOfContents";
import ArticleContent from "@/components/insights/ArticleContent";
import { BRAND } from "@/lib/brand";
import { serializeJsonLd } from "@/lib/json-ld";
import { pillarForCategory } from "@/lib/insight-taxonomy";
import { insightSources } from "@/lib/editorial-evidence";
import { publishedPortfolioItem } from "@/lib/published-portfolio";

const serviceByCategory: Record<string, string> = {
  "Sales Analysis": "business-performance-analysis",
  Dashboards: "dashboards-reporting",
  KPIs: "business-performance-analysis",
  "Data Preparation": "data-cleaning-exploration",
  Reporting: "dashboards-reporting",
  Forecasting: "forecasting-planning",
  "Customer Analysis": "business-performance-analysis",
  "Reporting Automation": "reporting-automation",
  "Predictive Modeling": "predictive-modeling",
  "Monthly Analytics": "monthly-analytics",
};


async function publishedArticleOrRedirect(slug: string) {
  const article = await db.article.findFirst({ where: { slug, published: true } });
  if (article) return article;
  const redirect = await db.articleRedirect.findUnique({ where: { fromSlug: slug } });
  if (redirect) permanentRedirect("/insights/" + redirect.toSlug);
  return null;
}

function articleSources(article: { sources: string | null }, slug: string) {
  if (article.sources !== null) {
    try {
      const parsed = JSON.parse(article.sources);
      if (Array.isArray(parsed)) return parsed.filter((source) => source && typeof source.title === "string" && typeof source.publisher === "string" && typeof source.url === "string" && typeof source.note === "string");
    } catch {}
    return [];
  }
  return insightSources[slug] ?? [];
}

function plainHeading(value: string) {
  return value
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

function extractHeadings(content: string) {
  const headings: Array<{ id: string; label: string; level: 2 | 3 }> = [];
  let h2Count = 0;
  let h3Count = 0;
  let inCodeBlock = false;
  for (const rawLine of content.replace(/\r\n?/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (line.startsWith("```")) { inCodeBlock = !inCodeBlock; continue; }
    if (inCodeBlock) continue;
    if (line.startsWith("### ")) { h3Count++; headings.push({ id: "subsection-" + h3Count, label: plainHeading(line.slice(4)), level: 3 }); }
    else if (line.startsWith("## ")) { h2Count++; headings.push({ id: "section-" + h2Count, label: plainHeading(line.slice(3)), level: 2 }); }
  }
  return headings;
}

function readingTime(content: string) {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await publishedArticleOrRedirect(slug);

  if (!article) return {};

  const base = BRAND.siteUrl;
  const description = article.metaDescription || article.excerpt || article.title;
  const seoTitle = normalizeInsightSeoTitle(article.seoTitle || article.title);
  const socialTitle = `${seoTitle} | Averidi`;
  const imageUrl = new URL(article.featuredImageUrl || BRAND.socialImagePath, base).toString();

  return {
    title: seoTitle,
    description,
    alternates: { canonical: base + "/insights/" + article.slug },
    openGraph: {
      type: "article",
      title: socialTitle,
      description,
      url: base + "/insights/" + article.slug,
      publishedTime: (article.publishedAt ?? article.createdAt).toISOString(),
      modifiedTime: article.updatedAt.toISOString(),
      section: article.category,
      images: [{ url: imageUrl, alt: article.featuredImageAlt || article.title }],
    },
    robots: article.noIndex ? { index: false, follow: true } : { index: true, follow: true },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [{ url: imageUrl, alt: article.featuredImageAlt || article.title }],
    },
  };
}

export default async function Article({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await publishedArticleOrRedirect(slug);

  if (!article) notFound();

  const relatedSlugs = (() => {
    try {
      const parsed = JSON.parse(article.relatedSlugs);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  })();

  const related = relatedSlugs.length
    ? await db.article.findMany({
        where: { slug: { in: relatedSlugs }, published: true },
      })
    : [];
  const relatedOrder = new Map(relatedSlugs.map((item, index) => [item, index]));
  related.sort((a, b) => (relatedOrder.get(a.slug) ?? 99) - (relatedOrder.get(b.slug) ?? 99));

  const base = BRAND.siteUrl;
  const pillar = pillarForCategory(article.category);
  const serviceSlug = serviceByCategory[article.category] || pillar?.serviceSlug;
  const examples = pillar
    ? (await Promise.all(pillar.exampleWorkSlugs.map(publishedPortfolioItem))).filter(
        (example): example is NonNullable<typeof example> => example !== null,
      )
    : [];
  const headings = extractHeadings(article.content);

  const articleUrl = base + "/insights/" + article.slug;
  const sources = articleSources(article, article.slug);
  const publishedAt = article.publishedAt ?? article.createdAt;
  const imageUrl = article.featuredImageUrl ? new URL(article.featuredImageUrl, base).toString() : undefined;
  const schema = {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": articleUrl + "#article",
    url: articleUrl,
    headline: article.title,
    description: article.metaDescription || article.excerpt || article.title,
    datePublished: publishedAt.toISOString(),
    dateModified: article.updatedAt.toISOString(),
    mainEntityOfPage: { "@id": articleUrl },
    articleSection: article.category,
    inLanguage: "en-US",
    isPartOf: { "@id": base + "/#website" },
    about: pillar ? { "@type": "Thing", name: pillar.name } : { "@type": "Thing", name: article.category },
    ...(imageUrl ? { image: { "@type": "ImageObject", url: imageUrl, caption: article.featuredImageAlt || article.title } } : {}),
    isAccessibleForFree: true,
    author: {
      "@type": "Organization",
      name: BRAND.name,
      "@id": base + "/#organization",
    },
    publisher: {
      "@type": "Organization",
      name: BRAND.name,
      "@id": base + "/#organization",
    },
    ...(sources.length ? { citation: sources.map((source) => source.url) } : {}),
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: base },
      { "@type": "ListItem", position: 2, name: "Insights", item: base + "/insights" },
      ...(pillar ? [{ "@type": "ListItem", position: 3, name: pillar.name, item: base + "/insights/topic/" + pillar.slug }] : []),
      { "@type": "ListItem", position: pillar ? 4 : 3, name: article.title, item: articleUrl },
    ],
  };

  return (
    <main className="page-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbSchema) }}
      />

      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <Link href="/insights">Insights</Link>
        <span>/</span>
        {pillar ? <><Link href={"/insights/topic/" + pillar.slug}>{pillar.shortName}</Link><span>/</span></> : <><span>{article.category}</span><span>/</span></>}
        <span>{article.title}</span>
      </nav>

      <header className="article-header">
        <p className="eyebrow">{article.category}</p>
        <h1>{article.title}</h1>
        <p>{article.excerpt || article.metaDescription}</p>
        <div className="article-meta">
          <span>{BRAND.name}</span>
          <span>{readingTime(article.content)} min read</span>
          {publishedAt && (
            <time dateTime={publishedAt.toISOString()}>
              Published {publishedAt.toLocaleDateString("en-US", {
                year: "numeric",
                month: "short",
                day: "numeric",
              })}
            </time>
          )}
          <time dateTime={article.updatedAt.toISOString()}>
            Updated {article.updatedAt.toLocaleDateString("en-US", {
              year: "numeric",
              month: "short",
              day: "numeric",
            })}
          </time>
          <ShareArticle title={article.title} />
        </div>
        {article.featuredImageUrl && (
          <Image
            src={article.featuredImageUrl}
            alt={article.featuredImageAlt || article.title + " featured image"}
            width={1200}
            height={630}
            sizes="(max-width: 900px) 100vw, 850px"
            style={{
              display: "block",
              width: "100%",
              height: "auto",
              aspectRatio: "1200 / 630",
              objectFit: "cover",
              marginTop: "28px",
              borderRadius: "14px",
            }}
          />
        )}
      </header>

      <div className="article-layout">
        <div>
          <div className="article-trust-note">
            <span>EDITORIAL STANDARD</span>
            <p>Practical guidance separates measured evidence, assumptions and interpretation. Each guide focuses on the business metrics, data analysis methods and decisions relevant to its topic. <Link href="/editorial-standards">Read our editorial &amp; evidence standards ↗</Link></p>
          </div>

          <ArticleContent content={article.content} />

          {sources.length > 0 && (
            <section className="article-sources" aria-labelledby="article-sources-heading">
              <div className="section-heading"><p className="eyebrow">SOURCES &amp; FURTHER READING</p><h2 id="article-sources-heading">Primary references used for this guide</h2><p>These references support external technical concepts in this article. Averidi&apos;s examples and business interpretation remain our own.</p></div>
              <ol>{sources.map((source)=><li key={source.url}><div><strong>{source.title}</strong><span>{source.publisher}</span><p>{source.note}</p></div><a href={source.url} target="_blank" rel="noopener noreferrer">View primary source ↗</a></li>)}</ol>
            </section>
          )}

          {serviceSlug && (
            <section className="article-next-step">
              <p className="eyebrow">APPLY THIS TO YOUR BUSINESS</p>
              <h2>Need help with {article.category === "KPIs" ? "KPIs" : article.category.toLowerCase()}?</h2>
              <p>
                Move from the concepts in this guide to a defined business-data
                project with a service built around the question you need to answer.
              </p>
              <TrackEventLink
                href={"/services/" + serviceSlug}
                event="INSIGHT_SERVICE_CTA_CLICK"
                metadata={{ slug: article.slug, category: article.category }}
                className="button"
              >
                Explore the relevant service ↗
              </TrackEventLink>
            </section>
          )}

          {pillar && (
            <section className="article-related">
              <div className="section-heading">
                <p className="eyebrow">VERIFY THE APPROACH</p>
                <h2>Connect this guide to method and evidence</h2>
              </div>
              <div className="related-grid">
                <Link className="related-card" href={"/insights/topic/" + pillar.slug}><span>TOPIC</span><strong>{pillar.name}</strong><small>Explore the full topic ↗</small></Link>
                <Link className="related-card" href="/methodology"><span>METHOD</span><strong>Analytics Methodology</strong><small>See how analytical work is checked ↗</small></Link>
                {examples.slice(0, 2).map((example) => <Link className="related-card" href={"/portfolio/" + example.slug} key={example.slug}><span>RELATED ANALYSIS</span><strong>{example.title}</strong><small>{example.description}</small></Link>)}
              </div>
            </section>
          )}

          {related.length > 0 && (
            <section className="article-related">
              <div className="section-heading">
                <p className="eyebrow">KEEP READING</p>
                <h2>Related insights</h2>
              </div>
              <div className="related-grid">
                {related.map((item) => (
                  <TrackEventLink
                    href={"/insights/" + item.slug}
                    event="INSIGHT_RELATED_CLICK"
                    metadata={{ from: article.slug, to: item.slug }}
                    className="related-card"
                    key={item.id}
                  >
                    <span>{item.category}</span>
                    <strong>{item.title}</strong>
                    <small>{readingTime(item.content)} min read</small>
                  </TrackEventLink>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="article-aside">
          <ArticleTableOfContents headings={headings} />

          <div className="article-aside-note">
            <span>THE NEXT QUESTION</span>
            <p>What should the available data help you understand?</p>
          </div>

          {serviceSlug && (
            <TrackEventLink
              href={"/services/" + serviceSlug}
              event="INSIGHT_ASIDE_CTA_CLICK"
              metadata={{ slug: article.slug, category: article.category }}
              className="button"
            >
              View related service ↗
            </TrackEventLink>
          )}
          <TrackEventLink
            href="/start"
            event="INSIGHT_START_CTA_CLICK"
            metadata={{ slug: article.slug }}
            className="service-buy-link"
          >
            Not sure where to start? →
          </TrackEventLink>
        </aside>
      </div>
    </main>
  );
}
