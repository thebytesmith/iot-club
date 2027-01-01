import { z } from "zod";
import type {
  EVENT_MODES,
  EVENT_STATUSES} from "../enums.js";
import {
  type ATTENDANCE_STATUSES,
  type PaymentStatus,
  type REGISTRATION_STATUSES,
} from "../enums.js";
import { passwordSchema } from "./auth.js";
import { objectIdSchema } from "./common.js";
import { optionalUpiReferenceSchema } from "./payment.js";

export const customAnswersSchema = z.record(
  z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      "Answer key must contain only letters, numbers, underscores, and hyphens",
    ),
  z.union([z.string().trim().max(500), z.boolean()]),
);

export const registerForEventSchema = z
  .object({
    utrNumber: optionalUpiReferenceSchema,
    nonRefundableAccepted: z.boolean().optional(),
    eligibilityConfirmed: z.boolean().optional(),
    college: z.string().trim().max(160).optional().or(z.literal("")),
    department: z.string().trim().max(100).optional().or(z.literal("")),
    branch: z.string().trim().max(100).optional().or(z.literal("")),
    year: z.coerce.number().int().min(1).max(6).optional(),
    enrollmentNumber: z
      .string()
      .trim()
      .toUpperCase()
      .max(40)
      .optional()
      .or(z.literal("")),
    phone: z.string().trim().max(24).optional().or(z.literal("")),
    customAnswers: customAnswersSchema.optional(),
  })
  .strict();

export const cancelRegistrationSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const PARTICIPATION_MODES = ["solo", "team"] as const;
export type ParticipationMode = (typeof PARTICIPATION_MODES)[number];

export const participateInEventSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional().or(z.literal("")),
    email: z.email().trim().toLowerCase().max(254).optional().or(z.literal("")),
    password: passwordSchema.optional(),
    phone: z.string().trim().max(24).optional().or(z.literal("")),
    organization: z.string().trim().max(120).optional().or(z.literal("")),
    college: z.string().trim().max(160).optional().or(z.literal("")),
    department: z.string().trim().max(100).optional().or(z.literal("")),
    branch: z.string().trim().max(100).optional().or(z.literal("")),
    year: z.coerce.number().int().min(1).max(6).optional(),
    enrollmentNumber: z
      .string()
      .trim()
      .toUpperCase()
      .max(40)
      .optional()
      .or(z.literal("")),
    participationMode: z.enum(PARTICIPATION_MODES).optional(),
    teamName: z.string().trim().max(80).optional().or(z.literal("")),
    projectIdea: z.string().trim().max(500).optional().or(z.literal("")),
    notes: z.string().trim().max(500).optional().or(z.literal("")),
    utrNumber: optionalUpiReferenceSchema,
    nonRefundableAccepted: z.boolean().optional(),
    eligibilityConfirmed: z.boolean().optional(),
    customAnswers: customAnswersSchema.optional(),
  })
  .strict();

export interface EventParticipationDetailsDto {
  phone?: string;
  organization?: string;
  college?: string;
  department?: string;
  branch?: string;
  year?: number;
  enrollmentNumber?: string;
  participationMode?: ParticipationMode;
  teamName?: string;
  projectIdea?: string;
  notes?: string;
}

export const markAttendanceSchema = z
  .object({
    userId: objectIdSchema,
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const revokeAttendanceSchema = z
  .object({
    userId: objectIdSchema,
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const walkInAttendanceSchema = z
  .object({
    userId: objectIdSchema,
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const qrCheckInSchema = z
  .object({
    qrToken: z.string().trim().min(16).max(512),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export interface EventRegistrationDto {
  id: string;
  eventId: string;
  userId: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    enrollmentNumber?: string;
  };
  event?: {
    id: string;
    title: string;
    slug: string;
    startsAt: string;
    endsAt: string;
    status: (typeof EVENT_STATUSES)[number];
    mode: (typeof EVENT_MODES)[number];
    venue: string;
  };
  status: (typeof REGISTRATION_STATUSES)[number];
  isWalkIn: boolean;
  utrNumber?: string;
  paymentScreenshotUrl?: string;
  paymentStatus: PaymentStatus;
  rejectionReason?: string;
  adminNote?: string;
  verifiedAt?: string;
  verifiedBy?: string;
  statusEmailsSent?: PaymentStatus[];
  confirmationEmailSentAt?: string;
  participationDetails?: EventParticipationDetailsDto;
  customAnswers?: Record<string, string | boolean>;
  cancelledAt?: string;
  cancellationReason?: string;
  qrTokenUsedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceDto {
  id: string;
  registrationId: string;
  eventId: string;
  userId: string;
  status: (typeof ATTENDANCE_STATUSES)[number];
  markedBy: string;
  markedAt: string;
  revokedBy?: string;
  revokedAt?: string;
  revokeReason?: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    enrollmentNumber?: string;
  };
  event?: {
    id: string;
    title: string;
    startsAt: string;
    endsAt: string;
    status: (typeof EVENT_STATUSES)[number];
  };
}
