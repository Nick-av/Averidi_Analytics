import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presentedServices } from "../lib/service-presentation";
import { serviceDepthContent } from "../lib/service-depth-content";
import { portfolioContent } from "../lib/portfolio-content";

const articleSeed=readFileSync("prisma/seed.ts","utf8");
const servicePage=readFileSync("app/services/[slug]/page.tsx","utf8");

test("every canonical service has distinct problem-intent content",()=>{
  assert.equal(presentedServices.length,8);
  assert.deepEqual(Object.keys(serviceDepthContent),presentedServices.map(x=>x.slug));
  const titles=new Set<string>();
  const headings=new Set<string>();
  for(const service of presentedServices){
    const depth=serviceDepthContent[service.slug];
    assert.ok(depth,service.slug);
    assert.ok(depth.seoTitle.length>=25,service.slug+" seo title");
    assert.ok(depth.metaDescription.length>=100,service.slug+" meta description");
    assert.ok(depth.intentBody.length>=100,service.slug+" intent body");
    assert.ok(depth.usefulWhen.length>=3,service.slug+" use cases");
    assert.ok(depth.questions.length>=4,service.slug+" questions");
    assert.ok(depth.approach.length>=3,service.slug+" approach");
    assert.ok(depth.faqs.length>=3,service.slug+" faqs");
    titles.add(depth.seoTitle);
    headings.add(depth.intentHeading);
  }
  assert.equal(titles.size,8);
  assert.equal(headings.size,8);
});

test("service depth content preserves fixed-scope pricing language",()=>{
  const text=Object.values(serviceDepthContent).map(x=>JSON.stringify(x)).join(" ").toLowerCase();
  for(const banned of ["starting price","starting at","from $","unlimited revisions","guaranteed accuracy","guaranteed future"]){
    assert.equal(text.includes(banned),false,banned);
  }
  assert.match(serviceDepthContent["data-business-check"].faqs.map(x=>x.answer).join(" "),/diagnostic|separate services/i);
  assert.match(serviceDepthContent["monthly-analytics"].faqs.map(x=>x.answer).join(" "),/not unlimited/i);
  assert.match(serviceDepthContent["predictive-modeling"].faqs.map(x=>x.answer).join(" "),/production APIs/i);
});

test("service insight links point to seeded editorial content",()=>{
  for(const [serviceSlug,depth] of Object.entries(serviceDepthContent)){
    for(const slug of depth.relatedInsightSlugs){
      assert.ok(articleSeed.includes('slug:"'+slug+'"'),serviceSlug+" -> "+slug);
    }
  }
});

test("service example-work links point to real synthetic examples",()=>{
  const portfolioSlugs=new Set<string>(portfolioContent.map(x=>x.slug));
  for(const [serviceSlug,depth] of Object.entries(serviceDepthContent)){
    for(const slug of depth.exampleWorkSlugs){
      assert.ok(portfolioSlugs.has(slug),serviceSlug+" -> "+slug);
    }
  }
});

test("every service has deliberate valid related-service paths",()=>{
  const canonical=new Set(presentedServices.map(x=>x.slug));
  for(const [serviceSlug,depth] of Object.entries(serviceDepthContent)){
    assert.equal(depth.relatedServiceSlugs.length,2,serviceSlug);
    assert.equal(new Set(depth.relatedServiceSlugs).size,2,serviceSlug);
    for(const slug of depth.relatedServiceSlugs){
      assert.ok(canonical.has(slug),serviceSlug+" -> "+slug);
      assert.notEqual(slug,serviceSlug);
    }
  }
  assert.deepEqual(serviceDepthContent["monthly-analytics"].relatedServiceSlugs,["business-performance-analysis","dashboards-reporting"]);
});

test("canonical service template renders intent methodology evidence and visible FAQs",()=>{
  assert.match(servicePage,/serviceDepthBySlug/);
  assert.match(servicePage,/WHEN THIS SERVICE IS USEFUL/);
  assert.match(servicePage,/QUESTIONS IT CAN HELP ANSWER/);
  assert.match(servicePage,/HOW THE ANALYTICAL WORK IS APPROACHED/);
  assert.match(servicePage,/See Averidi analytical standards/);
  assert.match(servicePage,/LEARN &amp; VERIFY/);
  assert.match(servicePage,/RELATED ANALYSIS/);
  assert.match(servicePage,/SERVICE FAQ/);
  assert.match(servicePage,/"@type":"FAQPage"/);
  assert.match(servicePage,/published:true/);
  assert.match(servicePage,/depth\.relatedServiceSlugs\.map/);
  assert.match(servicePage,/examples\.length>0\|\|insights\.length>0/);
});

test("canonical metadata uses service-specific search intent",()=>{
  assert.match(servicePage,/const depth=serviceDepthBySlug\.get\(p\.slug\)/);
  assert.match(servicePage,/const title=depth\?\.seoTitle\|\|p\.name/);
  assert.match(servicePage,/const description=depth\?\.metaDescription\|\|p\.description/);
});

test("non-link capability tiles do not use an outbound-arrow affordance",()=>{
  const canonical=servicePage.slice(servicePage.indexOf("async function PresentedServicePage"),servicePage.indexOf("export default async function ServicePage"));
  assert.doesNotMatch(canonical,/data-source-grid[\s\S]{0,500}<i>↗<\/i>/);
  assert.match(canonical,/aria-hidden="true">✓<\/i>/);
});
