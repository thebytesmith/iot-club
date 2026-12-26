import mongoose from "mongoose";
import type { BadgeDto, UserBadgeDto, UserRole } from "@iot-club/shared";
import { withTransaction } from "../db/connection.js";
import {
  BadgeModel,
  UserBadgeModel,
  type IBadge,
} from "../db/models/badge.model.js";
import { UserModel } from "../db/models/user.model.js";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import { recordAuditLog } from "./audit.service.js";
import type { RequestMeta } from "./auth.service.js";
import { applyPointTransaction } from "./points-ledger.service.js";

function toBadgeDto(doc: IBadge): BadgeDto {
  return {
    id: doc._id.toString(),
    slug: doc.slug,
    name: doc.name,
    description: doc.description,
    bonusPoints: doc.bonusPoints,
    criteriaSummary: doc.criteriaSummary,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function createBadge(
  actorId: string,
  actorRole: UserRole,
  input: {
    slug: string;
    name: string;
    description: string;
    bonusPoints: number;
    criteriaSummary: string;
  },
  meta: RequestMeta,
): Promise<BadgeDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin members can create badges");
  }

  const existing = await BadgeModel.findOne({ slug: input.slug }).lean();
  if (existing) {
    throw conflict("Badge with this slug already exists");
  }

  const badge = await BadgeModel.create(input);
  await recordAuditLog({
    actorId,
    actorRole,
    action: "BADGE_CREATED",
    targetType: "Badge",
    targetId: badge._id.toString(),
    after: { slug: badge.slug, bonusPoints: badge.bonusPoints },
    requestId: meta.requestId,
  });

  return toBadgeDto(badge);
}

export async function listBadges(): Promise<BadgeDto[]> {
  const badges = await BadgeModel.find().sort({ createdAt: -1 });
  return badges.map(toBadgeDto);
}

export async function awardBadge(
  actorId: string,
  actorRole: UserRole,
  input: {
    userId: string;
    badgeId: string;
    reason: string;
  },
  meta: RequestMeta,
): Promise<UserBadgeDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin members can award badges");
  }
  if (actorId === input.userId) {
    throw forbidden("Cannot award a badge to yourself");
  }

  return withTransaction(async (session) => {
    const targetUser = await UserModel.findById(input.userId).session(session);
    const badge = await BadgeModel.findById(input.badgeId).session(session);

    if (!targetUser || targetUser.status !== "active") {
      throw notFound("Active target member not found");
    }
    if (targetUser.role === "admin" || targetUser.role === "core") {
      throw forbidden(
        "Admin and core staff accounts cannot receive personal badges",
      );
    }
    if (targetUser.role === "participant") {
      throw forbidden("Participant accounts cannot receive club badges");
    }
    if (!badge) {
      throw notFound("Badge not found");
    }

    const existing = await UserBadgeModel.findOne({
      userId: targetUser._id,
      badgeId: badge._id,
    }).session(session);
    if (existing) {
      throw conflict("Member already holds this badge");
    }

    const created = await UserBadgeModel.create(
      [
        {
          userId: targetUser._id,
          badgeId: badge._id,
          awardedBy: new mongoose.Types.ObjectId(actorId),
          reason: input.reason,
        },
      ],
      { session },
    );

    const userBadge = created[0];
    if (!userBadge) {
      throw new Error("Failed to award badge");
    }

    if (badge.bonusPoints > 0) {
      await applyPointTransaction(
        {
          userId: targetUser._id.toString(),
          delta: badge.bonusPoints,
          sourceType: "badge_bonus",
          sourceId: userBadge._id.toString(),
          idempotencyKey: `badge:${userBadge._id.toString()}`,
          reason: `Badge awarded: ${badge.name}`,
          awardedBy: actorId,
        },
        session,
      );
    }

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "BADGE_AWARDED",
        targetType: "UserBadge",
        targetId: userBadge._id.toString(),
        after: {
          userId: targetUser._id.toString(),
          badgeSlug: badge.slug,
        },
        reason: input.reason,
        requestId: meta.requestId,
      },
      session,
    );

    return {
      id: userBadge._id.toString(),
      userId: userBadge.userId.toString(),
      badgeId: userBadge.badgeId.toString(),
      awardedBy: userBadge.awardedBy.toString(),
      reason: userBadge.reason,
      createdAt: userBadge.createdAt.toISOString(),
      badge: toBadgeDto(badge),
    };
  });
}

export async function listMyBadges(userId: string): Promise<UserBadgeDto[]> {
  const userBadges = await UserBadgeModel.find({
    userId: new mongoose.Types.ObjectId(userId),
  }).sort({ createdAt: -1 });

  const badgeIds = userBadges.map((ub) => ub.badgeId);
  const badges = await BadgeModel.find({ _id: { $in: badgeIds } });
  const badgeMap = new Map(
    badges.map((b) => [b._id.toString(), toBadgeDto(b)]),
  );

  return userBadges.map((ub) => {
    const b = badgeMap.get(ub.badgeId.toString());
    return {
      id: ub._id.toString(),
      userId: ub.userId.toString(),
      badgeId: ub.badgeId.toString(),
      awardedBy: ub.awardedBy.toString(),
      reason: ub.reason,
      createdAt: ub.createdAt.toISOString(),
      ...(b ? { badge: b } : {}),
    };
  });
}
