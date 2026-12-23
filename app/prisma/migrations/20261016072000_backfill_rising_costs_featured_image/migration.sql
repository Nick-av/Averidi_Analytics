-- Backfill the featured image for the Rising Costs insight so existing production rows render the image on Insights cards and social metadata.
UPDATE "Article"
SET "featuredImageUrl" = '/insights/rising-costs-selective-customers/social-preview.png'
WHERE "slug" = 'rising-costs-customer-spending-small-business';
