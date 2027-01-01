import type { BadgeTone } from "../components/ui/Primitives";

/** Converts a snake_case status enum key into Title Case for display. */
export function formatStatusLabel(status: string): string {
  return status
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

/** Maps common domain status/proficiency strings to semantic StatusBadge tones. */
export function statusTone(status: string): BadgeTone {
  switch (status) {
    case "published":
    case "active":
    case "approved":
    case "confirmed":
    case "registered":
    case "verified":
    case "expert":
    case "present":
      return "success";
    case "advanced":
      return "accent";
    case "upcoming":
    case "completed":
    case "intermediate":
      return "info";
    case "draft":
    case "forming":
    case "pending_approval":
    case "pending":
    case "awaiting_screenshot":
    case "pending_verification":
    case "flagged_hold":
    case "waitlisted":
      return "warning";
    case "cancelled":
    case "rejected":
    case "suspended":
      return "danger";
    default:
      return "neutral";
  }
}
