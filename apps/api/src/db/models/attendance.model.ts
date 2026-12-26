import mongoose, { Schema, type Document, type Types } from "mongoose";
import { ATTENDANCE_STATUSES, type AttendanceStatus } from "@iot-club/shared";

export interface IAttendance extends Document {
  registrationId: Types.ObjectId;
  eventId: Types.ObjectId;
  userId: Types.ObjectId;
  status: AttendanceStatus;
  markedBy: Types.ObjectId;
  markedAt: Date;
  revokedBy?: Types.ObjectId;
  revokedAt?: Date;
  revokeReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSchema = new Schema<IAttendance>(
  {
    registrationId: {
      type: Schema.Types.ObjectId,
      ref: "EventRegistration",
      required: true,
    },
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
      enum: ATTENDANCE_STATUSES,
      required: true,
    },
    markedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    markedAt: { type: Date, required: true, default: () => new Date() },
    revokedBy: { type: Schema.Types.ObjectId, ref: "User" },
    revokedAt: { type: Date },
    revokeReason: { type: String, maxlength: 500 },
  },
  {
    timestamps: true,
  },
);

attendanceSchema.index(
  { eventId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "present" },
  },
);

export const AttendanceModel = mongoose.model<IAttendance>(
  "Attendance",
  attendanceSchema,
);
