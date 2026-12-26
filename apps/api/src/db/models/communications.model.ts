import mongoose, { Schema, type Document, type Types } from "mongoose";
import {
  ANNOUNCEMENT_TARGET_ROLES,
  NOTIFICATION_TYPES,
  type AnnouncementTargetRole,
  type NotificationType,
} from "@iot-club/shared";

export interface IAnnouncement extends Document {
  title: string;
  body: string;
  targetRole: AnnouncementTargetRole;
  publishAt: Date;
  expiresAt?: Date;
  isPinned: boolean;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const announcementSchema = new Schema<IAnnouncement>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    targetRole: {
      type: String,
      enum: ANNOUNCEMENT_TARGET_ROLES,
      default: "all",
      required: true,
    },
    publishAt: { type: Date, default: () => new Date(), required: true },
    expiresAt: { type: Date },
    isPinned: { type: Boolean, default: false, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

announcementSchema.index({ publishAt: -1, isPinned: -1 });

export const AnnouncementModel = mongoose.model<IAnnouncement>(
  "Announcement",
  announcementSchema,
);

export interface INotification extends Document {
  userId: Types.ObjectId;
  type: NotificationType;
  title: string;
  body: string;
  linkUrl?: string;
  idempotencyKey: string;
  readAt?: Date;
  expiresAt: Date;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, maxlength: 200 },
    body: { type: String, required: true, maxlength: 1000 },
    linkUrl: { type: String, maxlength: 300 },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      maxlength: 200,
    },
    readAt: { type: Date },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
notificationSchema.index({ userId: 1, createdAt: -1 });

export const NotificationModel = mongoose.model<INotification>(
  "Notification",
  notificationSchema,
);

export interface IUserNotificationPreference extends Document {
  userId: Types.ObjectId;
  inAppEnabled: boolean;
  emailAnnouncements: boolean;
  emailEventReminders: boolean;
  emailPointUpdates: boolean;
  updatedAt: Date;
}

const userNotificationPreferenceSchema =
  new Schema<IUserNotificationPreference>(
    {
      userId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true,
      },
      inAppEnabled: { type: Boolean, default: true, required: true },
      emailAnnouncements: { type: Boolean, default: true, required: true },
      emailEventReminders: { type: Boolean, default: true, required: true },
      emailPointUpdates: { type: Boolean, default: true, required: true },
    },
    { timestamps: true },
  );

export const UserNotificationPreferenceModel =
  mongoose.model<IUserNotificationPreference>(
    "UserNotificationPreference",
    userNotificationPreferenceSchema,
  );
