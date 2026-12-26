import { z } from "zod";
import {
  ANNOUNCEMENT_TARGET_ROLES,
  type NOTIFICATION_TYPES,
} from "../enums.js";
import { isoDateSchema, objectIdSchema } from "./common.js";

export const createAnnouncementSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    body: z.string().trim().min(10).max(5000),
    targetRole: z.enum(ANNOUNCEMENT_TARGET_ROLES).default("all"),
    publishAt: isoDateSchema.optional(),
    expiresAt: isoDateSchema.optional(),
    isPinned: z.boolean().default(false),
    sendNotification: z.boolean().default(true),
  })
  .strict()
  .refine(
    (data) =>
      !data.publishAt || !data.expiresAt || data.publishAt < data.expiresAt,
    { error: "publishAt must be before expiresAt", path: ["expiresAt"] },
  );

export const updateNotificationPreferencesSchema = z
  .object({
    inAppEnabled: z.boolean().optional(),
    emailAnnouncements: z.boolean().optional(),
    emailEventReminders: z.boolean().optional(),
    emailPointUpdates: z.boolean().optional(),
  })
  .strict();

export const notificationQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    unreadOnly: z.coerce.boolean().optional(),
  })
  .strict();

export interface AnnouncementDto {
  id: string;
  title: string;
  body: string;
  targetRole: (typeof ANNOUNCEMENT_TARGET_ROLES)[number];
  publishAt: string;
  expiresAt?: string;
  isPinned: boolean;
  createdBy: string;
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  userId: string;
  type: (typeof NOTIFICATION_TYPES)[number];
  title: string;
  body: string;
  linkUrl?: string;
  readAt?: string;
  createdAt: string;
}

export interface NotificationPreferenceDto {
  inAppEnabled: boolean;
  emailAnnouncements: boolean;
  emailEventReminders: boolean;
  emailPointUpdates: boolean;
}
