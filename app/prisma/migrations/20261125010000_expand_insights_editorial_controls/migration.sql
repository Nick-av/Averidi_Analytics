ALTER TABLE "Article"
  ADD COLUMN "featuredImageAlt" TEXT,
  ADD COLUMN "sources" TEXT,
  ADD COLUMN "noIndex" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "scheduledAt" TIMESTAMP(3);

CREATE INDEX "Article_published_scheduledAt_idx"
  ON "Article"("published", "scheduledAt");

CREATE TABLE "ArticleRedirect" (
  "id" TEXT NOT NULL,
  "fromSlug" TEXT NOT NULL,
  "toSlug" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArticleRedirect_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ArticleRedirect_fromSlug_key"
  ON "ArticleRedirect"("fromSlug");

CREATE INDEX "ArticleRedirect_toSlug_idx"
  ON "ArticleRedirect"("toSlug");
