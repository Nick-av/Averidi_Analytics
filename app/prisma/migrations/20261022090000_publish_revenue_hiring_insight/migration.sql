-- Publish the reviewed revenue and hiring insight after the original draft migration.
-- Keep the original migration immutable because it has already been applied.
UPDATE "Article"
SET "published" = true,
    "publishedAt" = COALESCE("publishedAt", CURRENT_TIMESTAMP),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'us-small-business-revenue-hiring-2026'
  AND "published" = false;
