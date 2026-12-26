import { z } from "zod";
import type { POINT_SOURCE_TYPES } from "../enums.js";
import { DATE_RANGE_PRESETS } from "../utils/academic-year.js";
import { objectIdSchema } from "./common.js";

export const manualPointAdjustmentSchema = z
  .object({
    userId: objectIdSchema,
    delta: z.coerce
      .number()
      .int()
      .refine((v) => v !== 0, { error: "Delta must be non-zero" }),
    reason: z.string().trim().min(3).max(500),
    idempotencyKey: z.string().trim().min(8).max(128).optional(),
  })
  .strict();

export const createBadgeSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^[a-z0-9-]+$/,
        "Slug must contain lowercase letters, numbers, and hyphens",
      )
      .min(2)
      .max(64),
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().min(5).max(500),
    bonusPoints: z.coerce.number().int().min(0).max(500).default(0),
    criteriaSummary: z.string().trim().min(3).max(300),
  })
  .strict();

export const awardBadgeSchema = z
  .object({
    userId: objectIdSchema,
    badgeId: objectIdSchema,
    reason: z.string().trim().min(3).max(300),
  })
  .strict();

export const leaderboardQuerySchema = z
  .object({
    range: z.enum(DATE_RANGE_PRESETS).default("all_time"),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

export interface PointTransactionDto {
  id: string;
  userId: string;
  delta: number;
  sourceType: (typeof POINT_SOURCE_TYPES)[number];
  sourceId?: string;
  idempotencyKey: string;
  reason: string;
  reversesTransactionId?: string;
  awardedBy?: string;
  createdAt: string;
}

export interface LeaderboardEntryDto {
  rank: number;
  userId: string;
  fullName: string;
  department?: string;
  avatarUrl?: string;
  totalPoints: number;
  eventsAttended: number;
  lastPointAt?: string;
}

export interface BadgeDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  bonusPoints: number;
  criteriaSummary: string;
  createdAt: string;
}

export interface UserBadgeDto {
  id: string;
  userId: string;
  badgeId: string;
  awardedBy: string;
  reason: string;
  createdAt: string;
  badge?: BadgeDto;
}
