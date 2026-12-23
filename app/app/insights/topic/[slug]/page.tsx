import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db/prisma";
import { BRAND } from "@/lib/brand";
import { serializeJsonLd } from "@/lib/json-ld";
import { insightPillars, insightPillarBySlug } from "@/lib/insight-taxonomy";
import { publishedPortfolioItem } from "@/lib/published-portfolio";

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

export function generateStaticParams() {
  return insightPillars.map((pillar) => ({ slug: pillar.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const pillar = insightPillarBySlug.get(slug);
  if (!pillar) return {};
  const url = BRAND.siteUrl + "/insights/topic/" + pillar.slug;
  return {
    title: pillar.name + " Insights",
    description: pillar.description,
    alternates: { canonical: url },
    openGraph: {
      title: pillar.name + " Insights",
      description: pillar.description,
      url,
      type: "website",
      siteName: BRAND.name,
      images: [{ url: BRAND.socialImagePath }],
    },
    twitter: { card: "summary_large_image", title: pillar.name + " Insights", description: pillar.description, images: [BRAND.socialImagePath] },
  };
}

export default async function InsightTopic({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const pillar = insightPillarBySlug.get(slug);
  if (!pillar) notFound();

  const [articles, exampleRecords] = await Promise.all([
    db.article.findMany({
      where: { published: true, category: { in: [...pillar.categories] } },
      orderBy: [{ featured: "desc" }, { publishedAt: "desc" }],
    }),
    Promise.all(pillar.exampleWorkSlugs.map(publishedPortfolioItem)),
  ]);
  const examples = exampleRecords.filter(
    (example): example is NonNullable<typeof example> => example !== null,
  );

  const url = BRAND.siteUrl + "/insights/topic/" + pillar.slug;
  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": url + "#page",
    url,
    name: pillar.name + " Insights",
    description: pillar.description,
    inLanguage: "en-US",
    isPartOf: { "@id": BRAND.siteUrl + "/#website" },
    about: { "@type": "Thing", name: pillar.name },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: articles.map((article, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: BRAND.siteUrl + "/insights/" + article.slug,
        name: article.title,
      })),
    },
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: BRAND.siteUrl },
      { "@type": "ListItem", position: 2, name: "Insights", item: BRAND.siteUrl + "/insights" },
      { "@type": "ListItem", position: 3, name: pillar.name, item: url },
    ],
  };

  return <main className="page-shell insights-directory">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionSchema) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbSchema) }} />

    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <Link href="/">Home</Link><span>/</span><Link href="/insights">Insights</Link><span>/</span><span>{pillar.name}</span>
    </nav>

    <section className="directory-hero">
      <div>
        <p className="eyebrow">INSIGHT TOPIC · {pillar.shortName.toUpperCase()}</p>
        <h1>{pillar.name} Insights</h1>
        <p className="directory-lead">{pillar.description}</p>
      </div>
      <div className="directory-facts">
        <span><b>Business question</b> first</span>
        <span><b>Method</b> matched to the data</span>
        <span><b>Limits</b> kept visible</span>
      </div>
    </section>

    <section className="case-question-panel">
      <span>THE QUESTION BEHIND THIS TOPIC</span>
      <h2>{pillar.question}</h2>
    </section>

    <section className="section" aria-labelledby="topic-guides-title">
      <div className="section-heading split-heading">
        <div><p className="eyebrow">PRACTICAL GUIDES</p><h2 id="topic-guides-title">Understand the problem before choosing the output.</h2></div>
        <p>These guides explain the definitions, checks, analytical choices and interpretation boundaries that matter for this topic.</p>
      </div>
      {articles.length > 0 ? <div className="article-grid">
        {articles.map((article, index) => <article className="article-card" key={article.id}>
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
                className={"article-card-visual " + visualClass(article.category)}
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
        </article>)}
      </div> : <p>No published guides are available for this topic yet.</p>}
    </section>

    <section className="section tinted">
      <div className="section-heading split-heading">
        <div><p className="eyebrow">FROM GUIDANCE TO EVIDENCE</p><h2>Connect the topic to method, examples and a defined service.</h2></div>
        <p>The guide explains the analytical problem. Methodology explains how work is checked. Example Work shows analytical outputs. The service page defines the commercial scope.</p>
      </div>
      <div className="related-grid">
        <Link className="related-card" href="/methodology"><span>METHOD</span><strong>Averidi Analytics Methodology</strong><small>Review analytical checks and interpretation boundaries ↗</small></Link>
        <Link className="related-card" href={"/services/" + pillar.serviceSlug}><span>RELATED SERVICE</span><strong>{pillar.serviceName}</strong><small>Review scope, price and deliverables ↗</small></Link>
        {(pillar.additionalServices || []).map((service) => <Link className="related-card" href={"/services/" + service.slug} key={service.slug}><span>RELATED SERVICE</span><strong>{service.name}</strong><small>Review scope, price and deliverables ↗</small></Link>)}
        {examples.map((example) => <Link className="related-card" href={"/portfolio/" + example.slug} key={example.slug}><span>RELATED ANALYSIS</span><strong>{example.title}</strong><small>{example.description}</small></Link>)}
      </div>
    </section>

    <section className="directory-cta">
      <div><p className="eyebrow">EXPLORE MORE</p><h2>Move across the full analytics library.</h2></div>
      <div className="cta-row"><Link className="button" href="/insights">All Insights ↗</Link><Link className="button secondary" href="/services">Explore services</Link></div>
    </section>
  </main>;
}
