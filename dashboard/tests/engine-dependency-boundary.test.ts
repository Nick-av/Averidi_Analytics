import {test} from "node:test";
import assert from "node:assert/strict";
import {domainEngineDependencyViolation} from "../scripts/verification/domain-engine-dependencies.mjs";

test("domain engines cannot import another domain engine through relative paths", () => {
  assert.match(domainEngineDependencyViolation("src/engines/finance/metrics.ts", "../marketing/metrics").detail, /finance engine imports marketing engine/);
  assert.match(domainEngineDependencyViolation("src/engines/marketing/interpret.ts", "../operation/metrics").detail, /marketing engine imports operations engine/);
  assert.match(domainEngineDependencyViolation("src/engines/operation/metrics.ts", "../sales/revenue").detail, /operations engine imports sales engine/);
  assert.match(domainEngineDependencyViolation("src/engines/sales/interpret.ts", "../finance/metrics").detail, /sales engine imports finance engine/);
});

test("domain engines cannot bypass the boundary through the @ source alias", () => {
  assert.match(domainEngineDependencyViolation("src/engines/finance/metrics.ts", "@/engines/marketing/metrics").detail, /finance engine imports marketing engine/);
});

test("same-domain and shared-engine dependencies remain legal", () => {
  assert.equal(domainEngineDependencyViolation("src/engines/finance/metrics.ts", "./metric-definitions"), null);
  assert.equal(domainEngineDependencyViolation("src/engines/finance/metrics.ts", "../metrics/metric-engine"), null);
  assert.equal(domainEngineDependencyViolation("src/engines/marketing/interpret.ts", "../ingestion/ingest"), null);
});

test("shared orchestration can compose every domain engine", () => {
  assert.equal(domainEngineDependencyViolation("src/engines/analysis/pipeline.ts", "../sales/revenue"), null);
  assert.equal(domainEngineDependencyViolation("src/engines/analysis/pipeline.ts", "../marketing/metrics"), null);
  assert.equal(domainEngineDependencyViolation("src/engines/visualization/widgets.ts", "../finance/metrics"), null);
  assert.equal(domainEngineDependencyViolation("src/worker/dataset-analysis.ts", "../engines/operation/metrics"), null);
});
