import path from "node:path";

export const DOMAIN_ENGINE_ROOTS = Object.freeze({
  sales: "src/engines/sales",
  finance: "src/engines/finance",
  marketing: "src/engines/marketing",
  operations: "src/engines/operation",
});

const normalize = value => value.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+/g, "/");
const inside = (file, root) => file === root || file.startsWith(root + "/");

function resolveImportTarget(importer, specifier) {
  if (specifier.startsWith("@/")) return normalize(path.posix.join("src", specifier.slice(2)));
  if (specifier.startsWith(".")) return normalize(path.posix.join(path.posix.dirname(importer), specifier));
  return null;
}

/**
 * Domain calculation engines are peers: they may share infrastructure and
 * primitives, but may not depend on another domain's calculation engine.
 * Orchestration outside these roots is intentionally allowed to compose them.
 */
export function domainEngineDependencyViolation(importerPath, specifier) {
  const importer = normalize(importerPath);
  const target = resolveImportTarget(importer, specifier);
  if (!target) return null;

  const sourceDomain = Object.entries(DOMAIN_ENGINE_ROOTS).find(([, root]) => inside(importer, root));
  if (!sourceDomain) return null;

  const targetDomain = Object.entries(DOMAIN_ENGINE_ROOTS).find(([, root]) => inside(target, root));
  if (!targetDomain || targetDomain[0] === sourceDomain[0]) return null;

  return {
    reason: "Cross-domain engine dependency",
    detail: `${sourceDomain[0]} engine imports ${targetDomain[0]} engine: ${specifier}`,
  };
}
