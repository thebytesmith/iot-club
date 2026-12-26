import mongoose, { Schema, type Document } from "mongoose";
import {
  USER_ROLES,
  USER_STATUSES,
  type UserRole,
  type UserStatus,
} from "@iot-club/shared";

interface IUserAvatar {
  url: string;
  publicId: string;
}

export interface IUser extends Document {
  fullName: string;
  email: string;
  passwordHash: string;
  enrollmentNumber?: string;
  role: UserRole;
  status: UserStatus;
  suspensionReason?: string;
  tokenVersion: number;
  avatar?: IUserAvatar;
  bio?: string;
  department?: string;
  yearOfStudy?: number;
  yearOfStudyAcademicYear?: number;
  track?: string;
  focusArea?: string;
  graduationYear?: number;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    passwordHash: { type: String, required: true },
    enrollmentNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      default: "member",
      required: true,
    },
    status: {
      type: String,
      enum: USER_STATUSES,
      default: "active",
      required: true,
    },
    suspensionReason: { type: String, trim: true, maxlength: 500 },
    tokenVersion: { type: Number, default: 0, required: true },
    avatar: {
      url: { type: String },
      publicId: { type: String },
    },
    bio: { type: String, trim: true, maxlength: 500 },
    department: { type: String, trim: true, maxlength: 100 },
    yearOfStudy: { type: Number, min: 1, max: 5 },
    yearOfStudyAcademicYear: { type: Number, min: 2000, max: 2100 },
    track: { type: String, trim: true, maxlength: 60 },
    focusArea: { type: String, trim: true, maxlength: 120 },
    graduationYear: { type: Number, min: 2000, max: 2100 },
  },
  {
    timestamps: true,
  },
);

userSchema.index(
  { enrollmentNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { enrollmentNumber: { $type: "string" } },
  },
);
userSchema.index({ role: 1, status: 1 });

export const UserModel = mongoose.model<IUser>("User", userSchema);
