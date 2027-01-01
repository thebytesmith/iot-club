import { z } from "zod";
import {
  ELIGIBILITY_TIERS,
  EVENT_MODES,
  EVENT_STATUSES,
  EVENT_TYPES,
} from "../enums.js";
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
} from "./common.js";
import { validateEligibilityDefaults } from "../eligibility.js";
import { validatePaymentConfig } from "./payment.js";
import {
  eventAgendaItemSchema,
  eventContactInfoSchema,
  eventFaqItemSchema,
  eventMentorSchema,
  eventProblemStatementSchema,
  eventRegistrationFieldSchema,
  eventSponsorSchema,
  eventSubmissionRequirementsSchema,
  instructorSchema,
  tagsSchema,
  validateRegistrationFields,
} from "./events-subschemas.js";

export * from "./events-subschemas.js";
export * from "./events-registration.js";
export * from "./events-dto.js";

const slugSchema = z.preprocess(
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

const eventBaseSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    slug: slugSchema,
    shortSummary: z.string().trim().max(280).optional(),
    description: z.string().trim().min(10).max(5000),
    type: z.enum(EVENT_TYPES),
    mode: z.enum(EVENT_MODES),
    venue: z.string().trim().min(2, "Venue is required").max(240),
    meetingUrl: httpsUrlSchema.optional(),
    startsAt: isoDateSchema,
    endsAt: isoDateSchema,
    registrationOpensAt: isoDateSchema,
    registrationClosesAt: isoDateSchema,
    cancellationDeadline: isoDateSchema.optional(),
    capacity: z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .nullable()
      .default(null),
    waitlistEnabled: z.boolean().default(false),
    waitlistCapacity: z.coerce
      .number()
      .int()
      .min(1)
      .max(5000)
      .nullable()
      .optional(),
    eligibility: z.enum(ELIGIBILITY_TIERS).default("open"),
    eligibilityLabel: optionalEligibilityLabelCreateSchema,
    eligibilityNote: optionalEligibilityNoteCreateSchema,
    allowedColleges: allowedCollegesSchema.optional(),
    allowedDepartments: allowedDepartmentsSchema.optional(),
    attendancePoints: z.coerce.number().int().min(0).max(500).default(0),
    isPublic: z.boolean().default(true),
    coOrganizers: z.array(objectIdSchema).max(20).default([]),
    requiresPayment: z.boolean().default(false),
    feeAmount: z.coerce
      .number()
      .positive("Fee amount must be positive")
      .max(1_000_000)
      .nullable()
      .optional(),
    upiId: z.string().trim().min(3).max(120).nullable().optional(),
    bankingName: z.string().trim().min(2).max(120).nullable().optional(),
    paymentInstructions: z.string().trim().max(500).nullable().optional(),
    instructor: instructorSchema.optional(),
    prerequisites: z.string().trim().max(500).optional(),
    toolsRequired: z.string().trim().max(500).optional(),
    resourcesUrl: httpsUrlSchema.optional(),
    certificateAvailable: z.boolean().default(false),
    minTeamSize: z.coerce.number().int().min(1).max(20).optional(),
    maxTeamSize: z.coerce.number().int().min(1).max(20).optional(),
    submissionDeadline: isoDateSchema.optional(),
    tracks: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
    prizes: z.string().trim().max(1000).optional(),
    judgingRubric: z.string().trim().max(1500).optional(),
    rulesUrl: httpsUrlSchema.optional(),
    contactInfo: eventContactInfoSchema.optional(),
    communityGroupUrl: httpsUrlSchema.optional(),
    confirmationLink: optionalConfirmationLinkCreateSchema,
    confirmationLinkLabel: optionalConfirmationLinkLabelCreateSchema,
    postRegistrationMessage: z.string().trim().max(500).optional(),
    agenda: z.array(eventAgendaItemSchema).max(50).default([]),
    faqs: z.array(eventFaqItemSchema).max(30).default([]),
    tags: tagsSchema.default([]),
    venueMapUrl: httpsUrlSchema.optional(),
    feedbackFormUrl: httpsUrlSchema.optional(),
    registrationFields: z
      .array(eventRegistrationFieldSchema)
      .max(25)
      .default([]),
    hardwareProvided: z.string().trim().max(500).optional(),
    certificateCriteria: z.string().trim().max(500).optional(),
    mentors: z.array(eventMentorSchema).max(30).default([]),
    sponsors: z.array(eventSponsorSchema).max(30).default([]),
    problemStatements: z.array(eventProblemStatementSchema).max(30).default([]),
    submissionRequirements: eventSubmissionRequirementsSchema.optional(),
  })
  .strict();

export const createEventSchema = eventBaseSchema.superRefine((data, ctx) => {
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
      path: ["registrationClosesAt"],
    });
  }
  if (data.registrationOpensAt > data.startsAt) {
    ctx.addIssue({
      code: "custom",
      message: "registrationOpensAt must be on or before startsAt",
      path: ["registrationOpensAt"],
    });
  }
  validateRegistrationFields(data.registrationFields, ctx);
  if (data.registrationClosesAt > data.endsAt) {
    ctx.addIssue({
      code: "custom",
      message: "registrationClosesAt must be on or before endsAt",
      path: ["registrationClosesAt"],
    });
  }
  if (data.cancellationDeadline && data.cancellationDeadline > data.endsAt) {
    ctx.addIssue({
      code: "custom",
      message: "cancellationDeadline must be on or before endsAt",
      path: ["cancellationDeadline"],
    });
  }
  if (
    data.minTeamSize != null &&
    data.maxTeamSize != null &&
    data.minTeamSize > data.maxTeamSize
  ) {
    ctx.addIssue({
      code: "custom",
      message: "maxTeamSize must be greater than or equal to minTeamSize",
      path: ["maxTeamSize"],
    });
  }
  validatePaymentConfig(data, ctx);
  validateEligibilityDefaults(data, ctx);
});

export const updateEventSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    slug: slugSchema,
    shortSummary: z.string().trim().max(280).nullable().optional(),
    description: z.string().trim().min(10).max(5000).optional(),
    type: z.enum(EVENT_TYPES).optional(),
    mode: z.enum(EVENT_MODES).optional(),
    venue: z.string().trim().min(2, "Venue is required").max(240).optional(),
    meetingUrl: httpsUrlSchema.nullable().optional(),
    startsAt: isoDateSchema.optional(),
    endsAt: isoDateSchema.optional(),
    registrationOpensAt: isoDateSchema.optional(),
    registrationClosesAt: isoDateSchema.optional(),
    cancellationDeadline: isoDateSchema.nullable().optional(),
    capacity: z.coerce.number().int().min(1).max(10000).nullable().optional(),
    forceCapacityReduction: z.boolean().optional(),
    waitlistEnabled: z.boolean().optional(),
    waitlistCapacity: z.coerce
      .number()
      .int()
      .min(1)
      .max(5000)
      .nullable()
      .optional(),
    eligibility: z.enum(ELIGIBILITY_TIERS).nullable().optional(),
    eligibilityLabel: optionalEligibilityLabelUpdateSchema,
    eligibilityNote: optionalEligibilityNoteUpdateSchema,
    allowedColleges: allowedCollegesSchema.nullable().optional(),
    allowedDepartments: allowedDepartmentsSchema.nullable().optional(),
    attendancePoints: z.coerce.number().int().min(0).max(500).optional(),
    isPublic: z.boolean().optional(),
    coOrganizers: z.array(objectIdSchema).max(20).optional(),
    requiresPayment: z.boolean().optional(),
    feeAmount: z.coerce
      .number()
      .positive("Fee amount must be positive")
      .max(1_000_000)
      .nullable()
      .optional(),
    upiId: z.string().trim().min(3).max(120).nullable().optional(),
    bankingName: z.string().trim().min(2).max(120).nullable().optional(),
    paymentInstructions: z.string().trim().max(500).nullable().optional(),
    instructor: instructorSchema.nullable().optional(),
    prerequisites: z.string().trim().max(500).nullable().optional(),
    toolsRequired: z.string().trim().max(500).nullable().optional(),
    resourcesUrl: httpsUrlSchema.nullable().optional(),
    certificateAvailable: z.boolean().optional(),
    minTeamSize: z.coerce.number().int().min(1).max(20).nullable().optional(),
    maxTeamSize: z.coerce.number().int().min(1).max(20).nullable().optional(),
    submissionDeadline: isoDateSchema.nullable().optional(),
    tracks: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    prizes: z.string().trim().max(1000).nullable().optional(),
    judgingRubric: z.string().trim().max(1500).nullable().optional(),
    rulesUrl: httpsUrlSchema.nullable().optional(),
    contactInfo: eventContactInfoSchema.nullable().optional(),
    communityGroupUrl: httpsUrlSchema.nullable().optional(),
    confirmationLink: optionalConfirmationLinkUpdateSchema,
    confirmationLinkLabel: optionalConfirmationLinkLabelUpdateSchema,
    postRegistrationMessage: z.string().trim().max(500).nullable().optional(),
    agenda: z.array(eventAgendaItemSchema).max(50).optional(),
    faqs: z.array(eventFaqItemSchema).max(30).optional(),
    tags: tagsSchema.optional(),
    venueMapUrl: httpsUrlSchema.nullable().optional(),
    feedbackFormUrl: httpsUrlSchema.nullable().optional(),
    registrationFields: z
      .array(eventRegistrationFieldSchema)
      .max(25)
      .optional(),
    hardwareProvided: z.string().trim().max(500).nullable().optional(),
    certificateCriteria: z.string().trim().max(500).nullable().optional(),
    mentors: z.array(eventMentorSchema).max(30).optional(),
    sponsors: z.array(eventSponsorSchema).max(30).optional(),
    problemStatements: z.array(eventProblemStatementSchema).max(30).optional(),
    submissionRequirements: eventSubmissionRequirementsSchema
      .nullable()
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.startsAt && data.endsAt && data.startsAt >= data.endsAt) {
      ctx.addIssue({
        code: "custom",
        message: "startsAt must be before endsAt",
        path: ["endsAt"],
      });
    }
    if (
      data.registrationOpensAt &&
      data.registrationClosesAt &&
      data.registrationOpensAt >= data.registrationClosesAt
    ) {
      ctx.addIssue({
        code: "custom",
        message: "registrationOpensAt must be before registrationClosesAt",
        path: ["registrationClosesAt"],
      });
    }
    if (
      data.registrationOpensAt &&
      data.startsAt &&
      data.registrationOpensAt > data.startsAt
    ) {
      ctx.addIssue({
        code: "custom",
        message: "registrationOpensAt must be on or before startsAt",
        path: ["registrationOpensAt"],
      });
    }
    if (
      data.registrationClosesAt &&
      data.endsAt &&
      data.registrationClosesAt > data.endsAt
    ) {
      ctx.addIssue({
        code: "custom",
        message: "registrationClosesAt must be on or before endsAt",
        path: ["registrationClosesAt"],
      });
    }
    if (
      data.cancellationDeadline &&
      data.endsAt &&
      data.cancellationDeadline > data.endsAt
    ) {
      ctx.addIssue({
        code: "custom",
        message: "cancellationDeadline must be on or before endsAt",
        path: ["cancellationDeadline"],
      });
    }
    if (
      data.minTeamSize != null &&
      data.maxTeamSize != null &&
      data.minTeamSize > data.maxTeamSize
    ) {
      ctx.addIssue({
        code: "custom",
        message: "maxTeamSize must be greater than or equal to minTeamSize",
        path: ["maxTeamSize"],
      });
    }
    if (data.requiresPayment === true) {
      validatePaymentConfig(data, ctx);
    }
    if (data.eligibility !== undefined) {
      validateEligibilityDefaults(data, ctx);
    }
    validateRegistrationFields(data.registrationFields, ctx);
  });

export const transitionEventStatusSchema = z
  .object({
    status: z.enum(EVENT_STATUSES),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const eventListQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    type: z.enum(EVENT_TYPES).optional(),
    status: z.enum(EVENT_STATUSES).optional(),
    tag: z.string().trim().max(40).optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    search: z.string().trim().max(120).optional(),
  })
  .strict();
