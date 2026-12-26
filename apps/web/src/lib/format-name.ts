const DEFAULT_MAX_NAVBAR_NAME_LENGTH = 18;

/**
 * Formats a user's full name for compact navbar display.
 * When a multi-word name exceeds `maxLength`, first and middle words are
 * shortened to uppercase initials while preserving the full last name.
 * Single long words are returned unchanged so CSS `truncate` can ellipsis them.
 */
export function formatNavbarDisplayName(
  fullName: string,
  maxLength: number = DEFAULT_MAX_NAVBAR_NAME_LENGTH,
): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return "";
  }

  const normalized = words.join(" ");
  if (normalized.length <= maxLength || words.length === 1) {
    return normalized;
  }

  const lastName = words[words.length - 1];
  const initials = words
    .slice(0, -1)
    .map((word) => `${word.charAt(0).toUpperCase()}.`)
    .join(" ");

  return `${initials} ${lastName}`;
}
