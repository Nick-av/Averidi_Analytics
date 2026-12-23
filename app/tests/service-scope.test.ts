import test from "node:test";
import assert from "node:assert/strict";
import { presentedServices } from "../lib/service-presentation";
import { orderCatalog } from "../lib/orders/catalog";

test("all eight canonical services define a usable standard scope", () => {
  assert.equal(presentedServices.length, 8);
  for (const service of presentedServices) {
    assert.ok(service.standardScope.length >= 3, service.slug + " standard scope");
    assert.ok(service.outsideScope.length >= 3, service.slug + " outside scope");
    assert.ok(service.customQuoteWhen.trim().length > 40, service.slug + " custom quote rule");
    assert.ok(service.inputs.length >= 2, service.slug + " inputs");
    assert.ok(service.receive.length >= 2, service.slug + " deliverables");
  }
});

test("every priced service option defines included work and deliverables", () => {
  const optionServices = presentedServices.filter((service) => service.options?.length);
  assert.deepEqual(optionServices.map((service) => service.slug), [
    "data-cleaning-exploration",
    "business-performance-analysis",
    "dashboards-reporting",
  ]);
  for (const service of optionServices) {
    for (const option of service.options ?? []) {
      assert.ok(option.included.length >= 3, service.slug + " / " + option.name + " included work");
      assert.ok(option.receive.length >= 2, service.slug + " / " + option.name + " deliverables");
      assert.ok(option.price > 0, service.slug + " / " + option.name + " price");
    }
  }
});

test("scope avoids arbitrary file, row, chart and hour caps", () => {
  const scopeText = presentedServices.flatMap((service) => [
    ...service.standardScope,
    ...service.outsideScope,
    ...(service.options ?? []).flatMap((option) => [...option.included, ...option.receive]),
  ]).join(" ").toLowerCase();
  for (const phrase of ["maximum rows", "maximum charts", "maximum hours", "up to 3 files", "up to three files"]) {
    assert.equal(scopeText.includes(phrase), false, phrase);
  }
});

test("order catalog carries the canonical scope into the ordering layer", () => {
  assert.equal(orderCatalog.length, presentedServices.length);
  for (const service of orderCatalog) {
    assert.ok(service.standardScope.length > 0, service.slug);
    assert.ok(service.outsideScope.length > 0, service.slug);
    assert.ok(service.customQuoteWhen.length > 0, service.slug);
  }
});

test("advanced analytics scopes distinguish analysis from production systems", () => {
  const forecast = presentedServices.find((service) => service.slug === "forecasting-planning")!;
  const predictive = presentedServices.find((service) => service.slug === "predictive-modeling")!;
  assert.match(forecast.customQuoteWhen, /production forecasting system/i);
  assert.match(predictive.customQuoteWhen, /production deployment/i);
});

test("monthly analytics is one recurring monthly analytical scope, not unlimited work", () => {
  const monthly = presentedServices.find((service) => service.slug === "monthly-analytics")!;
  assert.match(monthly.standardScope.join(" "), /once per monthly cycle/i);
  assert.match(monthly.customQuoteWhen, /multiple independent business areas/i);
});
