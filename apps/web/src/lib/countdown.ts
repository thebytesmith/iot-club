const DAY_MS = 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;

/**
 * Formats a future ISO/Date target as a compact relative countdown
 * (`in 2d 1h`, `in 2d`, `in 5h 30m`, `in 25m`), suppressing trailing zero units.
 */
export function formatRelativeCountdown(
  targetIso: string | Date | null | undefined,
  nowMs: number = Date.now(),
): string | null {
  if (!targetIso) return null;
  const targetMs =
    targetIso instanceof Date
      ? targetIso.getTime()
      : new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) return null;

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return null;

  if (diffMs >= DAY_MS) {
    let days = Math.floor(diffMs / DAY_MS);
    let roundedHours = Math.round((diffMs % DAY_MS) / HOUR_MS);
    if (roundedHours === 24) {
      days += 1;
      roundedHours = 0;
    }
    return roundedHours > 0 ? `in ${days}d ${roundedHours}h` : `in ${days}d`;
  }

  const totalMinutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0) {
    return mins > 0 ? `in ${hours}h ${mins}m` : `in ${hours}h`;
  }
  return `in ${Math.max(1, mins)}m`;
}

/**
 * Returns a compact relative countdown cue for event/hackathon deadlines
 * (e.g., `Opens in 2d 4h`, `Closes in 3h`, `Closed`).
 */
export function formatRelativeDeadlineCue(
  targetIso: string | Date | null | undefined,
  mode: "opens" | "closes" = "closes",
  nowMs: number = Date.now(),
): string {
  if (!targetIso) return "";
  const targetMs =
    targetIso instanceof Date
      ? targetIso.getTime()
      : new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) return "";

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return mode === "opens" ? "Open" : "Closed";
  }

  const prefix = mode === "opens" ? "Opens" : "Closes";
  const rel = formatRelativeCountdown(targetMs ? new Date(targetMs) : null, nowMs);
  return rel ? `${prefix} ${rel}` : "";
}
