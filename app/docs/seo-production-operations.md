# SEO & AI Search Production Operations

This runbook covers the production-only work that cannot be proven from repository code alone.

## 1. Ownership verification
1. Deploy the production application on the canonical host defined by `BRAND.siteUrl`.
2. Add the exact Google Search Console verification value to `GOOGLE_SITE_VERIFICATION`. Do not add the full meta tag.
3. Add the exact Bing Webmaster Tools meta-verification value to `BING_SITE_VERIFICATION`, or use Bing's DNS/import verification instead.
4. Redeploy and confirm both webmaster products report verified ownership.
5. Keep verification in place after hosting or deployment changes.

## 2. Discovery and indexing
- Submit `/sitemap.xml` in Google Search Console and Bing Webmaster Tools.
- Confirm `/robots.txt` exposes the canonical sitemap and blocks private account/admin/API paths.
- Verify the IndexNow key file is reachable and inspect application logs for non-success IndexNow responses.
- Use URL inspection on the homepage, Services, Averidi Analyst, Insights, Methodology, Editorial Standards and representative service/article pages.
- Investigate exclusions, unexpected canonicals, redirects, soft 404s and dead links. Do not force-index low-value or duplicate URLs.

## 3. Production audit gate
Run:
`npm run seo:production:audit`

The command checks the deployed origin, canonical host assumption, optional verification tokens, robots, sitemap membership, important public routes, canonical tags and the IndexNow key file. A failure is a deployment issue until explained.

## 4. First-party acquisition and conversion measurement
The application records:
- PAGE_VIEW, including source group, UTM values and session-entry state.
- First-touch attribution in a 90-day, HTTP-only, SameSite=Lax cookie.
- Lead creation.
- Order creation and paid-order completion.
- Averidi Analyst public CTA clicks, checkout starts and paid subscriptions.
- Core Web Vitals.

Use the admin Business Analytics page to review source groups, true landing pages, conversion events, first-touch conversion source and field Web Vitals. Search-engine query/impression/ranking data still comes from Google Search Console and Bing Webmaster Tools; do not infer it from application analytics.

## 5. Core Web Vitals
Evaluate real-user field data at p75. Current good thresholds are:
- LCP <= 2500 ms
- INP <= 200 ms
- CLS <= 0.1

Treat the first-party measurements as diagnostic data and compare them with Search Console/CrUX once enough field traffic exists. Do not claim a pass before representative field data exists.

## 6. AI-search measurement
- In Bing Webmaster Tools, review AI Performance/Copilot citation reporting when available for the verified property.
- Track ChatGPT, Perplexity and Copilot referral groups in Averidi's first-party analytics.
- Compare AI/search referral traffic with leads, orders and Analyst subscription conversions.
- Measure citations and conversions, not just mentions.
- Do not manufacture backlinks, citations, reviews or external authority.

## 7. Review cadence
Weekly after launch:
- indexing/crawl errors
- search queries and landing pages
- organic and AI referral conversions
- IndexNow failures
- 404/redirect/canonical issues

Monthly after enough traffic:
- p75 Core Web Vitals
- query-to-page intent alignment
- pages earning impressions but weak clicks
- pages earning traffic but weak conversions
- Bing AI citations/grounding topics
- content that needs factual/source updates

## 8. Production completion rule
Phase 4 code is complete when the instrumentation, verification hooks, audit command and reporting are deployed. Search performance itself is not "complete": indexing, rankings, Core Web Vitals field results and AI citations are live external outcomes and must be measured after launch.
