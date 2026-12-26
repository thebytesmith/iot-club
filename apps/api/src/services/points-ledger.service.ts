import mongoose, { type ClientSession } from "mongoose";
import type { PointSourceType, PointTransactionDto } from "@iot-club/shared";
import {
  PointTransactionModel,
  type IPointTransaction,
} from "../db/models/point-transaction.model.js";
import { badRequest } from "../lib/errors.js";

export function toPointDto(doc: IPointTransaction): PointTransactionDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    delta: doc.delta,
    sourceType: doc.sourceType,
    ...(doc.sourceId ? { sourceId: doc.sourceId } : {}),
    idempotencyKey: doc.idempotencyKey,
    reason: doc.reason,
    ...(doc.reversesTransactionId
      ? { reversesTransactionId: doc.reversesTransactionId.toString() }
      : {}),
    ...(doc.awardedBy ? { awardedBy: doc.awardedBy.toString() } : {}),
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function applyPointTransaction(
  input: {
    userId: string;
    delta: number;
    sourceType: PointSourceType;
    sourceId?: string | undefined;
    idempotencyKey: string;
    reason: string;
    reversesTransactionId?: string | undefined;
    awardedBy?: string | undefined;
  },
  session: ClientSession,
): Promise<PointTransactionDto> {
  if (!Number.isInteger(input.delta) || input.delta === 0) {
    throw badRequest("Point transaction delta must be a non-zero integer");
  }

  const existing = await PointTransactionModel.findOne({
    idempotencyKey: input.idempotencyKey,
  }).session(session);
  if (existing) {
    return toPointDto(existing);
  }

  const userObjectId = new mongoose.Types.ObjectId(input.userId);

  const created = await PointTransactionModel.create(
    [
      {
        userId: userObjectId,
        delta: input.delta,
        sourceType: input.sourceType,
        ...(input.sourceId ? { sourceId: input.sourceId } : {}),
        idempotencyKey: input.idempotencyKey,
        reason: input.reason,
        ...(input.reversesTransactionId
          ? {
              reversesTransactionId: new mongoose.Types.ObjectId(
                input.reversesTransactionId,
              ),
            }
          : {}),
        ...(input.awardedBy
          ? { awardedBy: new mongoose.Types.ObjectId(input.awardedBy) }
          : {}),
      },
    ],
    { session },
  );

  const tx = created[0];
  if (!tx) {
    throw new Error("Failed to insert point transaction");
  }

  return toPointDto(tx);
}
