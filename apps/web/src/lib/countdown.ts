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

  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  const prefix = mode === "opens" ? "Opens in" : "Closes in";
  if (days > 0) {
    return hours > 0 ? `${prefix} ${days}d ${hours}h` : `${prefix} ${days}d`;
  }
  if (hours > 0) {
    return `${prefix} ${hours}h`;
  }
  return `${prefix} ${Math.max(1, minutes)}m`;
}
