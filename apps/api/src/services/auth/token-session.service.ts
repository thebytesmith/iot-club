import mongoose, { type ClientSession } from "mongoose";
import { getEnv } from "../../config/env.js";
import { withTransaction } from "../../db/connection.js";
import { UserSessionModel } from "../../db/models/user-session.model.js";
import { UserModel, type IUser } from "../../db/models/user.model.js";
import {
  generateRandomToken,
  sha256Hex,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../../lib/crypto.js";
import { unauthorized } from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import {
  toUserPublicDto,
  type AuthTokenBundle,
  type RequestMeta,
} from "./auth-shared.js";

export function getRefreshExpiryDate(): Date {
  const env = getEnv();
  return new Date(
    Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  );
}

export async function issueUserSessionTokens(
  user: IUser,
  meta: RequestMeta,
  session?: ClientSession,
): Promise<AuthTokenBundle> {
  const expiresAt = getRefreshExpiryDate();
  const tokenFamilyId = generateRandomToken(16);
  const jti = generateRandomToken(16);
  const sessionId = new mongoose.Types.ObjectId();

  const refreshToken = signRefreshToken({
    sub: user._id.toString(),
    sessionId: sessionId.toString(),
    tokenFamilyId,
    jti,
  });

  await UserSessionModel.create(
    [
      {
        _id: sessionId,
        userId: user._id,
        tokenFamilyId,
        refreshTokenHash: sha256Hex(refreshToken),
        isRotated: false,
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        lastUsedAt: new Date(),
        expiresAt,
      },
    ],
    session ? { session } : undefined,
  );

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    tokenVersion: user.tokenVersion,
    sessionId: sessionId.toString(),
  });

  return {
    accessToken,
    refreshToken,
    refreshExpiresAt: expiresAt,
    user: toUserPublicDto(user),
  };
}

export async function refreshUserSession(
  rawRefreshToken: string,
  meta: RequestMeta,
): Promise<AuthTokenBundle> {
  try {
    verifyRefreshToken(rawRefreshToken);
  } catch {
    throw unauthorized("Invalid or expired refresh token");
  }

  const tokenHash = sha256Hex(rawRefreshToken);
  const existingSession = await UserSessionModel.findOne({
    refreshTokenHash: tokenHash,
  });

  if (!existingSession) {
    throw unauthorized("Refresh session not found");
  }

  if (existingSession.isRotated || existingSession.revokedAt) {
    await UserSessionModel.updateMany(
      {
        tokenFamilyId: existingSession.tokenFamilyId,
        revokedAt: { $exists: false },
      },
      { $set: { revokedAt: new Date() } },
    );

    await recordAuditLog({
      actorId: existingSession.userId.toString(),
      action: "TOKEN_REUSE_DETECTED",
      targetType: "UserSession",
      targetId: existingSession._id.toString(),
      after: { tokenFamilyId: existingSession.tokenFamilyId },
      reason: "Rotated or revoked refresh token presented",
      requestId: meta.requestId,
      ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
      ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
    });

    throw unauthorized("Session compromised; all tokens in family revoked");
  }

  if (existingSession.expiresAt <= new Date()) {
    throw unauthorized("Refresh session expired");
  }

  const user = await UserModel.findById(existingSession.userId);
  if (!user || user.status !== "active") {
    throw unauthorized("Account is not active");
  }

  const nextExpiresAt = getRefreshExpiryDate();
  const nextSessionId = new mongoose.Types.ObjectId();
  const nextRefreshToken = signRefreshToken({
    sub: user._id.toString(),
    sessionId: nextSessionId.toString(),
    tokenFamilyId: existingSession.tokenFamilyId,
    jti: generateRandomToken(16),
  });

  await withTransaction(async (session) => {
    const rotated = await UserSessionModel.findOneAndUpdate(
      {
        _id: existingSession._id,
        isRotated: false,
        revokedAt: { $exists: false },
      },
      { $set: { isRotated: true, lastUsedAt: new Date() } },
      { session, returnDocument: "after" },
    );

    if (!rotated) {
      throw unauthorized("Refresh token already rotated");
    }

    await UserSessionModel.create(
      [
        {
          _id: nextSessionId,
          userId: user._id,
          tokenFamilyId: existingSession.tokenFamilyId,
          refreshTokenHash: sha256Hex(nextRefreshToken),
          isRotated: false,
          ...(existingSession.deviceLabel
            ? { deviceLabel: existingSession.deviceLabel }
            : {}),
          ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
          ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
          lastUsedAt: new Date(),
          expiresAt: nextExpiresAt,
        },
      ],
      { session },
    );
  });

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    tokenVersion: user.tokenVersion,
    sessionId: nextSessionId.toString(),
  });

  return {
    accessToken,
    refreshToken: nextRefreshToken,
    refreshExpiresAt: nextExpiresAt,
    user: toUserPublicDto(user),
  };
}

export async function logoutSession(
  rawRefreshToken: string | undefined,
): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }
  const tokenHash = sha256Hex(rawRefreshToken);
  await UserSessionModel.updateOne(
    { refreshTokenHash: tokenHash, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } },
  );
}
