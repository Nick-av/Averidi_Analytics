import {test} from "node:test";
import assert from "node:assert/strict";
import {DOMAIN_ENGINE_ROOTS,domainEngineDependencyViolation} from "../scripts/verification/domain-engine-dependencies.mjs";

test("every domain engine is prohibited from importing each peer domain engine", () => {
  const domains = Object.entries(DOMAIN_ENGINE_ROOTS);
  for (const [source, sourceRoot] of domains) {
    for (const [target, targetRoot] of domains) {
      if (source === target) continue;
      const relativeTarget = targetRoot.slice("src/engines/".length);
      const violation = domainEngineDependencyViolation(`${sourceRoot}/calculation.ts`, `../${relativeTarget}/metrics`);
      if (!violation) throw new Error(`${source} must not import ${target}`);
      assert.match(violation.detail, new RegExp(`${source} engine imports ${target} engine`));
    }
  }
});

test("domain engines cannot bypass the boundary through the @ source alias", () => {
  const violation = domainEngineDependencyViolation("src/engines/finance/metrics.ts", "@/engines/marketing/metrics");
  assert.ok(violation);
  assert.match(violation.detail, /finance engine imports marketing engine/);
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
