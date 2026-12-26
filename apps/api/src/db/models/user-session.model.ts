import mongoose, { Schema, type Document, type Types } from "mongoose";

export interface IUserSession extends Document {
  userId: Types.ObjectId;
  tokenFamilyId: string;
  refreshTokenHash: string;
  isRotated: boolean;
  revokedAt?: Date;
  deviceLabel?: string;
  userAgent?: string;
  ipAddress?: string;
  lastUsedAt: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSessionSchema = new Schema<IUserSession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    tokenFamilyId: { type: String, required: true, index: true },
    refreshTokenHash: { type: String, required: true, unique: true },
    isRotated: { type: Boolean, default: false, required: true },
    revokedAt: { type: Date },
    deviceLabel: { type: String, trim: true, maxlength: 80 },
    userAgent: { type: String, trim: true, maxlength: 512 },
    ipAddress: { type: String, trim: true, maxlength: 64 },
    lastUsedAt: { type: Date, default: () => new Date(), required: true },
    expiresAt: { type: Date, required: true },
  },
  {
    timestamps: true,
  },
);

userSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
userSessionSchema.index({ userId: 1, revokedAt: 1 });

export const UserSessionModel = mongoose.model<IUserSession>(
  "UserSession",
  userSessionSchema,
);
