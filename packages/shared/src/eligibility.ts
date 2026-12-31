export interface EligibilityDisplayItem {
  eligibility?: string | null | undefined;
  eligibilityLabel?: string | null | undefined;
  eligibilityNote?: string | null | undefined;
  allowedDepartments?: string[] | null | undefined;
}

const DEFAULT_ELIGIBILITY_LABELS: Record<string, string> = {
  open: "Open to All",
  college: "College Students Only",
  college_only: "College Students Only",
  department_only: "Department Only",
  members_only: "Club Members Only",
};

/**
 * Returns the custom eligibility badge label when set, or a friendly default
 * label for the configured eligibility tier.
 */
export function getEligibilityDisplayLabel(
  item: Pick<EligibilityDisplayItem, "eligibility" | "eligibilityLabel">,
): string {
  const custom = item.eligibilityLabel?.trim();
  if (custom) {
    return custom;
  }
  const tier = item.eligibility?.trim() ?? "open";
  return DEFAULT_ELIGIBILITY_LABELS[tier] ?? "Open to All";
}

/**
 * Returns true when an event or hackathon targets a specific audience
 * rather than being completely open without extra notes or department limits.
 */
export function hasSpecificEligibility(item: EligibilityDisplayItem): boolean {
  const tier = item.eligibility?.trim() ?? "open";
  if (tier !== "open" && tier !== "") {
    return true;
  }
  if (item.eligibilityLabel?.trim()) {
    return true;
  }
  if (item.eligibilityNote?.trim()) {
    return true;
  }
  if (item.allowedDepartments && item.allowedDepartments.length > 0) {
    return true;
  }
  return false;
}

/**
 * Checks whether a participant's department matches one of the allowed
 * departments (case-insensitive, trimmed). Returns true when no restriction
 * list is configured.
 */
export function isDepartmentAllowed(
  department: string | null | undefined,
  allowedDepartments: string[] | null | undefined,
): boolean {
  if (!allowedDepartments || allowedDepartments.length === 0) {
    return true;
  }
  const normalized = department?.trim().toLowerCase() ?? "";
  if (!normalized) {
    return false;
  }
  return allowedDepartments.some(
    (allowed) => allowed.trim().toLowerCase() === normalized,
  );
}

/**
 * Returns true when the configured eligibility tier requires an enrollment
 * number (legacy "college" tier).
 */
export function isEnrollmentRequired(
  eligibility: string | null | undefined,
): boolean {
  return eligibility?.trim() === "college";
}

/**
 * Resolves a submitted department/branch against `allowedDepartments` using
 * trimmed case-insensitive matching, returning the canonical configured entry.
 * Returns `undefined` when no match exists.
 */
export function resolveAllowedDepartment(
  department: string | null | undefined,
  allowedDepartments: string[] | null | undefined,
): string | undefined {
  if (!allowedDepartments || allowedDepartments.length === 0) {
    const trimmed = department?.trim();
    return trimmed ? trimmed : undefined;
  }
  const normalized = department?.trim().toLowerCase() ?? "";
  if (!normalized) {
    return allowedDepartments.length === 1
      ? allowedDepartments[0]?.trim()
      : undefined;
  }
  return allowedDepartments.find(
    (allowed) => allowed.trim().toLowerCase() === normalized,
  )?.trim();
}

/**
 * Formats an actionable error message naming the allowed departments and,
 * optionally, the specific team member whose department failed validation.
 */
export function formatDepartmentRestrictionError(
  allowedDepartments: string[],
  failedMemberLabel?: string,
): string {
  const list =
    allowedDepartments.length === 1
      ? allowedDepartments[0]
      : allowedDepartments.join(", ");
  const suffix = failedMemberLabel ? ` (check ${failedMemberLabel})` : "";
  return `Only students from ${list} can register for this event${suffix}.`;
}

/**
 * Formats a hackathon project type enum value for display (e.g. "hardware" -> "Hardware").
 */
export function formatHackathonProjectType(projectType: string): string {
  if (!projectType) return "";
  return projectType.charAt(0).toUpperCase() + projectType.slice(1);
}

/**
 * Normalizes a comma-separated department string or array into a deduplicated
 * list of trimmed, non-empty department names.
 */
export function parseAllowedDepartmentsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}
