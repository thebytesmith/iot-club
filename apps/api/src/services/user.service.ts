import mongoose, { type QueryFilter } from "mongoose";
import {
  getCurrentAcademicStartYear,
  type UserPublicDto,
  type UserRole,
  type UserSessionDto,
  type UserStatus,
} from "@iot-club/shared";
import { withTransaction } from "../db/connection.js";
import { UserSessionModel } from "../db/models/user-session.model.js";
import { UserModel, type IUser } from "../db/models/user.model.js";
import { mediaStorage, safeDeleteCloudinaryAsset } from "../lib/cloudinary.js";
import { assertValidRasterImage } from "../lib/image-validation.js";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import { recordAuditLog } from "./audit.service.js";
import { toUserPublicDto, type RequestMeta } from "./auth.service.js";

export async function getUserProfile(userId: string): Promise<UserPublicDto> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw notFound("User not found");
  }
  return toUserPublicDto(user);
}

export async function updateMyProfile(
  userId: string,
  input: {
    fullName?: string | undefined;
    enrollmentNumber?: string | null | undefined;
    bio?: string | null | undefined;
    department?: string | null | undefined;
    yearOfStudy?: number | null | undefined;
    graduationYear?: number | null | undefined;
  },
): Promise<UserPublicDto> {
  const setFields: Record<string, unknown> = {};
  const unsetFields: Record<string, 1> = {};

  if (input.fullName !== undefined) {
    setFields["fullName"] = input.fullName;
  }
  if (input.enrollmentNumber !== undefined) {
    if (
      input.enrollmentNumber === null ||
      input.enrollmentNumber.trim() === ""
    ) {
      unsetFields["enrollmentNumber"] = 1;
    } else {
      const normalized = input.enrollmentNumber.trim().toUpperCase();
      const existing = await UserModel.findOne({
        enrollmentNumber: normalized,
        _id: { $ne: new mongoose.Types.ObjectId(userId) },
      }).lean();
      if (existing) {
        throw conflict(
          "Enrollment number is already assigned to another member",
        );
      }
      setFields["enrollmentNumber"] = normalized;
    }
  }
  if (input.bio !== undefined) {
    if (input.bio === null || input.bio.trim() === "") {
      unsetFields["bio"] = 1;
    } else {
      setFields["bio"] = input.bio;
    }
  }
  if (input.department !== undefined) {
    if (input.department === null || input.department.trim() === "") {
      unsetFields["department"] = 1;
    } else {
      setFields["department"] = input.department;
    }
  }
  if (input.yearOfStudy !== undefined) {
    if (input.yearOfStudy === null) {
      unsetFields["yearOfStudy"] = 1;
      unsetFields["yearOfStudyAcademicYear"] = 1;
    } else {
      setFields["yearOfStudy"] = input.yearOfStudy;
      setFields["yearOfStudyAcademicYear"] = getCurrentAcademicStartYear();
    }
  }
  if (input.graduationYear !== undefined) {
    if (input.graduationYear === null) {
      unsetFields["graduationYear"] = 1;
    } else {
      setFields["graduationYear"] = input.graduationYear;
    }
  }

  const updateQuery: Record<string, unknown> = {};
  if (Object.keys(setFields).length > 0) {
    updateQuery["$set"] = setFields;
  }
  if (Object.keys(unsetFields).length > 0) {
    updateQuery["$unset"] = unsetFields;
  }

  const updated = await UserModel.findByIdAndUpdate(userId, updateQuery, {
    returnDocument: "after",
    runValidators: true,
  });

  if (!updated) {
    throw notFound("User not found");
  }
  return toUserPublicDto(updated);
}

export async function updateMyAvatar(
  userId: string,
  fileBuffer: Buffer,
): Promise<UserPublicDto> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw notFound("User not found");
  }
  if (user.role === "participant") {
    throw forbidden("Participants are not permitted to upload profile avatars");
  }

  assertValidRasterImage(fileBuffer);
  const previousPublicId = user.avatar?.publicId;
  const uploaded = await mediaStorage.uploadImage(fileBuffer, "avatars");

  try {
    user.avatar = uploaded;
    await user.save();
  } catch (err) {
    await safeDeleteCloudinaryAsset(uploaded.publicId);
    throw err;
  }

  if (previousPublicId && previousPublicId !== uploaded.publicId) {
    await safeDeleteCloudinaryAsset(previousPublicId);
  }

  return toUserPublicDto(user);
}

export async function deleteMyAvatar(userId: string): Promise<UserPublicDto> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw notFound("User not found");
  }
  if (user.role === "participant") {
    throw forbidden("Participants are not permitted to modify profile avatars");
  }

  const previousPublicId = user.avatar?.publicId;
  user.set("avatar", undefined);
  await user.save();

  if (previousPublicId) {
    await safeDeleteCloudinaryAsset(previousPublicId);
  }

  return toUserPublicDto(user);
}

export async function listMySessions(
  userId: string,
  currentSessionId: string,
): Promise<UserSessionDto[]> {
  const sessions = await UserSessionModel.find({
    userId: new mongoose.Types.ObjectId(userId),
    isRotated: false,
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  }).sort({ lastUsedAt: -1 });

  return sessions.map((s) => ({
    id: s._id.toString(),
    ...(s.deviceLabel ? { deviceLabel: s.deviceLabel } : {}),
    ...(s.userAgent ? { userAgent: s.userAgent } : {}),
    ...(s.ipAddress ? { ipAddress: s.ipAddress } : {}),
    lastUsedAt: s.lastUsedAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
    createdAt: s.createdAt.toISOString(),
    isCurrent: s._id.toString() === currentSessionId,
  }));
}

export async function revokeMySession(
  userId: string,
  sessionId: string,
): Promise<void> {
  const result = await UserSessionModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(sessionId),
      userId: new mongoose.Types.ObjectId(userId),
      revokedAt: { $exists: false },
    },
    { $set: { revokedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!result) {
    throw notFound("Active session not found");
  }
}

export async function lookupActiveMembers(
  search?: string,
  scope: "members" | "hackathon_team" = "members",
  limit = 20,
  role?: UserRole,
): Promise<Array<{ id: string; fullName: string; department?: string }>> {
  const scopeRoles: UserRole[] =
    scope === "hackathon_team"
      ? ["member", "core", "participant"]
      : ["member", "core"];
  const allowedRoles: UserRole[] = role
    ? scopeRoles.includes(role)
      ? [role]
      : []
    : scopeRoles;
  if (allowedRoles.length === 0) {
    return [];
  }
  const safeLimit = Math.min(Math.max(limit, 1), 25);
  const filter: QueryFilter<IUser> = {
    status: "active",
    role: { $in: allowedRoles },
  };
  if (search && search.trim().length > 0) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [{ fullName: regex }, { enrollmentNumber: regex }];
  }
  const users = await UserModel.find(filter)
    .select("_id fullName department")
    .sort({ fullName: 1 })
    .limit(safeLimit)
    .lean();

  return users.map((u) => ({
    id: u._id.toString(),
    fullName: u.fullName,
    ...(u.department ? { department: u.department } : {}),
  }));
}

export async function listUsersDirectory(query: {
  cursor?: string | undefined;
  limit: number;
  q?: string | undefined;
  search?: string | undefined;
  role?: UserRole | undefined;
  roles?: UserRole[] | undefined;
  status?: UserStatus | undefined;
}): Promise<{
  items: UserPublicDto[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const filter: QueryFilter<IUser> = {};
  if (query.cursor) {
    filter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) };
  }
  if (query.roles && query.roles.length > 0) {
    filter.role = { $in: query.roles };
  } else if (query.role) {
    filter.role = query.role;
  }
  if (query.status) {
    filter.status = query.status;
  }
  const searchTerm = query.q ?? query.search;
  if (searchTerm) {
    const escaped = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [
      { fullName: regex },
      { email: regex },
      { enrollmentNumber: regex },
    ];
  }

  const effectiveLimit = query.q
    ? Math.min(Math.max(query.limit, 1), 25)
    : query.limit;

  const docs = await UserModel.find(filter)
    .sort({ _id: -1 })
    .limit(effectiveLimit + 1);

  const hasMore = docs.length > effectiveLimit;
  const slice = hasMore ? docs.slice(0, effectiveLimit) : docs;
  const last = slice[slice.length - 1];

  return {
    items: slice.map(toUserPublicDto),
    nextCursor: hasMore && last ? last._id.toString() : null,
    hasMore,
  };
}

export async function adminUpdateUser(
  actorId: string,
  actorRole: UserRole,
  targetUserId: string,
  input: {
    role?: UserRole | undefined;
    status?: UserStatus | undefined;
    suspensionReason?: string | null | undefined;
  },
  meta: RequestMeta,
): Promise<UserPublicDto> {
  if (actorRole !== "admin" && actorRole !== "core") {
    throw forbidden();
  }

  return withTransaction(async (session) => {
    const target = await UserModel.findById(targetUserId).session(session);
    if (!target) {
      throw notFound("Target user not found");
    }

    if (actorRole === "core") {
      if (target.role === "admin" || target.role === "core") {
        throw forbidden("Core members cannot modify admin or core accounts");
      }
      if (input.role !== undefined && input.role !== target.role) {
        throw forbidden("Only admins can change user roles");
      }
    }

    const nextRole = input.role ?? target.role;
    const nextStatus = input.status ?? target.status;

    const isCurrentlyActiveAdmin =
      target.role === "admin" && target.status === "active";
    const willRemainActiveAdmin =
      nextRole === "admin" && nextStatus === "active";

    if (isCurrentlyActiveAdmin && !willRemainActiveAdmin) {
      const activeAdmins = await UserModel.countDocuments({
        role: "admin",
        status: "active",
      }).session(session);

      if (activeAdmins <= 1) {
        throw conflict("Cannot demote or deactivate the last active admin");
      }
    }

    const before = {
      role: target.role,
      status: target.status,
      ...(target.suspensionReason
        ? { suspensionReason: target.suspensionReason }
        : {}),
    };

    const roleOrStatusChanged =
      nextRole !== target.role || nextStatus !== target.status;

    target.role = nextRole;
    target.status = nextStatus;
    if (input.suspensionReason !== undefined) {
      if (
        input.suspensionReason === null ||
        input.suspensionReason.trim() === ""
      ) {
        target.set("suspensionReason", undefined);
      } else {
        target.suspensionReason = input.suspensionReason;
      }
    }

    if (roleOrStatusChanged) {
      target.tokenVersion += 1;
    }

    await target.save({ session });

    if (roleOrStatusChanged) {
      await UserSessionModel.updateMany(
        { userId: target._id, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } },
        { session },
      );
    }

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "USER_ADMIN_UPDATED",
        targetType: "User",
        targetId: target._id.toString(),
        before,
        after: {
          role: target.role,
          status: target.status,
          ...(target.suspensionReason
            ? { suspensionReason: target.suspensionReason }
            : {}),
        },
        ...(input.suspensionReason ? { reason: input.suspensionReason } : {}),
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return toUserPublicDto(target);
  });
}
