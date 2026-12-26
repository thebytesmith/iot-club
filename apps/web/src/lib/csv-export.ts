const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection by prefixing `'` to cells
 * starting with `=`, `+`, `-`, `@`, `\t`, or `\r`, and quotes per RFC 4180.
 */
export function neutralizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  const raw =
    typeof value === "string"
      ? value
      : typeof value === "number" || typeof value === "boolean"
        ? String(value)
        : JSON.stringify(value);
  const safe = FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Builds a standardized CSV filename `<slug>-<status>-YYYY-MM-DD.csv`. */
export function buildCsvFilename(
  slug: string,
  status: string,
  date: Date = new Date(),
): string {
  const cleanSlug =
    slug
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "export";
  const cleanStatus =
    status
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "all";
  const isoDate = date.toISOString().slice(0, 10);
  return `${cleanSlug}-${cleanStatus}-${isoDate}.csv`;
}
