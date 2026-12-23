/**
 * Removes trailing Averidi branding before the root Next.js
 * metadata template appends it to the HTML page title.
 */
export function normalizeInsightSeoTitle(value: string): string {
  return value
    .trim()
    .replace(/(?:\s*\|\s*Averidi\s*)+$/i, "")
    .trim();
}
