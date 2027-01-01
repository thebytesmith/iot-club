import type {
  EventContactInfoDto,
  EventSubmissionRequirementsDto,
  HackathonEligibility,
  HackathonFaqDto,
  HackathonPrizeItemDto,
  HackathonProblemStatementDto,
  HackathonScheduleSlotDto,
  ProblemStatementsReleaseMode,
} from "@iot-club/shared";

export interface HackathonFormPayload {
  title: string;
  slug?: string;
  eyebrowText?: string | null;
  description: string;
  venue: string;
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string;
  registrationClosesAt: string;
  submissionDeadline: string;
  minTeamSize?: number;
  maxTeamSize?: number;
  eligibility?: HackathonEligibility;
  eligibilityLabel?: string | null;
  eligibilityNote?: string | null;
  allowedColleges?: string[];
  allowedDepartments?: string[];
  rubric?: Array<{
    key: string;
    label: string;
    maxScore: number;
    weight: number;
  }>;
  requiresPayment: boolean;
  feeAmount?: number | null;
  upiId?: string | null;
  bankingName?: string | null;
  paymentInstructions?: string | null;
  confirmationLink?: string | null;
  confirmationLinkLabel?: string | null;
  tracks: string[];
  trackDescriptions?: Record<string, string> | null;
  schedule: HackathonScheduleSlotDto[];
  problemStatements: HackathonProblemStatementDto[];
  problemStatementsReleaseMode?: ProblemStatementsReleaseMode;
  problemStatementsReleaseAt?: string | null;
  faqs: HackathonFaqDto[];
  prizes?: string | HackathonPrizeItemDto[] | null;
  rulesUrl?: string | null;
  contactInfo?: EventContactInfoDto | null;
  postRegistrationMessage?: string | null;
  submissionRequirements?: EventSubmissionRequirementsDto | null;
  submissionOpenHoursBefore?: number | null;
  allowSubmissions?: boolean;
}

export type RubricItem = {
  key: string;
  label: string;
  maxScore: number;
  weight: number;
};

export const DEFAULT_RUBRIC: RubricItem[] = [
  { key: "engineering", label: "Engineering Quality", maxScore: 10, weight: 2 },
  { key: "innovation", label: "Innovation", maxScore: 10, weight: 1 },
];

export function toHackathonSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function formatPrizesValue(
  prizes: string | HackathonPrizeItemDto[] | undefined,
): string {
  if (!prizes) return "";
  if (typeof prizes === "string") return prizes;
  return prizes.map((p) => `${p.place}: ${p.reward}`).join("\n");
}
