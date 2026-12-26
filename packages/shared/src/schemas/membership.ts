import { z } from "zod";
import { ENROLLMENT_NUMBER_REGEX } from "../utils/academic-year.js";
import { objectIdSchema } from "./common.js";

export const MEMBERSHIP_APPLICATION_STATUSES = [
  "pending",
  "approved",
  "rejected",
] as const;
export type MembershipApplicationStatus =
  (typeof MEMBERSHIP_APPLICATION_STATUSES)[number];

export const WHITELIST_SOURCES = ["application", "manual"] as const;
export type WhitelistSource = (typeof WHITELIST_SOURCES)[number];

export const createMembershipApplicationSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email: z.email().trim().toLowerCase().max(254),
    enrollmentNumber: z
      .string()
      .trim()
      .toUpperCase()
      .regex(
        ENROLLMENT_NUMBER_REGEX,
        "Enrollment number is required in format DE2502030",
      ),
    department: z.string().trim().max(120).optional().or(z.literal("")),
    yearOfStudy: z.coerce
      .number()
      .int("Year of study must be a whole number")
      .min(1, "Year of study must be between 1 and 5")
      .max(5, "Year of study must be between 1 and 5"),
    interestCategory: z.string().trim().min(2).max(60),
    interestSubCategory: z.string().trim().min(2).max(120),
    statement: z.string().trim().max(1000).optional().or(z.literal("")),
    agreedToGuidelines: z.literal(true, {
      error: "Please agree to the lab safety & shared equipment guidelines",
    }),
  })
  .strict();

export const reviewMembershipApplicationSchema = z
  .object({
    status: z.enum(["approved", "rejected"]),
    reviewNote: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .strict();

export const membershipApplicationListQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    status: z.enum(MEMBERSHIP_APPLICATION_STATUSES).optional(),
    search: z.string().trim().max(120).optional(),
  })
  .strict();

export const addWhitelistEmailSchema = z
  .object({
    email: z.email().trim().toLowerCase().max(254),
    note: z.string().trim().max(240).optional().or(z.literal("")),
  })
  .strict();

export const whitelistListQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    search: z.string().trim().max(120).optional(),
  })
  .strict();

export interface MembershipApplicationDto {
  id: string;
  fullName: string;
  email: string;
  enrollmentNumber: string;
  department?: string;
  yearOfStudy: number;
  yearOfStudyAcademicYear?: number;
  interestCategory: string;
  interestSubCategory: string;
  statement?: string;
  status: MembershipApplicationStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WhitelistedEmailDto {
  id: string;
  email: string;
  source: WhitelistSource;
  applicationId?: string;
  addedBy: string;
  note?: string;
  usedAt?: string;
  createdAt: string;
  updatedAt: string;
}
