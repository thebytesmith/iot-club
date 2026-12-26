import mongoose, { Schema, type Document, type Types } from "mongoose";

export interface IBadge extends Document {
  slug: string;
  name: string;
  description: string;
  bonusPoints: number;
  criteriaSummary: string;
  createdAt: Date;
  updatedAt: Date;
}

const badgeSchema = new Schema<IBadge>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 64,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    bonusPoints: { type: Number, default: 0, min: 0, required: true },
    criteriaSummary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
  },
  { timestamps: true },
);

export const BadgeModel = mongoose.model<IBadge>("Badge", badgeSchema);

export interface IUserBadge extends Document {
  userId: Types.ObjectId;
  badgeId: Types.ObjectId;
  awardedBy: Types.ObjectId;
  reason: string;
  createdAt: Date;
}

const userBadgeSchema = new Schema<IUserBadge>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    badgeId: { type: Schema.Types.ObjectId, ref: "Badge", required: true },
    awardedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reason: { type: String, required: true, maxlength: 300 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

userBadgeSchema.index({ userId: 1, badgeId: 1 }, { unique: true });

export const UserBadgeModel = mongoose.model<IUserBadge>(
  "UserBadge",
  userBadgeSchema,
);
