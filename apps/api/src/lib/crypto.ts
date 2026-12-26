import crypto from "node:crypto";
import argon2 from "argon2";
import jwt, { type SignOptions } from "jsonwebtoken";
import type { UserRole } from "@iot-club/shared";
import { getEnv } from "../config/env.js";

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  tokenVersion: number;
  sessionId: string;
}

export interface RefreshTokenPayload {
  sub: string;
  sessionId: string;
  tokenFamilyId: string;
  jti: string;
}

export interface QrTokenPayload {
  registrationId: string;
  eventId: string;
  userId: string;
  nonce: string;
}

export interface MembershipInvitePayload {
  purpose: "membership_invite";
  applicationId: string;
  email: string;
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(
  hash: string,
  plainPassword: string,
): Promise<boolean> {
  return argon2.verify(hash, plainPassword);
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function generateRandomToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString("hex");
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const env = getEnv();
  const options: SignOptions = {
    algorithm: "HS256",
    expiresIn: env.ACCESS_TOKEN_TTL as NonNullable<SignOptions["expiresIn"]>,
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const env = getEnv();
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
  });
  if (
    typeof decoded === "string" ||
    decoded["purpose"] !== undefined ||
    typeof decoded["sub"] !== "string" ||
    typeof decoded["role"] !== "string" ||
    typeof decoded["sessionId"] !== "string" ||
    typeof decoded["tokenVersion"] !== "number"
  ) {
    throw new Error("Invalid token payload");
  }
  return {
    sub: decoded["sub"],
    role: decoded["role"] as UserRole,
    tokenVersion: decoded["tokenVersion"],
    sessionId: decoded["sessionId"],
  };
}

export function signRefreshToken(payload: RefreshTokenPayload): string {
  const env = getEnv();
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    algorithm: "HS256",
    expiresIn: `${env.REFRESH_TOKEN_TTL_DAYS}d`,
  });
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const env = getEnv();
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET, {
    algorithms: ["HS256"],
  });
  if (typeof decoded === "string") {
    throw new Error("Invalid refresh token payload");
  }
  return {
    sub: String(decoded["sub"]),
    sessionId: String(decoded["sessionId"]),
    tokenFamilyId: String(decoded["tokenFamilyId"]),
    jti: String(decoded["jti"]),
  };
}

export function signQrToken(payload: QrTokenPayload, expiresAt: Date): string {
  const env = getEnv();
  const ttlSeconds = Math.max(
    60,
    Math.floor((expiresAt.getTime() - Date.now()) / 1000),
  );
  return jwt.sign(payload, env.QR_SIGNING_SECRET, {
    algorithm: "HS256",
    expiresIn: ttlSeconds,
  });
}

export function verifyQrToken(token: string): QrTokenPayload {
  const env = getEnv();
  const decoded = jwt.verify(token, env.QR_SIGNING_SECRET, {
    algorithms: ["HS256"],
  });
  if (typeof decoded === "string") {
    throw new Error("Invalid QR token payload");
  }
  return {
    registrationId: String(decoded["registrationId"]),
    eventId: String(decoded["eventId"]),
    userId: String(decoded["userId"]),
    nonce: String(decoded["nonce"]),
  };
}

export function signMembershipInviteToken(input: {
  applicationId: string;
  email: string;
}): string {
  const env = getEnv();
  return jwt.sign(
    {
      purpose: "membership_invite",
      applicationId: input.applicationId,
      email: input.email.trim().toLowerCase(),
    },
    env.JWT_ACCESS_SECRET,
    { algorithm: "HS256", expiresIn: "30d" },
  );
}

export function verifyMembershipInviteToken(
  token: string,
): MembershipInvitePayload {
  const env = getEnv();
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
  });
  if (
    typeof decoded === "string" ||
    decoded["purpose"] !== "membership_invite" ||
    !decoded["applicationId"] ||
    !decoded["email"]
  ) {
    throw new Error("Invalid membership invite token");
  }
  return {
    purpose: "membership_invite",
    applicationId: String(decoded["applicationId"]),
    email: String(decoded["email"]).trim().toLowerCase(),
  };
}
