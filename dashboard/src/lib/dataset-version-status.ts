export type DatasetVersionLifecycle =
  | { kind: "missing" }
  | { kind: "ready"; status: "READY" }
  | { kind: "failed"; status: "FAILED" | "REJECTED" | "CANCELLED" }
  | { kind: "processing"; status: string };

/**
 * Resolve the status of the exact uploaded version, never just the dataset's
 * latest version. Studio and domain-specific flows share this interpretation.
 */
export function resolveDatasetVersionLifecycle(
  versions: readonly { id: string; status: string }[],
  versionId: string,
): DatasetVersionLifecycle {
  const version = versions.find((item) => item.id === versionId);
  if (!version) return { kind: "missing" };
  if (version.status === "READY") return { kind: "ready", status: "READY" };
  if (
    version.status === "FAILED" ||
    version.status === "REJECTED" ||
    version.status === "CANCELLED"
  ) {
    return { kind: "failed", status: version.status };
  }
  return { kind: "processing", status: version.status };
}
