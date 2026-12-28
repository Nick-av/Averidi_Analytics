import path from "node:path";

export const DOMAIN_ENGINE_ROOTS = Object.freeze({
  sales: "src/engines/sales",
  finance: "src/engines/finance",
  marketing: "src/engines/marketing",
  operations: "src/engines/operation",
});

const normalize = value => value.replaceAll("\\", "/").replace(/^\\.\\//, "").replace(/\\/+/g, "/");
const inside = (file, root) => file === root || file.startsWith(root + "/");

function resolveImportTarget(importer, specifier) {
  if (specifier.startsWith("@/")) return normalize(path.posix.join("src", specifier.slice(2)));
  if (specifier.startsWith(".")) return normalize(path.posix.join(path.posix.dirname(importer), specifier));
  return null;
}

/**
 * Enforce one-way dependency flow: orchestration may compose domain engines,
 * but a domain engine may not import another domain engine's implementation.
 * Shared engines (analysis, ingestion, metrics, understanding, etc.) remain
 * available to every domain.
 */
export function domainEngineDependencyViolation(importerPath, specifier) {
  const importer = normalize(importerPath.replace(/^.*?dashboard\\//, ""));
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
