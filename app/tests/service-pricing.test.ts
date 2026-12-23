import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presentedServiceBySlug, presentedServices } from "../lib/service-presentation";
import { servicePriceBounds, servicePriceKind, servicePriceLabel } from "../lib/service-pricing";
import { orderTotals, resolveServiceSelections } from "../lib/orders/selections";

test("publishes exact fixed prices for every standard service and option", () => {
  for (const service of presentedServices) {
    assert.ok(Number.isInteger(service.price) && service.price > 0, service.slug);
    for (const option of service.options ?? []) {
      assert.ok(Number.isInteger(option.price) && option.price > 0, service.slug + " / " + option.name);
    }
  }
});

test("grouped services display exact option ranges rather than a misleading starting price", () => {
  const cleaning = presentedServiceBySlug.get("data-cleaning-exploration")!;
  const performance = presentedServiceBySlug.get("business-performance-analysis")!;
  const reporting = presentedServiceBySlug.get("dashboards-reporting")!;
  assert.deepEqual(servicePriceBounds(cleaning), { min: 199, max: 299 });
  assert.equal(servicePriceLabel(cleaning), "$199–$299");
  assert.equal(servicePriceLabel(performance), "$249–$349");
  assert.equal(servicePriceLabel(reporting), "$299–$499");
  assert.equal(servicePriceKind(cleaning), "FIXED-PRICE OPTIONS");
});

test("single-price and recurring services display their exact price", () => {
  const check = presentedServiceBySlug.get("data-business-check")!;
  const predictive = presentedServiceBySlug.get("predictive-modeling")!;
  const monthly = presentedServiceBySlug.get("monthly-analytics")!;
  assert.equal(servicePriceLabel(check), "$99");
  assert.equal(servicePriceLabel(predictive), "$899");
  assert.equal(servicePriceLabel(monthly), "$399/month");
  assert.equal(servicePriceKind(check), "FIXED PRICE");
  assert.equal(servicePriceKind(monthly), "MONTHLY");
});

test("server-side selection resolves canonical option prices without accepting a client price", () => {
  const items = resolveServiceSelections([
    { serviceSlug: "data-cleaning-exploration", serviceOption: "Data Consolidation" },
    { serviceSlug: "business-performance-analysis", serviceOption: "Customer Analysis" },
    { serviceSlug: "predictive-modeling" },
    { serviceSlug: "monthly-analytics" },
  ]);
  assert.deepEqual(items.map((item) => item.price), [299, 349, 899, 399]);
  assert.deepEqual(orderTotals(items), { oneTime: 1547, recurringMonthly: 399 });
});

test("invalid or missing fixed-price options cannot be silently priced at the family minimum", () => {
  assert.throws(
    () => resolveServiceSelections([{ serviceSlug: "business-performance-analysis" }]),
    /valid option/,
  );
  assert.throws(
    () => resolveServiceSelections([{ serviceSlug: "dashboards-reporting", serviceOption: "Unknown option" }]),
    /valid option/,
  );
});

test("customer-facing pricing surfaces do not contain legacy variable-price language", () => {
  const files = [
    "app/page.tsx",
    "app/services/page.tsx",
    "app/services/[slug]/page.tsx",
    "components/order/OrderForm.tsx",
    "app/start/page.tsx",
    "app/terms/page.tsx",
  ];
  const banned = [
    "starting price",
    "starting prices",
    "starting at",
    "final pricing can vary",
    "final scope and price depend",
    "from $",
  ];
  for (const path of files) {
    const source = readFileSync(path, "utf8").toLowerCase();
    for (const phrase of banned) {
      assert.equal(source.includes(phrase), false, path + " contains legacy phrase: " + phrase);
    }
  }
});
