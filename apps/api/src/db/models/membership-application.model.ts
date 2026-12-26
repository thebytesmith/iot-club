import mongoose, { Schema, type Document } from "mongoose";
import {
  MEMBERSHIP_APPLICATION_STATUSES,
  type MembershipApplicationStatus,
} from "@iot-club/shared";

export interface IMembershipApplication extends Document {
  fullName: string;
  email: string;
  enrollmentNumber: string;
  department?: string;
  yearOfStudy: number;
  yearOfStudyAcademicYear: number;
  interestCategory: string;
  interestSubCategory: string;
  statement?: string;
  agreedToGuidelines: boolean;
  status: MembershipApplicationStatus;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  reviewNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const membershipApplicationSchema = new Schema<IMembershipApplication>(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    enrollmentNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },
    department: { type: String, trim: true, maxlength: 120 },
    yearOfStudy: { type: Number, required: true, min: 1, max: 5 },
    yearOfStudyAcademicYear: {
      type: Number,
      required: true,
      min: 2000,
      max: 2100,
    },
    interestCategory: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    interestSubCategory: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    statement: { type: String, trim: true, maxlength: 1000 },
    agreedToGuidelines: { type: Boolean, required: true },
    status: {
      type: String,
      enum: MEMBERSHIP_APPLICATION_STATUSES,
      default: "pending",
      required: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
    reviewNote: { type: String, trim: true, maxlength: 500 },
  },
  {
    timestamps: true,
  },
);

membershipApplicationSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "pending" },
  },
);
membershipApplicationSchema.index({ status: 1, _id: -1 });

export const MembershipApplicationModel =
  mongoose.model<IMembershipApplication>(
    "MembershipApplication",
    membershipApplicationSchema,
  );
