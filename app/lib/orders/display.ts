export function getServiceOptionFromResponses(value: string | null | undefined) {
  if (!value) return "";
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    return typeof parsed._serviceOption === "string" ? parsed._serviceOption : "";
  } catch {
    return "";
  }
}
