import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("sitemap uses the same published portfolio source as the public portfolio directory",()=>{
  const sitemap=readFileSync("app/sitemap.ts","utf8");
  assert.match(sitemap,/import \{ publishedPortfolioItems \} from "@\/lib\/published-portfolio"/);
  assert.match(sitemap,/const portfolios = await publishedPortfolioItems\(\)/);
  assert.doesNotMatch(sitemap,/db\.portfolioItem\.findMany/);
});

test("bundled portfolio examples do not emit the synthetic epoch as lastModified",()=>{
  const sitemap=readFileSync("app/sitemap.ts","utf8");
  assert.match(sitemap,/item\.id\.startsWith\("bundled:"\)/);
  assert.match(sitemap,/\{ lastModified: item\.updatedAt \}/);
});

test("separate customer-retention presentation remains explicitly included",()=>{
  const sitemap=readFileSync("app/sitemap.ts","utf8");
  assert.match(sitemap,/\/portfolio\/customer-churn-prediction/);
});
