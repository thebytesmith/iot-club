export const USER_ROLES = ["participant", "member", "core", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const MEMBER_PARTICIPATION_ROLES = ["member", "participant"] as const;
export const PERSONAL_EVENT_ACTIVITY_ROLES = ["member", "participant"] as const;
export const PROJECT_PROPOSER_ROLES = ["member"] as const;
export const PROJECT_REVIEWER_ROLES = ["core"] as const;
export const EVENT_HACKATHON_MANAGER_ROLES = ["core", "admin"] as const;
export const CONTENT_DELETER_ROLES = ["admin"] as const;

export const USER_STATUSES = [
  "pending_verification",
  "active",
  "inactive",
  "suspended",
  "graduated",
] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const EVENT_TYPES = [
  "session",
  "workshop",
  "competition",
  "seminar",
  "meetup",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_MODES = ["in_person", "online", "hybrid"] as const;
export type EventMode = (typeof EVENT_MODES)[number];

export const EVENT_STATUSES = [
  "draft",
  "published",
  "completed",
  "cancelled",
  "archived",
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const REGISTRATION_STATUSES = [
  "confirmed",
  "waitlisted",
  "cancelled_by_user",
  "cancelled_by_admin",
  "event_cancelled",
] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "not_required",
  "awaiting_screenshot",
  "pending_verification",
  "confirmed",
  "rejected",
  "flagged_hold",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ATTENDANCE_STATUSES = ["present", "revoked"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const POINT_SOURCE_TYPES = [
  "attendance",
  "manual_adjustment",
  "reversal",
  "hackathon_award",
  "project_milestone",
  "badge_bonus",
] as const;
export type PointSourceType = (typeof POINT_SOURCE_TYPES)[number];

export const PROJECT_STATUSES = [
  "draft",
  "pending_approval",
  "active",
  "completed",
  "archived",
  "rejected",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_CATEGORIES = [
  "Embedded",
  "Robotics",
  "IoT Cloud",
  "PCB / Hardware",
  "Edge AI",
  "Automation",
] as const;
export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];

export const PROJECT_MEMBER_ROLES = ["leader", "contributor"] as const;
export type ProjectMemberRole = (typeof PROJECT_MEMBER_ROLES)[number];

export const PROJECT_MEMBERSHIP_STATUSES = [
  "requested",
  "invited",
  "active",
  "left",
  "removed",
  "declined",
  "rejected",
] as const;
export type ProjectMembershipStatus =
  (typeof PROJECT_MEMBERSHIP_STATUSES)[number];

export const HACKATHON_STATUSES = [
  "draft",
  "upcoming",
  "registration_open",
  "in_progress",
  "judging",
  "results_published",
  "cancelled",
  "archived",
] as const;
export type HackathonStatus = (typeof HACKATHON_STATUSES)[number];

export const HACKATHON_TEAM_STATUSES = [
  "forming",
  "registered",
  "disqualified",
] as const;
export type HackathonTeamStatus = (typeof HACKATHON_TEAM_STATUSES)[number];

export const HACKATHON_MEMBER_ROLES = ["leader", "member"] as const;
export type HackathonMemberRole = (typeof HACKATHON_MEMBER_ROLES)[number];

export const HACKATHON_MEMBER_STATUSES = [
  "invited",
  "active",
  "left",
  "removed",
] as const;
export type HackathonMemberStatus = (typeof HACKATHON_MEMBER_STATUSES)[number];

export const HACKATHON_PROJECT_TYPES = [
  "hardware",
  "software",
  "hybrid",
] as const;
export type HackathonProjectType = (typeof HACKATHON_PROJECT_TYPES)[number];

export const ELIGIBILITY_TIERS = [
  "open",
  "college_only",
  "department_only",
  "members_only",
  "college",
] as const;
export type EligibilityTier = (typeof ELIGIBILITY_TIERS)[number];

export const CANONICAL_ELIGIBILITY_TIERS = [
  "open",
  "college_only",
  "department_only",
  "members_only",
] as const;
export type CanonicalEligibilityTier =
  (typeof CANONICAL_ELIGIBILITY_TIERS)[number];

export const HACKATHON_ELIGIBILITIES = [
  "open",
  "college_only",
  "department_only",
  "members_only",
  "college",
] as const;
export type HackathonEligibility = EligibilityTier;

export const PROBLEM_STATEMENTS_RELEASE_MODES = [
  "hidden",
  "scheduled",
  "published",
] as const;
export type ProblemStatementsReleaseMode =
  (typeof PROBLEM_STATEMENTS_RELEASE_MODES)[number];

export const ANNOUNCEMENT_TARGET_ROLES = [
  "all",
  "member",
  "core",
  "admin",
] as const;
export type AnnouncementTargetRole = (typeof ANNOUNCEMENT_TARGET_ROLES)[number];

export const NOTIFICATION_TYPES = [
  "announcement",
  "event_update",
  "registration",
  "attendance",
  "points",
  "project",
  "hackathon",
  "system",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const ERROR_CODES = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  RATE_LIMITED: "RATE_LIMITED",
  BAD_REQUEST: "BAD_REQUEST",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
