import mongoose, { type ClientSession, type QueryFilter } from "mongoose";
import type { AuditLogDto } from "@iot-club/shared";
import { AuditLogModel, type IAuditLog } from "../db/models/audit-log.model.js";

export interface RecordAuditInput {
  actorId?: string;
  actorRole?: string;
  action: string;
  targetType: string;
  targetId?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  reason?: string;
  requestId: string;
  ipAddress?: string;
  userAgent?: string;
}

export async function recordAuditLog(
  input: RecordAuditInput,
  session?: ClientSession,
): Promise<void> {
  await AuditLogModel.create(
    [
      {
        ...(input.actorId
          ? { actorId: new mongoose.Types.ObjectId(input.actorId) }
          : {}),
        ...(input.actorRole ? { actorRole: input.actorRole } : {}),
        action: input.action,
        targetType: input.targetType,
        ...(input.targetId ? { targetId: input.targetId } : {}),
        ...(input.before ? { before: input.before } : {}),
        ...(input.after ? { after: input.after } : {}),
        ...(input.reason ? { reason: input.reason } : {}),
        requestId: input.requestId,
        ...(input.ipAddress ? { ipAddress: input.ipAddress } : {}),
        ...(input.userAgent ? { userAgent: input.userAgent } : {}),
      },
    ],
    session ? { session } : undefined,
  );
}

function toAuditLogDto(doc: IAuditLog): AuditLogDto {
  return {
    id: doc._id.toString(),
    ...(doc.actorId ? { actorId: doc.actorId.toString() } : {}),
    ...(doc.actorRole ? { actorRole: doc.actorRole } : {}),
    action: doc.action,
    targetType: doc.targetType,
    ...(doc.targetId ? { targetId: doc.targetId } : {}),
    ...(doc.before ? { before: doc.before } : {}),
    ...(doc.after ? { after: doc.after } : {}),
    ...(doc.reason ? { reason: doc.reason } : {}),
    requestId: doc.requestId,
    ...(doc.ipAddress ? { ipAddress: doc.ipAddress } : {}),
    ...(doc.userAgent ? { userAgent: doc.userAgent } : {}),
    createdAt: doc.createdAt.toISOString(),
  };
}

export interface AuditLogListQuery {
  cursor?: string | undefined;
  limit: number;
  action?: string | undefined;
  targetType?: string | undefined;
  targetId?: string | undefined;
  actorId?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
}

export async function listAuditLogs(query: AuditLogListQuery): Promise<{
  items: AuditLogDto[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const filter: QueryFilter<IAuditLog> = {};
  if (query.cursor) {
    filter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) };
  }
  if (query.action) {
    filter.action = query.action;
  }
  if (query.targetType) {
    filter.targetType = query.targetType;
  }
  if (query.targetId) {
    filter.targetId = query.targetId;
  }
  if (query.actorId) {
    filter.actorId = new mongoose.Types.ObjectId(query.actorId);
  }
  if (query.from || query.to) {
    const createdAtFilter: { $gte?: Date; $lte?: Date } = {};
    if (query.from) {
      createdAtFilter.$gte = query.from;
    }
    if (query.to) {
      createdAtFilter.$lte = query.to;
    }
    filter.createdAt = createdAtFilter;
  }

  const docs = await AuditLogModel.find(filter)
    .sort({ _id: -1 })
    .limit(query.limit + 1);

  const hasMore = docs.length > query.limit;
  const slice = hasMore ? docs.slice(0, query.limit) : docs;
  const last = slice[slice.length - 1];

  return {
    items: slice.map(toAuditLogDto),
    nextCursor: hasMore && last ? last._id.toString() : null,
    hasMore,
  };
}
