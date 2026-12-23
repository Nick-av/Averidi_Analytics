import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Group 5 keeps core public metadata specific and search-intent aligned",()=>{
 const brand=readFileSync("lib/brand.ts","utf8");
 const about=readFileSync("app/about/page.tsx","utf8");
 const contact=readFileSync("app/contact/layout.tsx","utf8");
 const services=readFileSync("app/services/page.tsx","utf8");
 const analyst=readFileSync("app/services/averidi-analyst/page.tsx","utf8");
 const retention=readFileSync("app/portfolio/customer-churn-prediction/page.tsx","utf8");

 assert.match(brand,/turn business data into clearer decisions with practical analytics, reporting, dashboards, forecasting and modeling/);
 assert.match(about,/title: "About Our Business Data & Analytics Approach"/);
 assert.doesNotMatch(about,/title: "About",/);
 assert.match(contact,/title: "Contact Us About Business Data & Analytics"/);
 assert.match(services,/const description = "Practical data analytics services for small and mid-sized businesses/);
 assert.match(services,/description,\n  alternates:/);
 assert.match(analyst,/title:\{absolute:"Averidi Analyst \| AI Data Analysis for Business"\}/);
 assert.match(analyst,/const description="Averidi Analyst is a monthly AI data analysis subscription/);
 assert.match(retention,/const metadataTitle="Customer Churn Prediction & Retention — Example Work"/);
 assert.match(retention,/const title="AI-Powered Customer Retention System for Company A"/);
});
