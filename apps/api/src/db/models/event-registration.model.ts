import mongoose, { Schema, type Document, type Types } from "mongoose";
import {
  PARTICIPATION_MODES,
  PAYMENT_STATUSES,
  REGISTRATION_STATUSES,
  type EventParticipationDetailsDto,
  type PaymentStatus,
  type RegistrationStatus,
} from "@iot-club/shared";

export interface IEventRegistration extends Document {
  eventId: Types.ObjectId;
  userId: Types.ObjectId;
  status: RegistrationStatus;
  statusBeforeEventCancellation?: "confirmed" | "waitlisted";
  isWalkIn: boolean;
  utrNumber?: string;
  paymentScreenshot?: {
    url: string;
    publicId: string;
  };
  paymentStatus: PaymentStatus;
  rejectionReason?: string;
  adminNote?: string;
  verifiedAt?: Date;
  verifiedBy?: Types.ObjectId;
  statusEmailsSent: PaymentStatus[];
  confirmationEmailSentAt?: Date;
  participationDetails?: EventParticipationDetailsDto;
  normalizedEmail?: string;
  normalizedPhone?: string;
  normalizedEnrollmentNumber?: string;
  customAnswers?: Record<string, string | boolean>;
  cancelledAt?: Date;
  cancellationReason?: string;
  qrTokenHash?: string;
  qrTokenUsedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const participationDetailsSchema = new Schema<EventParticipationDetailsDto>(
  {
    phone: { type: String, trim: true, maxlength: 24 },
    organization: { type: String, trim: true, maxlength: 120 },
    college: { type: String, trim: true, lowercase: true, maxlength: 160 },
    department: { type: String, trim: true, lowercase: true, maxlength: 100 },
    branch: { type: String, trim: true, lowercase: true, maxlength: 100 },
    year: { type: Number, min: 1, max: 6 },
    enrollmentNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },
    participationMode: { type: String, enum: PARTICIPATION_MODES },
    teamName: { type: String, trim: true, maxlength: 80 },
    projectIdea: { type: String, trim: true, maxlength: 500 },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false },
);

const eventRegistrationSchema = new Schema<IEventRegistration>(
  {
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: REGISTRATION_STATUSES,
      required: true,
      index: true,
    },
    statusBeforeEventCancellation: {
      type: String,
      enum: ["confirmed", "waitlisted"],
    },
    isWalkIn: { type: Boolean, default: false, required: true },
    utrNumber: { type: String, trim: true, maxlength: 64 },
    paymentScreenshot: {
      url: { type: String },
      publicId: { type: String },
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "not_required",
      required: true,
    },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    adminNote: { type: String, trim: true, maxlength: 500 },
    verifiedAt: { type: Date },
    verifiedBy: { type: Schema.Types.ObjectId, ref: "User" },
    statusEmailsSent: { type: [String], default: [] },
    confirmationEmailSentAt: { type: Date },
    participationDetails: { type: participationDetailsSchema },
    normalizedEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
    normalizedPhone: { type: String, trim: true, maxlength: 24 },
    normalizedEnrollmentNumber: { type: String, trim: true, uppercase: true, maxlength: 40 },
    customAnswers: { type: Schema.Types.Mixed },
    cancelledAt: { type: Date },
    cancellationReason: { type: String, maxlength: 500 },
    qrTokenHash: { type: String, maxlength: 128 },
    qrTokenUsedAt: { type: Date },
  },
  {
    timestamps: true,
  },
);

eventRegistrationSchema.index(
  { eventId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["confirmed", "waitlisted"] },
    },
  },
);
eventRegistrationSchema.index({ eventId: 1, status: 1, createdAt: 1 });
eventRegistrationSchema.index(
  { utrNumber: 1 },
  {
    unique: true,
    partialFilterExpression: {
      utrNumber: { $type: "string" },
      status: { $in: ["confirmed", "waitlisted"] },
      paymentStatus: { $in: ["pending_verification", "confirmed"] },
    },
  },
);
eventRegistrationSchema.index(
  { eventId: 1, normalizedPhone: 1 },
  {
    unique: true,
    partialFilterExpression: {
      normalizedPhone: { $type: "string" },
      status: { $in: ["confirmed", "waitlisted"] },
    },
  },
);
eventRegistrationSchema.index(
  { eventId: 1, normalizedEnrollmentNumber: 1 },
  {
    unique: true,
    partialFilterExpression: {
      normalizedEnrollmentNumber: { $type: "string" },
      status: { $in: ["confirmed", "waitlisted"] },
    },
  },
);

export const EventRegistrationModel = mongoose.model<IEventRegistration>(
  "EventRegistration",
  eventRegistrationSchema,
);
