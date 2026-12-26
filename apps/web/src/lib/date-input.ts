/** Formats an ISO timestamp for `<input type="datetime-local">`. */
export function toLocalDateTimeInput(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Converts a `<input type="datetime-local">` value to an ISO-8601 UTC string. */
export function fromLocalDateTimeInput(val: string): string {
  return new Date(val).toISOString();
}
