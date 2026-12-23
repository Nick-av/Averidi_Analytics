import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { serviceDepthContent } from "../lib/service-depth-content";
import { insightPillarBySlug, pillarForCategory } from "../lib/insight-taxonomy";

test("service pages link only to portfolio work they directly demonstrate", () => {
  assert.deepEqual(serviceDepthContent["business-performance-analysis"].exampleWorkSlugs, [
    "customer-analysis-example",
    "ecommerce-sales-dashboard",
  ]);
  assert.deepEqual(serviceDepthContent["dashboards-reporting"].exampleWorkSlugs, [
    "ecommerce-sales-dashboard",
  ]);
  assert.deepEqual(serviceDepthContent["forecasting-planning"].exampleWorkSlugs, [
    "sales-forecast-example",
  ]);
  assert.deepEqual(serviceDepthContent["reporting-automation"].exampleWorkSlugs, []);
  assert.deepEqual(serviceDepthContent["monthly-analytics"].exampleWorkSlugs, []);

  const servicePage = readFileSync("app/services/[slug]/page.tsx", "utf8");
  assert.match(servicePage, /"predictive-modeling":\{href:"\/portfolio\/customer-churn-prediction"/);
});

test("Insight articles receive portfolio links that match their analytical category", () => {
  assert.deepEqual(pillarForCategory("Sales Analysis")?.exampleWorkSlugs, ["ecommerce-sales-dashboard"]);
  assert.deepEqual(pillarForCategory("KPIs")?.exampleWorkSlugs, ["ecommerce-sales-dashboard"]);
  assert.deepEqual(pillarForCategory("Customer Analysis")?.exampleWorkSlugs, ["customer-analysis-example"]);
  assert.deepEqual(pillarForCategory("Dashboards")?.exampleWorkSlugs, ["ecommerce-sales-dashboard"]);
  assert.deepEqual(pillarForCategory("Reporting")?.exampleWorkSlugs, ["ecommerce-sales-dashboard"]);
  assert.deepEqual(pillarForCategory("Reporting Automation")?.exampleWorkSlugs, []);
  assert.deepEqual(pillarForCategory("Monthly Analytics")?.exampleWorkSlugs, []);
  assert.deepEqual(pillarForCategory("Forecasting")?.exampleWorkSlugs, ["sales-forecast-example"]);
  assert.deepEqual(pillarForCategory("Predictive Modeling")?.exampleWorkSlugs, []);
});

test("topic hubs keep the broader portfolio relationships", () => {
  assert.deepEqual(insightPillarBySlug.get("business-performance")?.exampleWorkSlugs, [
    "ecommerce-sales-dashboard",
    "customer-analysis-example",
  ]);
  assert.deepEqual(insightPillarBySlug.get("reporting-dashboards")?.exampleWorkSlugs, [
    "ecommerce-sales-dashboard",
  ]);
  assert.deepEqual(insightPillarBySlug.get("forecasting-modeling")?.exampleWorkSlugs, [
    "sales-forecast-example",
  ]);
});
