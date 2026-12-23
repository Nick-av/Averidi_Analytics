import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { insightPillars, pillarForCategory } from "../lib/insight-taxonomy";
import { presentedServices } from "../lib/service-presentation";
import { portfolioContent } from "../lib/portfolio-content";

const seed = readFileSync("prisma/seed.ts", "utf8");
const articleSection = seed.split("const articles=[")[1]?.split("\n];\n\nasync function main(){")[0] ?? "";
const articleSlugs = [...articleSection.matchAll(/\bslug:"([^"]+)"/g)].map((match) => match[1]);
const articleCategories = [...articleSection.matchAll(/\bcategory:"([^"]+)"/g)].map((match) => match[1]);
const relatedTargets = [...articleSection.matchAll(/relatedSlugs:\[([^\]]*)\]/g)]
  .flatMap((match) => [...match[1].matchAll(/"([^"]+)"/g)].map((item) => item[1]));

test("Insights have a complete editorial pillar architecture",()=>{
  assert.equal(insightPillars.length,4);
  assert.equal(new Set(insightPillars.map((pillar)=>pillar.slug)).size,insightPillars.length);
  for(const category of new Set(articleCategories)){
    assert.ok(pillarForCategory(category), "missing pillar for "+category);
  }
  const serviceSlugs=new Set(presentedServices.map((service)=>service.slug));
  const exampleSlugs=new Set<string>(portfolioContent.map((example)=>example.slug));
  for(const pillar of insightPillars){
    assert.ok(serviceSlugs.has(pillar.serviceSlug), pillar.slug+" primary service");
    for(const service of pillar.additionalServices||[]) assert.ok(serviceSlugs.has(service.slug), pillar.slug+" -> "+service.slug);
    for(const example of pillar.exampleWorkSlugs) assert.ok(exampleSlugs.has(example), pillar.slug+" -> "+example);
  }
});

test("all seeded related Insight links resolve to seeded articles",()=>{
  const slugs=new Set(articleSlugs);
  assert.equal(slugs.size,articleSlugs.length,"article slugs must be unique");
  for(const target of relatedTargets) assert.ok(slugs.has(target),"missing related Insight: "+target);
});

test("Phase 13 closes real problem-intent and service authority gaps",()=>{
  for(const slug of [
    "why-business-data-does-not-match",
    "business-dashboard-vs-report",
    "predictive-modeling-for-small-business",
    "monthly-business-analytics-guide",
  ]) assert.ok(articleSlugs.includes(slug),slug);
  assert.match(articleSection,/reconciliation ladder/i);
  assert.match(articleSection,/Pass four gates before modeling/);
  assert.match(articleSection,/stable monthly spine/);
  assert.match(articleSection,/Compare the decision pattern/);

  const depth=readFileSync("lib/service-depth-content.ts","utf8");
  assert.match(depth,/relatedInsightSlugs: \["predictive-modeling-for-small-business","how-to-use-sales-forecasting"\]/);
  assert.match(depth,/relatedInsightSlugs: \["monthly-business-analytics-guide","small-business-kpis","how-to-build-a-business-report","business-dashboard-vs-report"\]/);
});

test("Insights filters are noindex while true pagination is self-canonical",()=>{
  const page=readFileSync("app/insights/page.tsx","utf8");
  assert.match(page,/generateMetadata/);
  assert.match(page,/const filtered = Boolean\(params\.category\)/);
  assert.match(page,/page > 1 \? "\?page=" \+ page : ""/);
  assert.match(page,/alternates: \{ canonical \}/);
  assert.match(page,/robots: filtered \? \{ index: false, follow: true \} : undefined/);
  assert.match(page,/CollectionPage/);
  assert.match(page,/insights\/topic/);
});

test("topic hubs have clean canonicals, structured data and authority paths",()=>{
  const page=readFileSync("app/insights/topic/[slug]/page.tsx","utf8");
  assert.match(page,/generateStaticParams/);
  assert.match(page,/canonical: url/);
  assert.match(page,/CollectionPage/);
  assert.match(page,/BreadcrumbList/);
  assert.match(page,/href="\/methodology"/);
  assert.match(page,/pillar\.additionalServices/);
  assert.match(page,/publishedPortfolioItem/);
});

test("Insight articles expose entity-consistent Article metadata and evidence links",()=>{
  const page=readFileSync("app/insights/[slug]/page.tsx","utf8");
  assert.match(page,/"@id": articleUrl \+ "#article"/);
  assert.match(page,/isPartOf: \{ "@id": base \+ "\/#website" \}/);
  assert.match(page,/inLanguage: "en-US"/);
  assert.match(page,/name: "Home", item: base/);
  assert.match(page,/href="\/methodology"/);
  assert.match(page,/publishedPortfolioItem/);
  assert.match(page,/imageUrl \? \{ image: \{ "@type": "ImageObject", url: imageUrl/);
  assert.match(page,/card: "summary_large_image"/);
  assert.match(page,/BRAND\.socialImagePath/);
});

test("brand entities and social previews use verified purpose-built assets",()=>{
  const brand=readFileSync("lib/brand.ts","utf8");
  const layout=readFileSync("app/layout.tsx","utf8");
  const image=readFileSync("app/opengraph-image.tsx","utf8");
  assert.match(brand,/socialImagePath: "\/opengraph-image"/);
  assert.match(layout,/"@type": "WebSite"/);
  assert.match(layout,/"@id": BRAND\.siteUrl \+ "\/#website"/);
  assert.match(layout,/url: BRAND\.siteUrl \+ BRAND\.logoPath/);
  assert.doesNotMatch(layout,/url: BRAND\.siteUrl \+ BRAND\.faviconPath,\n\s+contentUrl/);
  assert.match(image,/width: 1200/);
  assert.match(image,/height: 630/);
});

test("sitemap and robots expose public authority pages without indexing order forms",()=>{
  const sitemap=readFileSync("app/sitemap.ts","utf8");
  const robots=readFileSync("app/robots.ts","utf8");
  const orderLayout=readFileSync("app/order/layout.tsx","utf8");
  assert.match(sitemap,/insightPillars\.map/);
  assert.match(sitemap,/"\/privacy"/);
  assert.match(sitemap,/"\/terms"/);
  assert.match(robots,/OAI-SearchBot/);
  assert.match(robots,/PerplexityBot/);
  assert.doesNotMatch(robots,/"\/order"/);
  assert.match(orderLayout,/index: false, follow: false/);
});

test("public client routes have page-specific canonical metadata",()=>{
  const start=readFileSync("app/start/layout.tsx","utf8");
  const contact=readFileSync("app/contact/layout.tsx","utf8");
  assert.match(start,/canonical: BRAND\.siteUrl \+ "\/start"/);
  assert.match(start,/Find the Right Analytics Service/);
  assert.match(contact,/canonical: BRAND\.siteUrl \+ "\/contact"/);
  assert.match(contact,/Contact Averidi/);
});

test("core public discovery pages keep the canonical social preview",()=>{
  for(const path of [
    "app/services/page.tsx",
    "app/services/[slug]/page.tsx",
    "app/about/page.tsx",
    "app/methodology/page.tsx",
    "app/portfolio/page.tsx",
    "app/portfolio/[slug]/page.tsx",
    "app/insights/page.tsx",
    "app/insights/topic/[slug]/page.tsx",
  ]){
    const source=readFileSync(path,"utf8");
    assert.match(source,/BRAND\.socialImagePath/,path);
  }
});

