import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  getDateRangeBounds,
  type DateRangePreset,
  type LeaderboardEntryDto,
  type PointTransactionDto,
  type UserRole,
} from "@iot-club/shared";
import { withTransaction } from "../db/connection.js";
import { UserBadgeModel } from "../db/models/badge.model.js";
import { PointTransactionModel } from "../db/models/point-transaction.model.js";
import { UserModel } from "../db/models/user.model.js";
import { buildCsv } from "../lib/csv.js";
import { forbidden, notFound } from "../lib/errors.js";
import { registerAttendancePointHook } from "./attendance.service.js";
import { recordAuditLog } from "./audit.service.js";
import type { RequestMeta } from "./auth.service.js";
import { applyPointTransaction, toPointDto } from "./points-ledger.service.js";

export {
  awardBadge,
  createBadge,
  listBadges,
  listMyBadges,
} from "./points-badges.service.js";

registerAttendancePointHook(
  async ({ action, userId, event, attendanceId, actorId, session }) => {
    if (action === "award") {
      if (event.attendancePoints <= 0) {
        return;
      }
      await applyPointTransaction(
        {
          userId,
          delta: event.attendancePoints,
          sourceType: "attendance",
          sourceId: attendanceId,
          idempotencyKey: `att:${attendanceId}`,
          reason: `Attended event: ${event.title}`,
          awardedBy: actorId,
        },
        session,
      );
      return;
    }

    const original = await PointTransactionModel.findOne({
      sourceType: "attendance",
      sourceId: attendanceId,
    }).session(session);

    if (!original) {
      return;
    }

    await applyPointTransaction(
      {
        userId,
        delta: -original.delta,
        sourceType: "reversal",
        sourceId: attendanceId,
        idempotencyKey: `rev:${attendanceId}`,
        reason: `Attendance revoked for event: ${event.title}`,
        reversesTransactionId: original._id.toString(),
        awardedBy: actorId,
      },
      session,
    );
  },
);

export async function manualAdjustPoints(
  actorId: string,
  actorRole: UserRole,
  input: {
    userId: string;
    delta: number;
    reason: string;
    idempotencyKey?: string | undefined;
  },
  meta: RequestMeta,
): Promise<PointTransactionDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin members can adjust points");
  }
  if (actorId === input.userId) {
    throw forbidden("Cannot award or adjust your own points");
  }
  if (actorRole === "core" && Math.abs(input.delta) > 100) {
    throw forbidden("Core members are capped at ±100 points per adjustment");
  }

  return withTransaction(async (session) => {
    const targetUser = await UserModel.findById(input.userId).session(session);
    if (!targetUser || targetUser.status !== "active") {
      throw notFound("Active target member not found");
    }
    if (targetUser.role === "admin" || targetUser.role === "core") {
      throw forbidden(
        "Admin and core staff accounts cannot receive personal points",
      );
    }
    if (targetUser.role === "participant") {
      throw forbidden("Participant accounts cannot receive club points");
    }

    const key = input.idempotencyKey ?? `manual:${crypto.randomUUID()}`;

    const tx = await applyPointTransaction(
      {
        userId: input.userId,
        delta: input.delta,
        sourceType: "manual_adjustment",
        idempotencyKey: key,
        reason: input.reason,
        awardedBy: actorId,
      },
      session,
    );

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "POINTS_MANUAL_ADJUSTED",
        targetType: "PointTransaction",
        targetId: tx.id,
        after: {
          userId: input.userId,
          delta: input.delta,
        },
        reason: input.reason,
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return tx;
  });
}

export async function getMyPoints(userId: string): Promise<{
  transactions: PointTransactionDto[];
  totalPoints: number;
  eventsAttended: number;
}> {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const [transactions, totals] = await Promise.all([
    PointTransactionModel.find({ userId: userObjectId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(100),
    PointTransactionModel.aggregate<{
      totalPoints: number;
      eventsAttended: number;
    }>([
      { $match: { userId: userObjectId } },
      {
        $group: {
          _id: "$userId",
          totalPoints: { $sum: "$delta" },
          eventsAttended: {
            $sum: {
              $cond: [
                { $eq: ["$sourceType", "attendance"] },
                1,
                { $cond: [{ $eq: ["$sourceType", "reversal"] }, -1, 0] },
              ],
            },
          },
        },
      },
    ]),
  ]);

  const summary = totals[0];
  return {
    transactions: transactions.map(toPointDto),
    totalPoints: summary?.totalPoints ?? 0,
    eventsAttended: summary?.eventsAttended ?? 0,
  };
}

export async function getLeaderboard(query: {
  range: DateRangePreset;
  limit: number;
}): Promise<{
  range: DateRangePreset;
  entries: LeaderboardEntryDto[];
}> {
  const bounds = getDateRangeBounds(query.range);
  const matchStage = bounds
    ? { createdAt: { $gte: bounds.from, $lte: bounds.to } }
    : {};

  const stats = await PointTransactionModel.aggregate<{
    _id: mongoose.Types.ObjectId;
    totalPoints: number;
    eventsAttended: number;
    lastPointAt: Date;
  }>([
    { $match: matchStage },
    {
      $group: {
        _id: "$userId",
        totalPoints: { $sum: "$delta" },
        eventsAttended: {
          $sum: {
            $cond: [
              { $eq: ["$sourceType", "attendance"] },
              1,
              { $cond: [{ $eq: ["$sourceType", "reversal"] }, -1, 0] },
            ],
          },
        },
        lastPointAt: { $max: "$createdAt" },
      },
    },
    { $sort: { totalPoints: -1, eventsAttended: -1, lastPointAt: 1 } },
    { $limit: query.limit * 2 },
  ]);

  if (stats.length === 0) {
    return { range: query.range, entries: [] };
  }

  const userIds = stats.map((s) => s._id);
  const activeUsers = await UserModel.find({
    _id: { $in: userIds },
    status: "active",
    role: "member",
  })
    .select("_id fullName department avatar")
    .lean();

  const activeMap = new Map(activeUsers.map((u) => [u._id.toString(), u]));
  const entries: LeaderboardEntryDto[] = [];

  for (const row of stats) {
    const user = activeMap.get(row._id.toString());
    if (!user) {
      continue;
    }
    entries.push({
      rank: entries.length + 1,
      userId: user._id.toString(),
      fullName: user.fullName,
      ...(user.department ? { department: user.department } : {}),
      ...(user.avatar?.url ? { avatarUrl: user.avatar.url } : {}),
      totalPoints: row.totalPoints,
      eventsAttended: row.eventsAttended,
      lastPointAt: row.lastPointAt.toISOString(),
    });
    if (entries.length >= query.limit) {
      break;
    }
  }

  return { range: query.range, entries };
}

export async function exportLeaderboardCsv(
  actorRole: UserRole,
  range: DateRangePreset,
): Promise<string> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can export the leaderboard");
  }

  const { entries } = await getLeaderboard({ range, limit: 100 });
  const userIds = entries.map((e) => new mongoose.Types.ObjectId(e.userId));

  const [users, badgeCounts] =
    userIds.length === 0
      ? [[], []]
      : await Promise.all([
          UserModel.find({ _id: { $in: userIds } })
            .select("_id role")
            .lean(),
          UserBadgeModel.aggregate<{
            _id: mongoose.Types.ObjectId;
            count: number;
          }>([
            { $match: { userId: { $in: userIds } } },
            { $group: { _id: "$userId", count: { $sum: 1 } } },
          ]),
        ]);

  const roleMap = new Map(users.map((u) => [u._id.toString(), u.role]));
  const badgeMap = new Map(badgeCounts.map((b) => [b._id.toString(), b.count]));

  return buildCsv(
    ["rank", "name", "role", "totalPoints", "eventsAttended", "badgesCount"],
    entries.map((entry) => [
      entry.rank,
      entry.fullName,
      roleMap.get(entry.userId) ?? "member",
      entry.totalPoints,
      entry.eventsAttended,
      badgeMap.get(entry.userId) ?? 0,
    ]),
  );
}
