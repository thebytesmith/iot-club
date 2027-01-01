import { formatDateTime as sharedFormatDateTime } from "@iot-club/shared";

/**
 * Formats a date/timestamp strictly as `DD MMM YYYY, h:mm A` in IST
 * (`Asia/Kolkata`) with no seconds and no leading zero on 12-hour times.
 */
export function formatDateTime(
  value: string | Date | null | undefined,
): string {
  return sharedFormatDateTime(value, { timeZone: "Asia/Kolkata" }).replace(
    /, 0([1-9]:)/,
    ", $1",
  );
}

/**
 * Formats a start/end date range in IST (`Asia/Kolkata`), collapsing same-day
 * ranges to a single date line (`09 Jan 2027`) and time span (`9:00 AM – 6:00 PM`).
 */
export function formatScheduleRange(
  startsAt: string | Date | null | undefined,
  endsAt: string | Date | null | undefined,
): { primary: string; secondary: string | null; isSameDay: boolean } {
  const startFormatted = formatDateTime(startsAt);
  const endFormatted = formatDateTime(endsAt);
  if (!startFormatted) {
    return { primary: endFormatted || "TBA", secondary: null, isSameDay: false };
  }
  if (!endFormatted) {
    return { primary: startFormatted, secondary: null, isSameDay: false };
  }

  const startComma = startFormatted.indexOf(", ");
  const endComma = endFormatted.indexOf(", ");
  if (startComma >= 0 && endComma >= 0) {
    const startDate = startFormatted.slice(0, startComma);
    const startTime = startFormatted.slice(startComma + 2);
    const endDate = endFormatted.slice(0, endComma);
    const endTime = endFormatted.slice(endComma + 2);
    if (startDate === endDate) {
      return {
        primary: startDate,
        secondary: `${startTime} – ${endTime}`,
        isSameDay: true,
      };
    }
  }

  return {
    primary: startFormatted,
    secondary: `to ${endFormatted}`,
    isSameDay: false,
  };
}
