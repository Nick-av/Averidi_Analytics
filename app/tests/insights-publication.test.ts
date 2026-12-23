import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(path, "utf8");

test("article administration supports draft, publication, scheduling and slug redirects", () => {
  const admin = read("app/admin/content/page.tsx");
  const api = read("app/api/admin/content/route.ts");
  const legacyPatch = read("app/api/admin/content/[articleId]/route.ts");
  const cron = read("app/api/cron/insights/route.ts");
  const publicArticle = read("app/insights/[slug]/page.tsx");
  const operations = read("docs/production-operations.md");
  const schema = read("prisma/schema.prisma");
  const migration = read("prisma/migrations/20261125010000_expand_insights_editorial_controls/migration.sql");

  assert.match(admin, /publicationStatus/);
  assert.match(admin, /Preview article/);
  assert.match(admin, /Save and publish/);
  assert.match(admin, /Unpublish article/);
  assert.match(admin, /currently public/);
  assert.match(admin, /Save publication schedule/);
  assert.match(admin, /datetime-local/);
  assert.match(api, /function readScheduledAt/);
  assert.match(api, /scheduledAt/);
  assert.match(api, /sameOrigin\(req\)/);
  assert.match(api, /body\.sources === undefined/);
  assert.match(api, /insightSources\[existing\.slug\]/);
  assert.match(legacyPatch, /Object\.prototype\.hasOwnProperty\.call/);
  assert.match(legacyPatch, /return updateArticle\(updateRequest\)/);
  assert.match(api, /tx\.articleRedirect\.upsert/);
  assert.match(api, /linkedSlugs\.map/);
  assert.match(cron, /cronSecretReady\(\)/);
  assert.match(cron, /published: false, scheduledAt: \{ lte: now \}/);
  assert.match(cron, /updateMany/);
  assert.match(cron, /scheduledAt: null/);
  assert.match(publicArticle, /permanentRedirect\("\/insights\/" \+ redirect\.toSlug\)/);
  assert.match(operations, /Run the Insights scheduler at least every minute/);
  assert.ok(schema.includes("featuredImageAlt  String?"));
  assert.ok(schema.includes("sources           String?"));
  assert.ok(schema.includes("noIndex           Boolean  @default(false)"));
  assert.ok(schema.includes("scheduledAt       DateTime?"));
  assert.match(schema, /model ArticleRedirect/);
  assert.match(migration, /ADD COLUMN "sources" TEXT/);
  assert.match(migration, /CREATE TABLE "ArticleRedirect"/);
});

test("noindex articles stay out of search discovery feeds while public image assets remain crawlable", () => {
  const sitemap = read("app/sitemap.ts");
  const llms = read("app/llms.txt/route.ts");
  const robots = read("app/robots.ts");
  const article = read("app/insights/[slug]/page.tsx");

  assert.match(sitemap, /published: true, noIndex: false/);
  assert.match(llms, /published: true, noIndex: false/);
  assert.match(article, /robots: article\.noIndex \?/);
  assert.match(robots, /\/api\/insights\/images\//);
  assert.match(robots, /OAI-SearchBot/);
  assert.match(robots, /PerplexityBot/);
});

test("article image management protects files referenced by existing articles", () => {
  const imageAdmin = read("app/api/admin/content/images/route.ts");
  const imagePublic = read("app/api/insights/images/[filename]/route.ts");

  assert.match(imageAdmin, /sameOrigin\(req\)/);
  assert.match(imageAdmin, /isAdmin\(req\)/);
  assert.match(imageAdmin, /consumeRateLimit/);
  assert.match(imageAdmin, /bytes\.subarray\(0, 8\)/);
  assert.match(imageAdmin, /featuredImageUrl: \{ contains: url \}/);
  assert.match(imageAdmin, /content: \{ contains: url \}/);
  assert.match(imageAdmin, /status: 409/);
  assert.match(imagePublic, /filename\.match/);
  assert.match(imagePublic, /0-9a-f-/);
  assert.match(imagePublic, /X-Content-Type-Options/);
});


test("article seeding inserts missing articles without overwriting Admin-managed records", () => {
  const seed = read("prisma/seed.ts");

  assert.match(seed, /db\.article\.createMany\(/);
  assert.match(seed, /skipDuplicates:\s*true/);
  assert.doesNotMatch(seed, /db\.article\.upsert\(/);
});
