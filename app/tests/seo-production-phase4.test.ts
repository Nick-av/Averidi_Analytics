import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Phase 4 renders configurable Google and Bing ownership verification",()=>{
 const layout=readFileSync("app/layout.tsx","utf8");
 const env=readFileSync(".env.example","utf8");
 assert.match(layout,/GOOGLE_SITE_VERIFICATION/);
 assert.match(layout,/BING_SITE_VERIFICATION/);
 assert.match(layout,/msvalidate\.01/);
 assert.match(env,/GOOGLE_SITE_VERIFICATION=""/);
 assert.match(env,/BING_SITE_VERIFICATION=""/);
 assert.doesNotMatch(env,/GOOGLE_SITE_VERIFICATION="[A-Za-z0-9_-]+"/);
});

test("Phase 4 bounds shared caching for static public output",()=>{
 const layout=readFileSync("app/layout.tsx","utf8");
 const audit=readFileSync("scripts/seo-production-audit.ts","utf8");
 assert.match(layout,/export const revalidate = 3600;/);
 assert.match(audit,/cache-control/);
 assert.match(audit,/s-maxage=3600/);
 assert.match(audit,/s-maxage=31536000/);
});

test("Phase 4 SEO audit reports PASS only for successful checks",()=>{
 const audit=readFileSync("scripts/seo-production-audit.ts","utf8");
 assert.match(audit,/const detail=ok\?"PASS":failureDetail/);
 assert.match(audit,/if\(!ok\)failures\.push\(name\+": "\+failureDetail\)/);
});

test("Phase 4 measures real-user Web Vitals through first-party analytics",()=>{
 const layout=readFileSync("app/layout.tsx","utf8");
 const component=readFileSync("components/analytics/WebVitals.tsx","utf8");
 const admin=readFileSync("app/api/admin/analytics/route.ts","utf8");
 assert.match(layout,/<WebVitals \/>/);
 assert.match(component,/useReportWebVitals/);
 assert.match(component,/WEB_VITAL/);
 assert.match(admin,/p75/);
 assert.match(admin,/needsImprovement/);
});

test("Phase 4 preserves first-touch acquisition attribution through conversions",()=>{
 const attribution=readFileSync("lib/acquisition-attribution.ts","utf8");
 const analytics=readFileSync("app/api/analytics/route.ts","utf8");
 const lead=readFileSync("app/api/leads/route.ts","utf8");
 const order=readFileSync("app/api/orders/route.ts","utf8");
 const analyst=readFileSync("app/api/analyst/subscription/route.ts","utf8");
 assert.match(attribution,/averidi_attribution/);
 assert.match(analytics,/maxAge:60\*60\*24\*90/);
 assert.match(lead,/LEAD_CREATED/);
 assert.match(order,/ORDER_CREATED/);
 assert.match(analyst,/ANALYST_CHECKOUT_STARTED/);
 const admin=readFileSync("app/api/admin/analytics/route.ts","utf8");
 assert.match(admin,/conversionsByLandingPage/);
 assert.match(admin,/conversionsBySource/);
});

test("paid conversion events are recorded from trusted server-side payment state",()=>{
 const webhook=readFileSync("app/api/webhooks/stripe/route.ts","utf8");
 assert.match(webhook,/ORDER_PAID/);
 assert.match(webhook,/ANALYST_SUBSCRIPTION_PAID/);
 assert.match(webhook,/checkout\.session\.completed/);
 assert.match(webhook,/invoice\.paid/);
});

test("Phase 4 includes an executable live SEO deployment gate",()=>{
 const pkg=JSON.parse(readFileSync("package.json","utf8"));
 const audit=readFileSync("scripts/seo-production-audit.ts","utf8");
 assert.equal(pkg.scripts["seo:production:audit"],"tsx scripts/seo-production-audit.ts");
 assert.match(audit,/robots\.txt/);
 assert.match(audit,/sitemap\.xml/);
 assert.match(audit,/rel="canonical"/);
 assert.match(audit,/IndexNow key/);
 assert.match(audit,/services\/averidi-analyst/);
});

test("IndexNow failures are observable without breaking publishing workflows",()=>{
 const indexNow=readFileSync("lib/indexnow.ts","utf8");
 assert.match(indexNow,/IndexNowResult/);
 assert.match(indexNow,/response\.ok/);
 assert.match(indexNow,/console\.warn/);
 assert.match(indexNow,/submitted/);
});
