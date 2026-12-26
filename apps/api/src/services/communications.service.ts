import mongoose, { type QueryFilter } from "mongoose";
import type {
  AnnouncementDto,
  AnnouncementTargetRole,
  NotificationDto,
  NotificationPreferenceDto,
  UserRole,
} from "@iot-club/shared";
import { getLogger } from "../config/logger.js";
import {
  AnnouncementModel,
  NotificationModel,
  UserNotificationPreferenceModel,
  type IAnnouncement,
  type INotification,
} from "../db/models/communications.model.js";
import { UserModel } from "../db/models/user.model.js";
import { forbidden, notFound } from "../lib/errors.js";
import { recordAuditLog } from "./audit.service.js";
import type { RequestMeta } from "./auth.service.js";

function toAnnouncementDto(doc: IAnnouncement): AnnouncementDto {
  return {
    id: doc._id.toString(),
    title: doc.title,
    body: doc.body,
    targetRole: doc.targetRole,
    publishAt: doc.publishAt.toISOString(),
    ...(doc.expiresAt ? { expiresAt: doc.expiresAt.toISOString() } : {}),
    isPinned: doc.isPinned,
    createdBy: doc.createdBy.toString(),
    createdAt: doc.createdAt.toISOString(),
  };
}

function toNotificationDto(doc: INotification): NotificationDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    type: doc.type,
    title: doc.title,
    body: doc.body,
    ...(doc.linkUrl ? { linkUrl: doc.linkUrl } : {}),
    ...(doc.readAt ? { readAt: doc.readAt.toISOString() } : {}),
    createdAt: doc.createdAt.toISOString(),
  };
}

async function fanOutAnnouncementNotifications(
  announcementId: string,
): Promise<number> {
  const announcement = await AnnouncementModel.findById(announcementId).lean();
  if (!announcement) {
    return 0;
  }

  const userFilter: Record<string, unknown> = { status: "active" };
  if (announcement.targetRole !== "all") {
    userFilter["role"] = announcement.targetRole;
  }

  const users = await UserModel.find(userFilter).select("_id").lean();
  if (users.length === 0) {
    return 0;
  }

  const prefs = await UserNotificationPreferenceModel.find({
    userId: { $in: users.map((u) => u._id) },
    inAppEnabled: false,
  })
    .select("userId")
    .lean();

  const disabledIds = new Set(prefs.map((p) => p.userId.toString()));
  const targetUsers = users.filter((u) => !disabledIds.has(u._id.toString()));
  if (targetUsers.length === 0) {
    return 0;
  }

  const ops = targetUsers.map((u) => ({
    updateOne: {
      filter: { idempotencyKey: `ann:${announcementId}:${u._id.toString()}` },
      update: {
        $setOnInsert: {
          userId: u._id,
          type: "announcement" as const,
          title: announcement.title,
          body: announcement.body.slice(0, 300),
          linkUrl: "/announcements",
          idempotencyKey: `ann:${announcementId}:${u._id.toString()}`,
        },
      },
      upsert: true,
    },
  }));

  await NotificationModel.bulkWrite(ops, { ordered: false });
  return targetUsers.length;
}

export async function listAnnouncements(
  actorRole?: UserRole,
): Promise<AnnouncementDto[]> {
  const isStaff = actorRole === "core" || actorRole === "admin";
  const now = new Date();

  const filter: QueryFilter<IAnnouncement> = {};
  if (!isStaff) {
    filter.publishAt = { $lte: now };
    filter.$or = [
      { expiresAt: { $exists: false } },
      { expiresAt: null },
      { expiresAt: { $gt: now } },
    ];
    if (!actorRole || actorRole === "participant") {
      filter.targetRole = "all";
    } else {
      filter.targetRole = { $in: ["all", actorRole] };
    }
  }

  const docs = await AnnouncementModel.find(filter)
    .sort({ isPinned: -1, publishAt: -1 })
    .limit(100);
  return docs.map(toAnnouncementDto);
}

export async function createAnnouncement(
  actorId: string,
  actorRole: UserRole,
  input: {
    title: string;
    body: string;
    targetRole: AnnouncementTargetRole;
    publishAt?: Date | undefined;
    expiresAt?: Date | undefined;
    isPinned: boolean;
    sendNotification: boolean;
  },
  meta: RequestMeta,
): Promise<AnnouncementDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can publish announcements");
  }

  const publishAt = input.publishAt ?? new Date();
  const doc = await AnnouncementModel.create({
    title: input.title,
    body: input.body,
    targetRole: input.targetRole,
    publishAt,
    ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
    isPinned: input.isPinned,
    createdBy: new mongoose.Types.ObjectId(actorId),
  });

  await recordAuditLog({
    actorId,
    actorRole,
    action: "ANNOUNCEMENT_CREATED",
    targetType: "Announcement",
    targetId: doc._id.toString(),
    after: { title: doc.title, targetRole: doc.targetRole },
    requestId: meta.requestId,
  });

  if (input.sendNotification && publishAt <= new Date()) {
    const annId = doc._id.toString();
    setImmediate(() => {
      void fanOutAnnouncementNotifications(annId).catch((err: unknown) => {
        getLogger().error(
          { err, announcementId: annId },
          "Async announcement fan-out failed",
        );
      });
    });
  }

  return toAnnouncementDto(doc);
}

export async function listMyNotifications(
  userId: string,
  query: {
    cursor?: string | undefined;
    limit: number;
    unreadOnly?: boolean | undefined;
  },
): Promise<{
  items: NotificationDto[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const filter: QueryFilter<INotification> = {
    userId: new mongoose.Types.ObjectId(userId),
  };
  if (query.cursor) {
    filter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) };
  }
  if (query.unreadOnly) {
    filter.readAt = { $exists: false };
  }

  const docs = await NotificationModel.find(filter)
    .sort({ _id: -1 })
    .limit(query.limit + 1);
  const hasMore = docs.length > query.limit;
  const slice = hasMore ? docs.slice(0, query.limit) : docs;
  const last = slice[slice.length - 1];

  return {
    items: slice.map(toNotificationDto),
    nextCursor: hasMore && last ? last._id.toString() : null,
    hasMore,
  };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
): Promise<NotificationDto> {
  const updated = await NotificationModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(notificationId),
      userId: new mongoose.Types.ObjectId(userId),
    },
    { $set: { readAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) {
    throw notFound("Notification not found");
  }
  return toNotificationDto(updated);
}

export async function getMyNotificationPreferences(
  userId: string,
): Promise<NotificationPreferenceDto> {
  const pref = await UserNotificationPreferenceModel.findOne({
    userId: new mongoose.Types.ObjectId(userId),
  }).lean();
  return {
    inAppEnabled: pref?.inAppEnabled ?? true,
    emailAnnouncements: pref?.emailAnnouncements ?? true,
    emailEventReminders: pref?.emailEventReminders ?? true,
    emailPointUpdates: pref?.emailPointUpdates ?? true,
  };
}

export async function updateMyNotificationPreferences(
  userId: string,
  input: {
    inAppEnabled?: boolean | undefined;
    emailAnnouncements?: boolean | undefined;
    emailEventReminders?: boolean | undefined;
    emailPointUpdates?: boolean | undefined;
  },
): Promise<NotificationPreferenceDto> {
  const updated = await UserNotificationPreferenceModel.findOneAndUpdate(
    { userId: new mongoose.Types.ObjectId(userId) },
    { $set: input },
    { upsert: true, returnDocument: "after" },
  );

  return {
    inAppEnabled: updated.inAppEnabled,
    emailAnnouncements: updated.emailAnnouncements,
    emailEventReminders: updated.emailEventReminders,
    emailPointUpdates: updated.emailPointUpdates,
  };
}
