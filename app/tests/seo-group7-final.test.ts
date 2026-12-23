import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Group 7 keeps the agreed metadata replacements exact",()=>{
  const depth=readFileSync("lib/service-depth-content.ts","utf8");
  const about=readFileSync("app/about/page.tsx","utf8");
  const editorial=readFileSync("app/editorial-standards/page.tsx","utf8");

  assert.match(depth,/seoTitle: "Business Data Cleaning & Preparation"/);
  assert.match(depth,/metaDescription: "Data cleaning, preparation, consolidation and exploration for small and mid-sized businesses that need reliable, analysis-ready data\."/);
  assert.match(about,/description: "Learn how Averidi helps small and mid-sized businesses turn existing data into decisions through question-first analytics\."/);
  assert.match(editorial,/description:"How Averidi creates, reviews, sources and updates analytics guidance using evidence\."/);
});

test("services directory schema is generated from the existing service catalogue",()=>{
  const services=readFileSync("app/services/page.tsx","utf8");

  assert.match(services,/"@type":"CollectionPage"/);
  assert.match(services,/"@type":"ItemList"/);
  assert.match(services,/itemListElement:presentedServices\.map/);
  assert.match(services,/BRAND\.siteUrl\+"\/services\/"\+service\.slug/);
});

test("portfolio directory schema includes published examples and the supplied presentation",()=>{
  const portfolio=readFileSync("app/portfolio/page.tsx","utf8");

  assert.match(portfolio,/"@type":"CollectionPage"/);
  assert.match(portfolio,/"@type":"ItemList"/);
  assert.match(portfolio,/\.\.\.items\.map/);
  assert.match(portfolio,/customer-churn-prediction/);
  assert.match(portfolio,/AI-Powered Customer Retention System for Company A/);
});

test("the existing global Organization schema remains the single organization source",()=>{
  const layout=readFileSync("app/layout.tsx","utf8");

  assert.match(layout,/id="organization-schema"/);
  assert.match(layout,/"@type": "Organization"/);
  assert.match(layout,/BRAND\.siteUrl \+ "\/#organization"/);
  assert.match(layout,/email: BRAND\.contact\.email/);
  assert.match(layout,/telephone: BRAND\.contact\.phone/);
});
