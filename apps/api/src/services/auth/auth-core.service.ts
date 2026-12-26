import mongoose from "mongoose";
import {
  computeEffectiveYearOfStudy,
  getCurrentAcademicStartYear,
  type MembershipInviteDetailsDto,
} from "@iot-club/shared";
import { withTransaction } from "../../db/connection.js";
import { MembershipApplicationModel } from "../../db/models/membership-application.model.js";
import { UserSessionModel } from "../../db/models/user-session.model.js";
import { UserModel } from "../../db/models/user.model.js";
import { WhitelistedEmailModel } from "../../db/models/whitelisted-email.model.js";
import {
  generateRandomToken,
  hashPassword,
  sha256Hex,
  signAccessToken,
  signRefreshToken,
  verifyMembershipInviteToken,
  verifyPassword,
} from "../../lib/crypto.js";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized,
} from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import {
  toUserPublicDto,
  type AuthTokenBundle,
  type RequestMeta,
} from "./auth-shared.js";
import {
  getRefreshExpiryDate,
  issueUserSessionTokens,
} from "./token-session.service.js";

export async function getMembershipInviteDetails(
  token: string,
): Promise<MembershipInviteDetailsDto> {
  let payload;
  try {
    payload = verifyMembershipInviteToken(token);
  } catch {
    throw unauthorized("Invalid or expired membership invite link");
  }

  const [whitelistEntry, existingUser, app] = await Promise.all([
    WhitelistedEmailModel.findOne({ email: payload.email }).lean(),
    UserModel.findOne({ email: payload.email }).lean(),
    MembershipApplicationModel.findById(payload.applicationId).lean(),
  ]);

  if (!whitelistEntry) {
    throw forbidden("Your email isn't approved for account setup yet.");
  }
  if (existingUser) {
    throw conflict("An account with this email is already registered");
  }
  if (!app || app.status !== "approved" || app.email !== payload.email) {
    throw notFound("Approved membership application not found");
  }

  return {
    email: app.email,
    fullName: app.fullName,
    enrollmentNumber: app.enrollmentNumber,
    ...(app.department ? { department: app.department } : {}),
    yearOfStudy: computeEffectiveYearOfStudy(
      app.yearOfStudy,
      app.yearOfStudyAcademicYear,
    ),
    track: app.interestCategory,
    focusArea: app.interestSubCategory,
  };
}

export async function registerUser(
  input: {
    fullName?: string | undefined;
    email: string;
    password: string;
    enrollmentNumber: string;
    department: string;
    yearOfStudy: number;
    graduationYear?: number | undefined;
  },
  meta: RequestMeta,
): Promise<AuthTokenBundle> {
  const existingEmail = await UserModel.findOne({ email: input.email }).lean();
  if (existingEmail) {
    throw conflict("An account with this email already exists");
  }

  const approvedApp = await MembershipApplicationModel.findOne({
    email: input.email,
    status: "approved",
  })
    .sort({ _id: -1 })
    .lean();

  const resolvedFullName =
    input.fullName && input.fullName.trim().length > 0
      ? input.fullName.trim()
      : approvedApp?.fullName;

  if (!resolvedFullName || resolvedFullName.length < 2) {
    throw badRequest("Full name is required");
  }

  const rawEnrollment = input.enrollmentNumber.trim().toUpperCase();
  const existingEnroll = await UserModel.findOne({
    enrollmentNumber: rawEnrollment,
  }).lean();
  if (existingEnroll) {
    throw conflict("An account with this enrollment number already exists");
  }

  const passwordHash = await hashPassword(input.password);
  const resolvedDepartment = input.department.trim();
  const resolvedYearOfStudy = input.yearOfStudy;
  const resolvedYearAcademicYear = getCurrentAcademicStartYear();
  const resolvedTrack = approvedApp?.interestCategory;
  const resolvedFocusArea = approvedApp?.interestSubCategory;

  return withTransaction(async (session) => {
    const whitelistEntry = await WhitelistedEmailModel.findOne({
      email: input.email,
    }).session(session);
    if (!whitelistEntry) {
      throw forbidden(
        "Your email isn't approved for registration yet. Submit a membership application and wait for admin approval.",
      );
    }

    if (!whitelistEntry.usedAt) {
      whitelistEntry.usedAt = new Date();
      await whitelistEntry.save({ session });
    }

    const createdUsers = await UserModel.create(
      [
        {
          fullName: resolvedFullName,
          email: input.email,
          passwordHash,
          enrollmentNumber: rawEnrollment,
          department: resolvedDepartment,
          yearOfStudy: resolvedYearOfStudy,
          yearOfStudyAcademicYear: resolvedYearAcademicYear,
          ...(resolvedTrack ? { track: resolvedTrack } : {}),
          ...(resolvedFocusArea ? { focusArea: resolvedFocusArea } : {}),
          ...(input.graduationYear !== undefined
            ? { graduationYear: input.graduationYear }
            : {}),
          role: "member",
          status: "active",
          tokenVersion: 0,
        },
      ],
      { session },
    );

    const user = createdUsers[0];
    if (!user) {
      throw new Error("Failed to create user");
    }

    const bundle = await issueUserSessionTokens(user, meta, session);

    await recordAuditLog(
      {
        actorId: user._id.toString(),
        actorRole: user.role,
        action: "USER_REGISTERED",
        targetType: "User",
        targetId: user._id.toString(),
        after: { email: user.email, role: user.role, status: user.status },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return bundle;
  });
}

export async function registerParticipantUser(
  input: {
    fullName: string;
    email: string;
    password: string;
    phone?: string | undefined;
    department?: string | undefined;
  },
  meta: RequestMeta,
): Promise<AuthTokenBundle> {
  const email = input.email.trim().toLowerCase();
  const existingEmail = await UserModel.findOne({ email }).lean();
  if (existingEmail) {
    throw conflict(
      "An account with this email already exists. Please sign in instead.",
    );
  }

  const passwordHash = await hashPassword(input.password);

  return withTransaction(async (session) => {
    const createdUsers = await UserModel.create(
      [
        {
          fullName: input.fullName.trim(),
          email,
          passwordHash,
          ...(input.department && input.department.trim().length > 0
            ? { department: input.department.trim() }
            : {}),
          role: "participant",
          status: "active",
          tokenVersion: 0,
        },
      ],
      { session },
    );

    const user = createdUsers[0];
    if (!user) {
      throw new Error("Failed to create participant account");
    }

    const bundle = await issueUserSessionTokens(user, meta, session);

    await recordAuditLog(
      {
        actorId: user._id.toString(),
        actorRole: user.role,
        action: "PARTICIPANT_REGISTERED",
        targetType: "User",
        targetId: user._id.toString(),
        after: { email: user.email, role: user.role, status: user.status },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return bundle;
  });
}

const TIMING_EQUALIZATION_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export async function loginUser(
  input: {
    email: string;
    password: string;
    deviceLabel?: string | undefined;
  },
  meta: RequestMeta,
): Promise<AuthTokenBundle> {
  const user = await UserModel.findOne({ email: input.email });
  if (!user) {
    try {
      await verifyPassword(TIMING_EQUALIZATION_HASH, input.password);
    } catch {
      // Constant-time equalization against account enumeration
    }
    throw unauthorized("Invalid email or password");
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid || user.status !== "active") {
    throw unauthorized("Invalid email or password");
  }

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

  await UserSessionModel.create({
    _id: sessionId,
    userId: user._id,
    tokenFamilyId,
    refreshTokenHash: sha256Hex(refreshToken),
    isRotated: false,
    ...(input.deviceLabel ? { deviceLabel: input.deviceLabel } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
    ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
    lastUsedAt: new Date(),
    expiresAt,
  });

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
