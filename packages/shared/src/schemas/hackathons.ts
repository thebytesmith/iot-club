import { z } from "zod";
import {
  ELIGIBILITY_TIERS,
  HACKATHON_PROJECT_TYPES,
  HACKATHON_STATUSES,
  PROBLEM_STATEMENTS_RELEASE_MODES,
  type HACKATHON_MEMBER_ROLES,
  type HACKATHON_MEMBER_STATUSES,
  type HACKATHON_TEAM_STATUSES,
  type HackathonEligibility,
  type HackathonProjectType,
  type PaymentStatus,
  type ProblemStatementsReleaseMode,
} from "../enums.js";
import { validateEligibilityDefaults } from "../eligibility.js";
import {
  allowedCollegesSchema,
  allowedDepartmentsSchema,
  httpsUrlSchema,
  isoDateSchema,
  objectIdSchema,
  optionalConfirmationLinkCreateSchema,
  optionalConfirmationLinkLabelCreateSchema,
  optionalConfirmationLinkLabelUpdateSchema,
  optionalConfirmationLinkUpdateSchema,
  optionalEligibilityLabelCreateSchema,
  optionalEligibilityLabelUpdateSchema,
  optionalEligibilityNoteCreateSchema,
  optionalEligibilityNoteUpdateSchema,
  type MediaAssetDto,
} from "./common.js";
import {
  eventContactInfoSchema,
  eventSubmissionRequirementsSchema,
  type EventContactInfoDto,
  type EventSubmissionRequirementsDto,
} from "./events.js";
import type { SubmissionWindowMeta } from "../utils/submission-window.js";
import {
  optionalUpiReferenceSchema,
  paymentConfigShape,
  validatePaymentConfig,
} from "./payment.js";

export const rubricCriterionSchema = z
  .object({
    key: z.string().trim().min(1).max(40),
    label: z.string().trim().min(2).max(100),
    maxScore: z.coerce.number().int().min(1).max(100),
    weight: z.coerce.number().min(0.01).max(100),
  })
  .strict();

export const hackathonPrizeItemSchema = z
  .object({
    place: z.string().trim().min(1).max(80),
    reward: z.string().trim().min(1).max(200),
  })
  .strict();

export type HackathonPrizeItemDto = z.infer<typeof hackathonPrizeItemSchema>;

export const hackathonPrizesSchema = z.union([
  z.string().trim().max(1000),
  z.array(hackathonPrizeItemSchema).max(20),
]);

export const hackathonScheduleSlotSchema = z
  .object({
    time: z.string().trim().min(1).max(60),
    title: z.string().trim().min(1).max(160),
    detail: z.string().trim().min(1).max(500),
  })
  .strict();

export type HackathonScheduleSlotDto = z.infer<
  typeof hackathonScheduleSlotSchema
>;

export const hackathonFaqSchema = z
  .object({
    question: z.string().trim().min(3).max(240),
    answer: z.string().trim().min(3).max(2000),
  })
  .strict();

export type HackathonFaqDto = z.infer<typeof hackathonFaqSchema>;

export const hackathonProblemStatementSchema = z
  .object({
    id: z.string().trim().min(1).max(60).optional(),
    code: z.string().trim().min(1).max(40).optional(),
    track: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(160),
    summary: z.string().trim().min(1).max(600).optional(),
    description: z.string().trim().max(2000).optional(),
    details: z.string().trim().max(4000).optional(),
    briefUrl: httpsUrlSchema.optional(),
  })
  .strict()
  .refine(
    (val) =>
      Boolean(
        (val.summary && val.summary.trim().length > 0) ||
          (val.description && val.description.trim().length > 0),
      ),
    {
      error: "Either summary or description is required",
      path: ["summary"],
    },
  );

export interface HackathonProblemStatementDto {
  id?: string | undefined;
  code?: string | undefined;
  track: string;
  title: string;
  summary?: string | undefined;
  description: string;
  details?: string | undefined;
  briefUrl?: string | undefined;
}

const trackDescriptionsSchema = z.record(
  z.string().trim().min(1).max(80),
  z.string().trim().min(1).max(500),
);

const hackathonTracksSchema = z
  .array(z.string().trim().min(1).max(80))
  .max(20)
  .transform((items) =>
    Array.from(new Set(items.map((item) => item.trim()).filter(Boolean))),
  );

const optionalProblemStatementsReleaseAtSchema = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? null : val),
  isoDateSchema.nullable().optional(),
);

const optionalSubmissionOpenHoursBeforeSchema = z.preprocess(
  (val) => (val === "" || val === null || val === undefined ? null : val),
  z.coerce.number().min(0).max(720).nullable().optional(),
);

const hackathonSlugSchema = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
  z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must contain lowercase letters, numbers, and hyphens",
    )
    .min(3)
    .max(120)
    .optional(),
);

export const createHackathonSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    slug: hackathonSlugSchema,
    eyebrowText: z.string().trim().max(120).optional(),
    description: z.string().trim().min(10).max(6000),
    venue: z.string().trim().min(2, "Venue is required").max(240),
    startsAt: isoDateSchema,
    endsAt: isoDateSchema,
    registrationOpensAt: isoDateSchema,
    registrationClosesAt: isoDateSchema,
    submissionDeadline: isoDateSchema,
    minTeamSize: z.coerce.number().int().min(1).max(10).default(1),
    maxTeamSize: z.coerce.number().int().min(1).max(10).default(4),
    eligibility: z.enum(ELIGIBILITY_TIERS).default("open"),
    eligibilityLabel: optionalEligibilityLabelCreateSchema,
    eligibilityNote: optionalEligibilityNoteCreateSchema,
    allowedColleges: allowedCollegesSchema.optional(),
    allowedDepartments: allowedDepartmentsSchema.optional(),
    rubric: z.array(rubricCriterionSchema).min(1).max(10),
    ...paymentConfigShape,
    tracks: hackathonTracksSchema.default([]),
    trackDescriptions: trackDescriptionsSchema.optional(),
    schedule: z.array(hackathonScheduleSlotSchema).max(30).default([]),
    problemStatements: z
      .array(hackathonProblemStatementSchema)
      .max(30)
      .default([]),
    problemStatementsReleaseMode: z
      .enum(PROBLEM_STATEMENTS_RELEASE_MODES)
      .default("scheduled"),
    problemStatementsReleaseAt: optionalProblemStatementsReleaseAtSchema,
    faqs: z.array(hackathonFaqSchema).max(30).default([]),
    prizes: hackathonPrizesSchema.optional(),
    rulesUrl: httpsUrlSchema.optional(),
    contactInfo: eventContactInfoSchema.optional(),
    confirmationLink: optionalConfirmationLinkCreateSchema,
    confirmationLinkLabel: optionalConfirmationLinkLabelCreateSchema,
    postRegistrationMessage: z.string().trim().max(500).optional(),
    submissionRequirements: eventSubmissionRequirementsSchema.optional(),
    submissionOpenHoursBefore: optionalSubmissionOpenHoursBeforeSchema,
    allowSubmissions: z.boolean().default(true),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.minTeamSize > data.maxTeamSize) {
      ctx.addIssue({
        code: "custom",
        message: "minTeamSize cannot exceed maxTeamSize",
        path: ["minTeamSize"],
      });
    }
    if (data.startsAt >= data.endsAt) {
      ctx.addIssue({
        code: "custom",
        message: "startsAt must be before endsAt",
        path: ["endsAt"],
      });
    }
    if (data.registrationOpensAt >= data.registrationClosesAt) {
      ctx.addIssue({
        code: "custom",
        message: "registrationOpensAt must be before registrationClosesAt",
        path: ["registrationOpensAt"],
      });
    }
    if (data.registrationClosesAt > data.endsAt) {
      ctx.addIssue({
        code: "custom",
        message: "registrationClosesAt cannot be after endsAt",
        path: ["registrationClosesAt"],
      });
    }
    if (data.submissionDeadline > data.endsAt) {
      ctx.addIssue({
        code: "custom",
        message: "submissionDeadline cannot be after endsAt",
        path: ["submissionDeadline"],
      });
    }
    if (data.registrationClosesAt > data.submissionDeadline) {
      ctx.addIssue({
        code: "custom",
        message: "registrationClosesAt cannot be after submissionDeadline",
        path: ["registrationClosesAt"],
      });
    }
    validatePaymentConfig(data, ctx);
    validateEligibilityDefaults(data, ctx);
  });

export const transitionHackathonStatusSchema = z
  .object({
    status: z.enum(HACKATHON_STATUSES),
  })
  .strict();

export const updateHackathonSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    slug: hackathonSlugSchema,
    eyebrowText: z.string().trim().max(120).nullable().optional(),
    description: z.string().trim().min(10).max(6000).optional(),
    venue: z.string().trim().min(2, "Venue is required").max(240).optional(),
    startsAt: isoDateSchema.optional(),
    endsAt: isoDateSchema.optional(),
    registrationOpensAt: isoDateSchema.optional(),
    registrationClosesAt: isoDateSchema.optional(),
    submissionDeadline: isoDateSchema.optional(),
    minTeamSize: z.coerce.number().int().min(1).max(10).optional(),
    maxTeamSize: z.coerce.number().int().min(1).max(10).optional(),
    eligibility: z.enum(ELIGIBILITY_TIERS).optional(),
    eligibilityLabel: optionalEligibilityLabelUpdateSchema,
    eligibilityNote: optionalEligibilityNoteUpdateSchema,
    allowedColleges: allowedCollegesSchema.nullable().optional(),
    allowedDepartments: allowedDepartmentsSchema.nullable().optional(),
    rubric: z.array(rubricCriterionSchema).min(1).max(10).optional(),
    requiresPayment: z.boolean().optional(),
    feeAmount: paymentConfigShape.feeAmount,
    upiId: paymentConfigShape.upiId,
    bankingName: paymentConfigShape.bankingName,
    paymentQrUrl: paymentConfigShape.paymentQrUrl,
    paymentInstructions: paymentConfigShape.paymentInstructions,
    tracks: hackathonTracksSchema.optional(),
    trackDescriptions: trackDescriptionsSchema.nullable().optional(),
    schedule: z.array(hackathonScheduleSlotSchema).max(30).optional(),
    problemStatements: z
      .array(hackathonProblemStatementSchema)
      .max(30)
      .optional(),
    problemStatementsReleaseMode: z
      .enum(PROBLEM_STATEMENTS_RELEASE_MODES)
      .optional(),
    problemStatementsReleaseAt: optionalProblemStatementsReleaseAtSchema,
    faqs: z.array(hackathonFaqSchema).max(30).optional(),
    prizes: hackathonPrizesSchema.nullable().optional(),
    rulesUrl: httpsUrlSchema.nullable().optional(),
    contactInfo: eventContactInfoSchema.nullable().optional(),
    confirmationLink: optionalConfirmationLinkUpdateSchema,
    confirmationLinkLabel: optionalConfirmationLinkLabelUpdateSchema,
    postRegistrationMessage: z.string().trim().max(500).nullable().optional(),
    submissionRequirements: eventSubmissionRequirementsSchema
      .nullable()
      .optional(),
    submissionOpenHoursBefore: optionalSubmissionOpenHoursBeforeSchema,
    allowSubmissions: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.requiresPayment) {
      validatePaymentConfig(data, ctx);
    }
    if (data.eligibility !== undefined) {
      validateEligibilityDefaults(data, ctx);
    }
  });

export function normalizeIndianMobilePhone(raw: string): string {
  const digits = raw.replace(/[\s()-]/g, "");
  if (digits.startsWith("+91") && digits.length === 13) {
    return digits.slice(3);
  }
  if (digits.startsWith("91") && digits.length === 12) {
    return digits.slice(2);
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return digits.slice(1);
  }
  return digits;
}

export const hackathonMemberPhoneSchema = z
  .string()
  .trim()
  .transform(normalizeIndianMobilePhone)
  .refine((val) => /^\d{10}$/.test(val), {
    error: "Phone number must be a valid 10-digit mobile number",
  });

const optionalEnrollmentSchema = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
  z.string().trim().toUpperCase().min(3).max(32).optional(),
);

const optionalTrimmedString = (maxLen: number) =>
  z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
    z.string().trim().max(maxLen).optional(),
  );

const optionalYearSchema = z.preprocess(
  (val) => (val === "" || val === null || val === undefined ? undefined : val),
  z.coerce.number().int().min(1).max(6).optional(),
);

const hackathonMemberBaseShape = {
  fullName: z.string().trim().min(2).max(120),
  enrollmentNumber: optionalEnrollmentSchema,
  phone: hackathonMemberPhoneSchema,
  college: optionalTrimmedString(160),
  department: optionalTrimmedString(100),
  branch: optionalTrimmedString(100),
  year: optionalYearSchema,
};

export const hackathonLeaderInputSchema = z
  .object({
    ...hackathonMemberBaseShape,
    email: z.email().trim().toLowerCase().max(254).optional(),
  })
  .strict();

export type HackathonLeaderInput = z.infer<typeof hackathonLeaderInputSchema>;

export const hackathonTeammateSchema = z
  .object({
    ...hackathonMemberBaseShape,
    email: z.email().trim().toLowerCase().max(254),
  })
  .strict();

export type HackathonTeammateInput = z.infer<typeof hackathonTeammateSchema>;

export const createHackathonTeamSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    track: z.string().trim().min(1).max(80),
    projectType: z.enum(HACKATHON_PROJECT_TYPES).optional(),
    needsPowerSocket: z.boolean().default(false),
    leader: hackathonLeaderInputSchema,
    roster: z.array(hackathonTeammateSchema).max(19).default([]),
  })
  .strict();

export const updateHackathonTeamSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    track: z.string().trim().min(1).max(80).optional(),
    projectType: z.enum(HACKATHON_PROJECT_TYPES).nullable().optional(),
    needsPowerSocket: z.boolean().optional(),
    leader: hackathonLeaderInputSchema.optional(),
    roster: z.array(hackathonTeammateSchema).max(19).optional(),
  })
  .strict();

export const checkInHackathonMemberSchema = z
  .object({
    checkedIn: z.boolean(),
  })
  .strict();

export const registerHackathonTeamSchema = z
  .object({
    utrNumber: optionalUpiReferenceSchema,
    nonRefundableAccepted: z.boolean().optional(),
    eligibilityConfirmed: z.boolean().optional(),
  })
  .strict();

export const resubmitHackathonPaymentSchema = z
  .object({
    utrNumber: optionalUpiReferenceSchema,
  })
  .strict();

export const hackathonPaymentsQuerySchema = z
  .object({
    status: z
      .enum([
        "all",
        "awaiting_screenshot",
        "pending_verification",
        "confirmed",
        "rejected",
        "flagged_hold",
      ])
      .default("all"),
    q: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(25).default(20),
  })
  .strict();

export const upsertSubmissionSchema = z
  .object({
    projectTitle: z.string().trim().min(3).max(160),
    summary: z.string().trim().min(10).max(3000),
    repositoryUrl: httpsUrlSchema.optional(),
    demoUrl: httpsUrlSchema.optional(),
    pitchDeckUrl: httpsUrlSchema.optional(),
    videoUrl: httpsUrlSchema.optional(),
    submitFinal: z.boolean().default(false),
  })
  .strict();

export const assignJudgeSchema = z
  .object({
    userId: objectIdSchema,
    assignedTracks: z
      .array(z.string().trim().min(1).max(80))
      .max(20)
      .default([])
      .transform((items) =>
        Array.from(new Set(items.map((item) => item.trim()).filter(Boolean))),
      ),
  })
  .strict();

export const submitEvaluationSchema = z
  .object({
    scores: z.record(
      z.string().trim().min(1),
      z.coerce.number().min(0).max(100),
    ),
    feedback: z.string().trim().max(2000).optional(),
    isFinal: z.boolean().default(true),
  })
  .strict();

export interface HackathonDto {
  id: string;
  title: string;
  slug: string;
  eyebrowText?: string;
  description: string;
  venue: string;
  status: (typeof HACKATHON_STATUSES)[number];
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string;
  registrationClosesAt: string;
  submissionDeadline: string;
  minTeamSize: number;
  maxTeamSize: number;
  eligibility: HackathonEligibility;
  eligibilityLabel?: string;
  eligibilityNote?: string;
  allowedColleges?: string[];
  allowedDepartments?: string[];
  rubric: Array<{
    key: string;
    label: string;
    maxScore: number;
    weight: number;
  }>;
  requiresPayment: boolean;
  feeAmount?: number;
  upiId?: string;
  bankingName?: string;
  paymentQrUrl?: string;
  paymentInstructions?: string;
  tracks?: string[];
  trackDescriptions?: Record<string, string>;
  schedule?: HackathonScheduleSlotDto[];
  problemStatements?: HackathonProblemStatementDto[];
  problemStatementsReleaseMode?: ProblemStatementsReleaseMode;
  problemStatementsReleaseAt?: string | null;
  problemStatementsMeta?: {
    isReleased: boolean;
    releaseMode: ProblemStatementsReleaseMode;
    releaseAt: string | null;
    isDefault48h: boolean;
  };
  faqs?: HackathonFaqDto[];
  prizes?: string | HackathonPrizeItemDto[];
  rulesUrl?: string;
  contactInfo?: EventContactInfoDto;
  confirmationLink?: string;
  confirmationLinkLabel?: string;
  postRegistrationMessage?: string;
  submissionRequirements?: EventSubmissionRequirementsDto;
  submissionOpenHoursBefore?: number | null;
  allowSubmissions?: boolean;
  submissionWindowMeta?: SubmissionWindowMeta;
  banner?: MediaAssetDto | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface HackathonTeamRosterEntryDto {
  id: string;
  role: (typeof HACKATHON_MEMBER_ROLES)[number];
  fullName: string;
  enrollmentNumber?: string;
  email?: string;
  phone?: string;
  college?: string;
  department?: string;
  branch?: string;
  year?: number;
  checkedIn: boolean;
  checkedInAt?: string;
  isLegacyAccountMember?: boolean;
}

export interface HackathonTeamDto {
  id: string;
  hackathonId: string;
  hackathonTitle?: string;
  hackathonSlug?: string;
  hackathonStatus?: (typeof HACKATHON_STATUSES)[number];
  registrationClosesAt?: string;
  submissionDeadline?: string;
  hasSubmitted?: boolean;
  requiresPayment?: boolean;
  feeAmount?: number;
  name: string;
  track: string;
  projectType?: HackathonProjectType;
  needsPowerSocket: boolean;
  status: (typeof HACKATHON_TEAM_STATUSES)[number];
  createdBy: string;
  leader?: {
    id: string;
    fullName: string;
    email?: string;
    enrollmentNumber?: string;
  };
  memberCount: number;
  utrNumber?: string;
  paymentScreenshotUrl?: string;
  paymentStatus?: PaymentStatus;
  rejectionReason?: string;
  adminNote?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  statusEmailsSent?: PaymentStatus[];
  roster: HackathonTeamRosterEntryDto[];
  members: Array<{
    id: string;
    userId: string;
    role: (typeof HACKATHON_MEMBER_ROLES)[number];
    status: (typeof HACKATHON_MEMBER_STATUSES)[number];
    checkedIn?: boolean;
    checkedInAt?: string;
    user?: {
      id: string;
      fullName: string;
      email: string;
    };
  }>;
  createdAt: string;
  updatedAt?: string;
}

export interface HackathonPaymentsQueueDto {
  items: HackathonTeamDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  duplicateUtrs: string[];
}

export interface HackathonSubmissionDto {
  id: string;
  hackathonId: string;
  teamId: string;
  teamName?: string;
  projectTitle: string;
  summary: string;
  repositoryUrl?: string;
  demoUrl?: string;
  pitchDeckUrl?: string;
  videoUrl?: string;
  submittedAt?: string;
  isDraft: boolean;
  averageScore?: number | null;
  evaluationCount?: number;
  updatedAt: string;
}
