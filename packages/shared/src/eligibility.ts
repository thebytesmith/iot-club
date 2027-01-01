import type { z } from "zod";
import type { CanonicalEligibilityTier } from "./enums.js";

export interface EligibilityDisplayItem {
  eligibility?: string | null | undefined;
  eligibilityLabel?: string | null | undefined;
  eligibilityNote?: string | null | undefined;
  allowedColleges?: string[] | null | undefined;
  allowedDepartments?: string[] | null | undefined;
}

export interface EligibilityFieldRequirements {
  scope: CanonicalEligibilityTier;
  fullNameRequired: true;
  emailRequired: true;
  phoneRequired: true;
  enrollmentNumberRequired: boolean;
  collegeRequired: boolean;
  departmentRequired: boolean;
  branchRequired: boolean;
  yearRequired: boolean;
  collegeMode: "locked" | "select" | "text";
  departmentMode: "locked" | "select" | "text";
}

export const ELIGIBILITY_FIELD_MATRIX: Record<
  CanonicalEligibilityTier,
  Omit<EligibilityFieldRequirements, "scope" | "collegeMode" | "departmentMode">
> = {
  department_only: {
    fullNameRequired: true,
    emailRequired: true,
    phoneRequired: true,
    enrollmentNumberRequired: true,
    collegeRequired: true,
    departmentRequired: true,
    branchRequired: false,
    yearRequired: true,
  },
  college_only: {
    fullNameRequired: true,
    emailRequired: true,
    phoneRequired: true,
    enrollmentNumberRequired: true,
    collegeRequired: true,
    departmentRequired: true,
    branchRequired: true,
    yearRequired: true,
  },
  members_only: {
    fullNameRequired: true,
    emailRequired: true,
    phoneRequired: true,
    enrollmentNumberRequired: true,
    collegeRequired: true,
    departmentRequired: true,
    branchRequired: true,
    yearRequired: true,
  },
  open: {
    fullNameRequired: true,
    emailRequired: true,
    phoneRequired: true,
    enrollmentNumberRequired: false,
    collegeRequired: false,
    departmentRequired: false,
    branchRequired: false,
    yearRequired: false,
  },
};

const DEFAULT_ELIGIBILITY_LABELS: Record<string, string> = {
  open: "Open to All",
  college: "College Students Only",
  college_only: "College Students Only",
  department_only: "Department Only",
  members_only: "Club Members Only",
  club_only: "Club Members Only",
};

/**
 * Normalizes any eligibility tier (including legacy aliases) into one of the
 * 4 canonical scopes: `open`, `college_only`, `department_only`, `members_only`.
 */
export function normalizeEligibilityScope(
  eligibility?: string | null,
): CanonicalEligibilityTier {
  const tier = eligibility?.trim() ?? "open";
  if (tier === "department_only") return "department_only";
  if (tier === "college_only" || tier === "college") return "college_only";
  if (tier === "members_only" || tier === "club_only") return "members_only";
  return "open";
}

/**
 * Returns the field requirements and input modes for the given eligibility
 * scope and admin-configured College/Department defaults.
 */
export function getEligibilityRequirements(
  eligibility?: string | null,
  allowedColleges?: string[] | null,
  allowedDepartments?: string[] | null,
): EligibilityFieldRequirements {
  const scope = normalizeEligibilityScope(eligibility);
  const base = ELIGIBILITY_FIELD_MATRIX[scope];
  const colleges = allowedColleges ?? [];
  const departments = allowedDepartments ?? [];
  return {
    scope,
    ...base,
    collegeMode:
      colleges.length === 1
        ? "locked"
        : colleges.length > 1
          ? "select"
          : "text",
    departmentMode:
      departments.length === 1
        ? "locked"
        : departments.length > 1
          ? "select"
          : "text",
  };
}

/**
 * Validates admin-configured eligibility defaults on Event/Hackathon save:
 * - `department_only` requires >= 1 College AND >= 1 Department
 * - `college_only` requires >= 1 College
 */
export function validateEligibilityDefaults(
  data: {
    eligibility?: string | null | undefined;
    allowedColleges?: string[] | null | undefined;
    allowedDepartments?: string[] | null | undefined;
  },
  ctx: z.RefinementCtx,
): void {
  const scope = normalizeEligibilityScope(data.eligibility);
  const colleges = data.allowedColleges ?? [];
  const departments = data.allowedDepartments ?? [];

  if (scope === "department_only") {
    if (colleges.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "Department Only requires at least 1 default College.",
        path: ["allowedColleges"],
      });
    }
    if (departments.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "Department Only requires at least 1 default Department.",
        path: ["allowedDepartments"],
      });
    }
  } else if (data.eligibility?.trim() === "college_only" && colleges.length === 0) {
    ctx.addIssue({
      code: "custom",
      message: "College Students Only requires at least 1 default College.",
      path: ["allowedColleges"],
    });
  }
}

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
 * rather than being completely open without extra notes or defaults.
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
  if (item.allowedColleges && item.allowedColleges.length > 0) {
    return true;
  }
  if (item.allowedDepartments && item.allowedDepartments.length > 0) {
    return true;
  }
  return false;
}

/**
 * Normalizes a text field for lowercase storage and case-insensitive matching.
 */
export function normalizeTextValue(
  value: string | null | undefined,
): string | undefined {
  const trimmed = value?.trim().replace(/\s+/g, " ");
  return trimmed ? trimmed.toLowerCase() : undefined;
}

/**
 * Normalizes an identifier (e.g. enrollmentNumber, upiReferenceNumber) to uppercase.
 */
export function normalizeIdentifier(
  value: string | null | undefined,
): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed.toUpperCase() : undefined;
}

const KNOWN_ACRONYMS: Record<string, string> = {
  davv: "DAVV",
  soi: "SOI",
  iot: "IoT",
  cse: "CSE",
  ece: "ECE",
  eee: "EEE",
  it: "IT",
  ai: "AI",
  ml: "ML",
  iet: "IET",
  iist: "IIST",
  sgsits: "SGSITS",
  nit: "NIT",
  iit: "IIT",
  iiit: "IIIT",
  btech: "BTech",
  mtech: "MTech",
  phd: "PhD",
  upi: "UPI",
  pcb: "PCB",
  cs: "CS",
  me: "ME",
  ce: "CE",
};

const LOWERCASE_CONNECTORS = new Set(["of", "and", "in", "for", "the", "at", "to", "on", "by"]);

function formatWord(word: string, isFirstWord: boolean): string {
  const match = /^([^a-zA-Z0-9]*)([a-zA-Z0-9]+)([^a-zA-Z0-9]*)$/.exec(word);
  if (!match) return word;
  const prefix = match[1] ?? "";
  const core = match[2] ?? "";
  const suffix = match[3] ?? "";
  const lower = core.toLowerCase();

  const known = KNOWN_ACRONYMS[lower];
  if (known) {
    return `${prefix}${known}${suffix}`;
  }
  if (!isFirstWord && LOWERCASE_CONNECTORS.has(lower)) {
    return `${prefix}${lower}${suffix}`;
  }
  return `${prefix}${lower.charAt(0).toUpperCase()}${lower.slice(1)}${suffix}`;
}

/**
 * Formats stored lowercase strings in Title Case for display while preserving
 * canonical casing/acronyms from admin-configured defaults (e.g. DAVV, SOI, IoT).
 */
export function formatDisplayText(
  value: string | null | undefined,
  canonicalDefaults?: string[] | null,
): string {
  const trimmed = value?.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";

  if (canonicalDefaults && canonicalDefaults.length > 0) {
    const lower = trimmed.toLowerCase();
    const matched = canonicalDefaults.find(
      (item) => item.trim().toLowerCase() === lower,
    );
    if (matched) {
      return matched.trim();
    }
  }

  return trimmed
    .split(" ")
    .map((word, index) => formatWord(word, index === 0))
    .join(" ");
}

/**
 * Checks whether a participant's value matches one of the allowed
 * defaults (case-insensitive, trimmed). Returns true when no restriction
 * list is configured.
 */
export function isValueAllowed(
  value: string | null | undefined,
  allowedValues: string[] | null | undefined,
): boolean {
  if (!allowedValues || allowedValues.length === 0) {
    return true;
  }
  const normalized = value?.trim().toLowerCase() ?? "";
  if (!normalized) {
    return false;
  }
  return allowedValues.some(
    (allowed) => allowed.trim().toLowerCase() === normalized,
  );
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
  return isValueAllowed(department, allowedDepartments);
}

/**
 * Checks whether a participant's college matches one of the allowed
 * colleges (case-insensitive, trimmed). Returns true when no restriction
 * list is configured.
 */
export function isCollegeAllowed(
  college: string | null | undefined,
  allowedColleges: string[] | null | undefined,
): boolean {
  return isValueAllowed(college, allowedColleges);
}

/**
 * Returns true when the configured eligibility scope requires an enrollment
 * number (`department_only`, `college_only`, `members_only`/`club_only`).
 */
export function isEnrollmentRequired(
  eligibility: string | null | undefined,
): boolean {
  return normalizeEligibilityScope(eligibility) !== "open";
}

/**
 * Resolves a submitted value against `allowedValues` using trimmed
 * case-insensitive matching, returning the canonical configured entry.
 * Returns `undefined` when no match exists.
 */
export function resolveAllowedValue(
  value: string | null | undefined,
  allowedValues: string[] | null | undefined,
): string | undefined {
  if (!allowedValues || allowedValues.length === 0) {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  }
  const normalized = value?.trim().toLowerCase() ?? "";
  if (!normalized) {
    return allowedValues.length === 1 ? allowedValues[0]?.trim() : undefined;
  }
  return allowedValues.find(
    (allowed) => allowed.trim().toLowerCase() === normalized,
  )?.trim();
}

/**
 * Resolves a submitted department against `allowedDepartments`.
 */
export function resolveAllowedDepartment(
  department: string | null | undefined,
  allowedDepartments: string[] | null | undefined,
): string | undefined {
  return resolveAllowedValue(department, allowedDepartments);
}

/**
 * Resolves a submitted college against `allowedColleges`.
 */
export function resolveAllowedCollege(
  college: string | null | undefined,
  allowedColleges: string[] | null | undefined,
): string | undefined {
  return resolveAllowedValue(college, allowedColleges);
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
      : allowedDepartments.join("; ");
  const prefix = failedMemberLabel ? `${failedMemberLabel}: ` : "";
  return `${prefix}Department must be ${list}.`;
}

/**
 * Formats an actionable error message naming the allowed colleges and,
 * optionally, the specific team member whose college failed validation.
 */
export function formatCollegeRestrictionError(
  allowedColleges: string[],
  failedMemberLabel?: string,
): string {
  const list =
    allowedColleges.length === 1
      ? allowedColleges[0]
      : allowedColleges.join("; ");
  const prefix = failedMemberLabel ? `${failedMemberLabel}: ` : "";
  return `${prefix}College must be ${list}.`;
}

/**
 * Formats a hackathon project type enum value for display (e.g. "hardware" -> "Hardware").
 */
export function formatHackathonProjectType(projectType: string): string {
  if (!projectType) return "";
  return projectType.charAt(0).toUpperCase() + projectType.slice(1);
}

/**
 * Normalizes a newline- or semicolon-separated defaults string into a
 * deduplicated list of trimmed, non-empty names. Does NOT split on commas
 * so names like "School of Instrumentation, DAVV" stay intact.
 */
export function parseAllowedDefaultsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\n;]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

/**
 * Backwards-compatible alias for `parseAllowedDefaultsInput`.
 */
export function parseAllowedDepartmentsInput(raw: string): string[] {
  return parseAllowedDefaultsInput(raw);
}
