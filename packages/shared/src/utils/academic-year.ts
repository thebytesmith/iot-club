export const ENROLLMENT_NUMBER_REGEX = /^DE\d{7}$/;

export const DATE_RANGE_PRESETS = [
  "this_semester",
  "this_year",
  "all_time",
] as const;
export type DateRangePreset = (typeof DATE_RANGE_PRESETS)[number];

/**
 * Returns the academic year start year (July 1 - June 30 cycle).
 * Months >= July (index 6) belong to the current calendar year's intake;
 * January - June belong to the previous calendar year's cycle.
 */
export function getCurrentAcademicStartYear(now: Date = new Date()): number {
  const month = now.getMonth();
  const year = now.getFullYear();
  return month >= 6 ? year : year - 1;
}

/**
 * Computes the effective year of study (1-5), automatically incrementing by 1
 * every July 1 (after June) relative to the academic cycle in which it was recorded.
 */
export function computeEffectiveYearOfStudy(
  baseYear: number,
  recordedAcademicStartYear: number,
  now: Date = new Date(),
): number {
  const currentCycle = getCurrentAcademicStartYear(now);
  const elapsedYears = Math.max(0, currentCycle - recordedAcademicStartYear);
  return Math.min(5, Math.max(1, baseYear + elapsedYears));
}

/**
 * Computes UTC-safe inclusive start/end bounds for leaderboard and analytics presets.
 * Returns null for `all_time`.
 */
export function getDateRangeBounds(
  preset: DateRangePreset,
  now: Date = new Date(),
): { from: Date; to: Date } | null {
  if (preset === "all_time") {
    return null;
  }

  const academicStartYear = getCurrentAcademicStartYear(now);
  if (preset === "this_year") {
    return {
      from: new Date(academicStartYear, 6, 1, 0, 0, 0, 0),
      to: new Date(academicStartYear + 1, 5, 30, 23, 59, 59, 999),
    };
  }

  const isOddSemester = now.getMonth() >= 6;
  if (isOddSemester) {
    return {
      from: new Date(now.getFullYear(), 6, 1, 0, 0, 0, 0),
      to: new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999),
    };
  }

  return {
    from: new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0),
    to: new Date(now.getFullYear(), 5, 30, 23, 59, 59, 999),
  };
}
