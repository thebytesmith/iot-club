import { z } from "zod";
import { USER_ROLES, USER_STATUSES } from "../enums.js";
import { objectIdSchema } from "./common.js";

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password must be at most 128 characters")
  .refine(
    (val) => val.trim().length >= 10,
    "Password must be at least 10 characters",
  );

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional().or(z.literal("")),
    email: z.email().trim().toLowerCase().max(254),
    password: passwordSchema,
    enrollmentNumber: z
      .string({ error: "Enrollment number is required" })
      .trim()
      .toUpperCase()
      .min(3, "Enrollment number must be at least 3 characters")
      .max(9, "Enrollment number must be at most 9 characters"),
    department: z
      .string({ error: "Department is required" })
      .trim()
      .min(3, "Department is required")
      .max(100, "Department must be at most 100 characters"),
    yearOfStudy: z.coerce
      .number({ error: "Select your year of study" })
      .int("Select your year of study")
      .min(1, "Select your year of study")
      .max(5, "Year of study must be between 1 and 5"),
    graduationYear: z.coerce.number().int().min(2000).max(2100).optional(),
  })
  .strict();

export const participantRegisterSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email: z.email().trim().toLowerCase().max(254),
    password: passwordSchema,
    phone: z.string().trim().max(24).optional().or(z.literal("")),
    department: z.string().trim().max(100).optional().or(z.literal("")),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.email().trim().toLowerCase().max(254),
    password: z.string().min(1).max(128),
    deviceLabel: z.string().trim().max(80).optional(),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z.email().trim().toLowerCase().max(254),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(32).max(256),
    newPassword: passwordSchema,
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
  })
  .strict();

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    enrollmentNumber: z
      .string()
      .trim()
      .toUpperCase()
      .min(3)
      .max(40)
      .nullable()
      .optional(),
    bio: z.string().trim().max(500).nullable().optional(),
    department: z.string().trim().max(100).nullable().optional(),
    yearOfStudy: z.coerce.number().int().min(1).max(5).nullable().optional(),
    graduationYear: z.coerce
      .number()
      .int()
      .min(2000)
      .max(2100)
      .nullable()
      .optional(),
  })
  .strict();

export const userListQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    q: z
      .string()
      .trim()
      .min(2, "Query must be at least 2 characters")
      .max(100)
      .optional(),
    search: z.string().trim().max(100).optional(),
    role: z.enum(USER_ROLES).optional(),
    roles: z
      .preprocess(
        (val) =>
          typeof val === "string"
            ? val
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : val,
        z.array(z.enum(USER_ROLES)).min(1).max(USER_ROLES.length),
      )
      .optional(),
    status: z.enum(USER_STATUSES).optional(),
  })
  .strict();

export const adminUpdateUserSchema = z
  .object({
    role: z.enum(USER_ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
    suspensionReason: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.role !== undefined ||
      data.status !== undefined ||
      data.suspensionReason !== undefined,
    { error: "At least one field must be provided" },
  );

export interface UserAvatarDto {
  url: string;
  publicId: string;
}

export interface UserPublicDto {
  id: string;
  fullName: string;
  email: string;
  enrollmentNumber?: string;
  role: (typeof USER_ROLES)[number];
  status: (typeof USER_STATUSES)[number];
  suspensionReason?: string;
  avatar?: UserAvatarDto;
  bio?: string;
  department?: string;
  yearOfStudy?: number;
  track?: string;
  focusArea?: string;
  graduationYear?: number;
  createdAt: string;
  updatedAt: string;
}

export interface MembershipInviteDetailsDto {
  email: string;
  fullName: string;
  enrollmentNumber: string;
  department?: string;
  yearOfStudy: number;
  track: string;
  focusArea: string;
}

export interface UserSessionDto {
  id: string;
  deviceLabel?: string;
  userAgent?: string;
  ipAddress?: string;
  lastUsedAt: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}
