import mongoose, { Schema, type Document } from "mongoose";
import { WHITELIST_SOURCES, type WhitelistSource } from "@iot-club/shared";

export interface IWhitelistedEmail extends Document {
  email: string;
  source: WhitelistSource;
  applicationId?: mongoose.Types.ObjectId;
  addedBy: mongoose.Types.ObjectId;
  note?: string;
  usedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const whitelistedEmailSchema = new Schema<IWhitelistedEmail>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    source: {
      type: String,
      enum: WHITELIST_SOURCES,
      required: true,
    },
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: "MembershipApplication",
    },
    addedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    note: { type: String, trim: true, maxlength: 240 },
    usedAt: { type: Date },
  },
  {
    timestamps: true,
  },
);

export const WhitelistedEmailModel = mongoose.model<IWhitelistedEmail>(
  "WhitelistedEmail",
  whitelistedEmailSchema,
);
