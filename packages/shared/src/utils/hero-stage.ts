export interface ActiveStageResult {
  label: string;
  endsAt: Date;
}

export interface StageResolvableItem {
  targetType?: "event" | "hackathon" | null | undefined;
  status?: string | null | undefined;
  registrationOpensAt?: string | Date | null | undefined;
  registrationClosesAt?: string | Date | null | undefined;
  startsAt?: string | Date | null | undefined;
  endsAt?: string | Date | null | undefined;
  stageLabel?: string | null | undefined;
  stageEndsAt?: string | Date | null | undefined;
}

function parseFutureDate(
  value: string | Date | null | undefined,
  nowMs: number,
): Date | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  const ms = parsed.getTime();
  if (Number.isNaN(ms) || ms <= nowMs) return null;
  return parsed;
}

function parseDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Resolves the current active time-based stage for a Hero Slide, Event, or Hackathon.
 * Returns `null` if no future stage applies.
 */
export function resolveActiveStage(
  item: StageResolvableItem,
  now: Date = new Date(),
): ActiveStageResult | null {
  const nowMs = now.getTime();

  // Priority 1: Explicit custom slide stage override
  const customEndsAt = parseFutureDate(item.stageEndsAt, nowMs);
  if (customEndsAt) {
    const label = item.stageLabel?.trim() || "Current stage ends";
    return { label, endsAt: customEndsAt };
  }

  // Priority 2: Auto-derived from linked Event / Hackathon timestamps
  const regOpens = parseDate(item.registrationOpensAt);
  const regCloses = parseDate(item.registrationClosesAt);
  const starts = parseDate(item.startsAt);
  const ends = parseDate(item.endsAt);

  if (regOpens && regOpens.getTime() > nowMs) {
    return { label: "Registration opens", endsAt: regOpens };
  }

  const status = item.status ?? undefined;
  const isRegStatusOpen =
    item.targetType === "hackathon"
      ? status === "registration_open"
      : item.targetType === "event"
        ? status === "published"
        : status === "published" || status === "registration_open" || !status;

  if (
    isRegStatusOpen &&
    regCloses &&
    regCloses.getTime() > nowMs &&
    (!regOpens || regOpens.getTime() <= nowMs)
  ) {
    return { label: "Registration closes", endsAt: regCloses };
  }

  if (starts && starts.getTime() > nowMs) {
    return { label: "Starts", endsAt: starts };
  }

  if (starts && ends && starts.getTime() <= nowMs && ends.getTime() > nowMs) {
    return { label: "Ends", endsAt: ends };
  }

  return null;
}

const DAY_MS = 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;

/**
 * Formats a compact live countdown (`2d 14h left`, `4h 18m left`, `< 1m left`).
 * Returns `null` once `endsAt <= nowMs` (never returns negative or `0m left`).
 */
export function formatCompactCountdown(
  endsAt: Date | string,
  nowMs: number,
): string | null {
  const targetMs =
    endsAt instanceof Date ? endsAt.getTime() : new Date(endsAt).getTime();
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
    return roundedHours > 0
      ? `${days}d ${roundedHours}h left`
      : `${days}d left`;
  }

  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 1) {
    return "< 1m left";
  }

  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 1) {
    return `${totalMinutes}m left`;
  }

  const mins = totalMinutes % 60;
  return mins > 0 ? `${totalHours}h ${mins}m left` : `${totalHours}h left`;
}
