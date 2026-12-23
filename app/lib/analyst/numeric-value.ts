export function numericMetricValue(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === "boolean") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value.trim()) return null;
  const number = Number(value.replace(/[$,%\s]/g, ""));
  return Number.isFinite(number) ? number : null;
}
