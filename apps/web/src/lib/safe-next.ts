/**
 * Validates that a `next` redirect path is a safe, relative same-origin path.
 * Blocks protocol-relative (`//`), backslash (`/\`), external URLs, and control chars.
 */
export function sanitizeNextPath(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  if (/[\r\n\0]/.test(trimmed)) return null;
  if (trimmed.startsWith("/login")) return null;
  return trimmed;
}

/** Builds `/login?next=<encoded>` when the current internal path is valid. */
export function buildLoginRedirectUrl(
  pathname: string,
  search = "",
): string {
  const full = `${pathname}${search}`;
  const safe = sanitizeNextPath(full);
  return safe ? `/login?next=${encodeURIComponent(safe)}` : "/login";
}
