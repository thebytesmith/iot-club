const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Formats a date/timestamp strictly as `DD MMM YYYY, hh:mm A`
 * (e.g., `25 Dec 2026, 05:40 PM`) with no seconds.
 */
export function formatDateTime(
  value: string | Date | null | undefined,
  options?: { timeZone?: string },
): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  if (options?.timeZone) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: options.timeZone,
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((p) => p.type === type)?.value ?? "";
    const day = get("day");
    const month = get("month");
    const year = get("year");
    const hour = get("hour");
    const minute = get("minute");
    const period = get("dayPeriod").toUpperCase();
    return `${day} ${month} ${year}, ${hour}:${minute} ${period}`;
  }

  const pad = (n: number) => String(n).padStart(2, "0");
  const day = pad(date.getDate());
  const month = MONTHS[date.getMonth()] ?? "Jan";
  const year = date.getFullYear();
  const hours24 = date.getHours();
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  const hour = pad(hours12);
  const minute = pad(date.getMinutes());
  return `${day} ${month} ${year}, ${hour}:${minute} ${period}`;
}
