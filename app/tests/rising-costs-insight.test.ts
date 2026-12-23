import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const articlePath = "app/insights/[slug]/page.tsx";
const insightsIndexPath = "app/insights/page.tsx";
const topicPath = "app/insights/topic/[slug]/page.tsx";
const articleMigrationPath = "prisma/migrations/20261015063000_add_rising_costs_insight/migration.sql";
const adminConversionMigrationPath = "prisma/migrations/20261125020000_make_rising_costs_insight_admin_managed/migration.sql";
const evidencePath = "lib/editorial-evidence.ts";
const imageDir = "public/insights/rising-costs-selective-customers";

test("Rising Costs insight is served through the shared admin-managed article system", () => {
  const article = readFileSync(articlePath, "utf8");
  const insightsIndex = readFileSync(insightsIndexPath, "utf8");
  const topic = readFileSync(topicPath, "utf8");
  const evidence = readFileSync(evidencePath, "utf8");
  const initialMigration = readFileSync(articleMigrationPath, "utf8");
  const conversionMigration = readFileSync(adminConversionMigrationPath, "utf8");

  assert.match(article, /publishedArticleOrRedirect/);
  assert.match(article, /ArticleContent content=\{article\.content\}/);
  assert.match(article, /articleSources\(article, article\.slug\)/);
  assert.match(article, /citation: sources\.map\(\(source\) => source\.url\)/);
  assert.match(article, /openGraph/);
  assert.match(article, /twitter/);
  assert.match(article, /article\.featuredImageUrl/);

  assert.match(insightsIndex, /article\.featuredImageUrl \? \(/);
  assert.match(insightsIndex, /src=\{article\.featuredImageUrl\}/);
  assert.match(insightsIndex, /objectFit: "cover"/);
  assert.match(topic, /article\.featuredImageUrl \? \(/);
  assert.match(topic, /src=\{article\.featuredImageUrl\}/);

  assert.match(evidence, /uschamber\.com/);
  assert.match(evidence, /bls\.gov/);
  assert.match(evidence, /census\.gov/);
  assert.match(evidence, /pwc\.com/);
  assert.match(evidence, /nrf\.com/);

  assert.match(initialMigration, /Rising Costs and More Selective Customers/);
  assert.match(initialMigration, /figures are illustrative/i);
  assert.match(initialMigration, /using illustrative figures/i);
  assert.match(initialMigration, /social-preview\.png/);
  assert.match(initialMigration, /"published"/);
  assert.match(initialMigration, /true,/);

  assert.match(conversionMigration, /rising-costs-customer-spending-small-business/);
  assert.match(conversionMigration, /small-business-challenges-q3-2026\.svg/);
  assert.match(conversionMigration, /revenue-growth-diagnostic\.svg/);
  assert.match(conversionMigration, /product-contribution-revenue-change\.svg/);
  assert.match(conversionMigration, /higher-revenue-weaker-signals\.svg/);
  assert.match(conversionMigration, /five-step-performance-investigation\.svg/);
  assert.match(conversionMigration, /For a deeper introduction to this breakdown, see \[How Small Businesses Can Use Sales Analysis\]/);

  assert.equal(existsSync("app/insights/rising-costs-customer-spending-small-business/page.tsx"), false);
  assert.doesNotMatch(article, /Averidi Revenue Growth Diagnostic/);
  assert.doesNotMatch(article, /AVERIDI ORIGINAL FRAMEWORK/);

  for (const file of [
    "small-business-challenges-q3-2026.svg",
    "revenue-growth-diagnostic.svg",
    "higher-revenue-weaker-signals.svg",
    "product-contribution-revenue-change.svg",
    "five-step-performance-investigation.svg",
    "social-preview.png",
  ]) {
    assert.equal(existsSync(`${imageDir}/${file}`), true, `${file} should exist`);
  }
});
