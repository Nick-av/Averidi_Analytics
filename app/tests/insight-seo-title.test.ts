import assert from "node:assert/strict";
import test from "node:test";
import { normalizeInsightSeoTitle } from "../lib/insight-seo-title";

test("removes an existing brand suffix", () => {
  assert.equal(
    normalizeInsightSeoTitle("Customer Analysis | Averidi"),
    "Customer Analysis"
  );
});

test("removes repeated brand suffixes", () => {
  assert.equal(
    normalizeInsightSeoTitle("Business KPIs | Averidi | Averidi"),
    "Business KPIs"
  );
});

test("preserves titles without a suffix", () => {
  assert.equal(
    normalizeInsightSeoTitle("Forecasting and Predictive Modeling"),
    "Forecasting and Predictive Modeling"
  );
});

test("preserves brand references within titles", () => {
  assert.equal(
    normalizeInsightSeoTitle("How Averidi Approaches Analytics"),
    "How Averidi Approaches Analytics"
  );
});

test("normalizes whitespace", () => {
  assert.equal(
    normalizeInsightSeoTitle("  Sales Analysis  | Averidi  "),
    "Sales Analysis"
  );
});



test("social titles contain exactly one brand suffix", () => {
  for (const title of [
    "Customer Analysis",
    "Customer Analysis | Averidi",
    "Customer Analysis | Averidi | Averidi",
  ]) {
    const seoTitle = normalizeInsightSeoTitle(title);
    const socialTitle = `${seoTitle} | Averidi`;

    assert.equal(socialTitle, "Customer Analysis | Averidi");
  }
});
