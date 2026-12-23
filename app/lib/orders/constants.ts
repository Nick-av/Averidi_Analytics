export const MAX_FILES_PER_ORDER = 10;
export const MAX_TOTAL_FILE_SIZE = 100 * 1024 * 1024;
export const MAX_TOTAL_FILE_SIZE_MB = 100;
export const DEFAULT_MAX_FILE_SIZE_MB = 25;
export const DEFAULT_ALLOWED_EXTENSIONS = [".csv", ".xlsx", ".xls", ".json", ".txt", ".pdf"] as const;

export function normalizeExtension(value: string) {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return "";
  return trimmed.startsWith(".") ? trimmed : "." + trimmed;
}
