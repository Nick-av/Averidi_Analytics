const DAY_MS = 24 * 60 * 60 * 1000;

export function parseDeadlineInput(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Choose a valid deadline.");
  }
  const parsed = new Date(value + "T12:00:00.000Z");
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error("Choose a valid deadline.");
  }
  return parsed;
}

export function assertDeadlineNotPast(deadline: Date, now = new Date()) {
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (deadline.getTime() < todayUtc) throw new Error("The deadline cannot be in the past.");
}

export function standardConfirmedDeadline(
  placedAt: Date,
  deadlinePreference: string,
  hasOneTimeWork: boolean,
) {
  if (!hasOneTimeWork || deadlinePreference !== "STANDARD") return null;
  return new Date(placedAt.getTime() + 7 * DAY_MS);
}

export function formatDeadlineDate(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}
