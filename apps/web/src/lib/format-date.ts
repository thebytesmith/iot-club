import { formatDateTime as sharedFormatDateTime } from "@iot-club/shared";

/**
 * Formats a date/timestamp strictly as `DD MMM YYYY, hh:mm A` in IST
 * (`Asia/Kolkata`) with no seconds.
 */
export function formatDateTime(
  value: string | Date | null | undefined,
): string {
  return sharedFormatDateTime(value, { timeZone: "Asia/Kolkata" });
}
