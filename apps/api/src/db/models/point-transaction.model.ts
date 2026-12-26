import mongoose, { Schema, type Document, type Types } from "mongoose";
import { POINT_SOURCE_TYPES, type PointSourceType } from "@iot-club/shared";

export interface IPointTransaction extends Document {
  userId: Types.ObjectId;
  delta: number;
  sourceType: PointSourceType;
  sourceId?: string;
  idempotencyKey: string;
  reason: string;
  reversesTransactionId?: Types.ObjectId;
  awardedBy?: Types.ObjectId;
  createdAt: Date;
}

const pointTransactionSchema = new Schema<IPointTransaction>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    delta: { type: Number, required: true },
    sourceType: { type: String, enum: POINT_SOURCE_TYPES, required: true },
    sourceId: { type: String, maxlength: 120 },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      maxlength: 160,
    },
    reason: { type: String, required: true, maxlength: 500 },
    reversesTransactionId: {
      type: Schema.Types.ObjectId,
      ref: "PointTransaction",
    },
    awardedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

pointTransactionSchema.index(
  { reversesTransactionId: 1 },
  {
    unique: true,
    partialFilterExpression: { reversesTransactionId: { $type: "objectId" } },
  },
);
pointTransactionSchema.index({ createdAt: -1, userId: 1 });
pointTransactionSchema.index({ userId: 1, createdAt: -1 });

export const PointTransactionModel = mongoose.model<IPointTransaction>(
  "PointTransaction",
  pointTransactionSchema,
);
