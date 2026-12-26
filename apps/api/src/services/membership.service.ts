import mongoose, { type QueryFilter } from "mongoose";
import {
  computeEffectiveYearOfStudy,
  getCurrentAcademicStartYear,
  type MembershipApplicationDto,
  type MembershipApplicationStatus,
  type UserRole,
  type WhitelistedEmailDto,
} from "@iot-club/shared";
import { getEnv } from "../config/env.js";
import { getLogger } from "../config/logger.js";
import { withTransaction } from "../db/connection.js";
import {
  MembershipApplicationModel,
  type IMembershipApplication,
} from "../db/models/membership-application.model.js";
import { UserSessionModel } from "../db/models/user-session.model.js";
import { UserModel } from "../db/models/user.model.js";
import {
  WhitelistedEmailModel,
  type IWhitelistedEmail,
} from "../db/models/whitelisted-email.model.js";
import { emailService, escapeHtml } from "../services/email.service.js";
import { signMembershipInviteToken } from "../lib/crypto.js";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import { recordAuditLog } from "./audit.service.js";
import type { RequestMeta } from "./auth.service.js";

function toApplicationDto(
  doc: IMembershipApplication,
): MembershipApplicationDto {
  const academicYear = doc.yearOfStudyAcademicYear;
  return {
    id: doc._id.toString(),
    fullName: doc.fullName,
    email: doc.email,
    enrollmentNumber: doc.enrollmentNumber,
    ...(doc.department ? { department: doc.department } : {}),
    yearOfStudy: computeEffectiveYearOfStudy(doc.yearOfStudy, academicYear),
    yearOfStudyAcademicYear: academicYear,
    interestCategory: doc.interestCategory,
    interestSubCategory: doc.interestSubCategory,
    ...(doc.statement ? { statement: doc.statement } : {}),
    status: doc.status,
    ...(doc.reviewedBy ? { reviewedBy: doc.reviewedBy.toString() } : {}),
    ...(doc.reviewedAt ? { reviewedAt: doc.reviewedAt.toISOString() } : {}),
    ...(doc.reviewNote ? { reviewNote: doc.reviewNote } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toWhitelistDto(doc: IWhitelistedEmail): WhitelistedEmailDto {
  return {
    id: doc._id.toString(),
    email: doc.email,
    source: doc.source,
    ...(doc.applicationId
      ? { applicationId: doc.applicationId.toString() }
      : {}),
    addedBy: doc.addedBy.toString(),
    ...(doc.note ? { note: doc.note } : {}),
    ...(doc.usedAt ? { usedAt: doc.usedAt.toISOString() } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function submitMembershipApplication(input: {
  fullName: string;
  email: string;
  enrollmentNumber: string;
  department?: string | undefined;
  yearOfStudy: number;
  interestCategory: string;
  interestSubCategory: string;
  statement?: string | undefined;
  agreedToGuidelines: true;
}): Promise<MembershipApplicationDto> {
  const email = input.email.trim().toLowerCase();
  const normalizedEnrollment = input.enrollmentNumber.trim().toUpperCase();

  const existingUser = await UserModel.findOne({ email }).lean();
  if (existingUser && existingUser.role !== "participant") {
    throw conflict(
      "An account with this email is already registered. Please sign in instead.",
    );
  }

  const existingEnrollmentUser = await UserModel.findOne({
    enrollmentNumber: normalizedEnrollment,
  }).lean();
  if (
    existingEnrollmentUser &&
    (!existingUser ||
      existingEnrollmentUser._id.toString() !== existingUser._id.toString())
  ) {
    throw conflict(
      "This enrollment number is already linked to an existing member account.",
    );
  }

  const existingWhitelist = await WhitelistedEmailModel.findOne({
    email,
  }).lean();
  if (existingWhitelist) {
    throw conflict(
      "Your email is already approved. Head to the Register page to create your account.",
    );
  }

  const existingPending = await MembershipApplicationModel.findOne({
    email,
    status: "pending",
  }).lean();
  if (existingPending) {
    throw conflict(
      "A membership application for this email is already pending admin review.",
    );
  }

  const academicStartYear = getCurrentAcademicStartYear();

  const created = await MembershipApplicationModel.create({
    fullName: input.fullName.trim(),
    email,
    enrollmentNumber: normalizedEnrollment,
    ...(input.department && input.department.trim().length > 0
      ? { department: input.department.trim() }
      : {}),
    yearOfStudy: input.yearOfStudy,
    yearOfStudyAcademicYear: academicStartYear,
    interestCategory: input.interestCategory.trim(),
    interestSubCategory: input.interestSubCategory.trim(),
    ...(input.statement && input.statement.trim().length > 0
      ? { statement: input.statement.trim() }
      : {}),
    agreedToGuidelines: true,
    status: "pending",
  });

  return toApplicationDto(created);
}

export async function listMembershipApplications(
  actorRole: UserRole,
  query: {
    cursor?: string | undefined;
    limit: number;
    status?: MembershipApplicationStatus | undefined;
    search?: string | undefined;
  },
): Promise<{
  items: MembershipApplicationDto[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can view membership applications");
  }

  const filter: QueryFilter<IMembershipApplication> = {};
  if (query.cursor) {
    filter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) };
  }
  if (query.status) {
    filter.status = query.status;
  }
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [
      { fullName: regex },
      { email: regex },
      { enrollmentNumber: regex },
      { interestCategory: regex },
    ];
  }

  const docs = await MembershipApplicationModel.find(filter)
    .sort({ _id: -1 })
    .limit(query.limit + 1);
  const hasMore = docs.length > query.limit;
  const slice = hasMore ? docs.slice(0, query.limit) : docs;
  const last = slice[slice.length - 1];

  return {
    items: slice.map(toApplicationDto),
    nextCursor: hasMore && last ? last._id.toString() : null,
    hasMore,
  };
}

export async function reviewMembershipApplication(
  actorId: string,
  actorRole: UserRole,
  applicationId: string,
  input: {
    status: "approved" | "rejected";
    reviewNote?: string | undefined;
  },
  meta: RequestMeta,
): Promise<MembershipApplicationDto> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can review membership applications");
  }

  const reviewed = await withTransaction(async (session) => {
    const app =
      await MembershipApplicationModel.findById(applicationId).session(session);
    if (!app) {
      throw notFound("Membership application not found");
    }
    if (app.status !== "pending") {
      throw conflict("This application has already been reviewed");
    }

    const beforeStatus = app.status;
    app.status = input.status;
    app.reviewedBy = new mongoose.Types.ObjectId(actorId);
    app.reviewedAt = new Date();
    if (input.reviewNote && input.reviewNote.trim().length > 0) {
      app.reviewNote = input.reviewNote.trim();
    }
    await app.save({ session });

    if (input.status === "approved") {
      const existingParticipant = await UserModel.findOne({
        email: app.email,
      }).session(session);

      if (existingParticipant && existingParticipant.role === "participant") {
        existingParticipant.role = "member";
        existingParticipant.enrollmentNumber = app.enrollmentNumber;
        if (app.department && !existingParticipant.department) {
          existingParticipant.department = app.department;
        }
        existingParticipant.yearOfStudy = app.yearOfStudy;
        existingParticipant.yearOfStudyAcademicYear =
          app.yearOfStudyAcademicYear;
        existingParticipant.track = app.interestCategory;
        existingParticipant.focusArea = app.interestSubCategory;
        existingParticipant.tokenVersion += 1;
        await existingParticipant.save({ session });
        await UserSessionModel.updateMany(
          { userId: existingParticipant._id, revokedAt: { $exists: false } },
          { $set: { revokedAt: new Date() } },
          { session },
        );
      }

      await WhitelistedEmailModel.findOneAndUpdate(
        { email: app.email },
        {
          $setOnInsert: {
            email: app.email,
            source: "application",
            applicationId: app._id,
            addedBy: new mongoose.Types.ObjectId(actorId),
            note: `Approved application (${app.interestCategory})`,
            ...(existingParticipant && existingParticipant.role === "member"
              ? { usedAt: new Date() }
              : {}),
          },
        },
        { upsert: true, returnDocument: "after", session },
      );
    }

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action:
          input.status === "approved"
            ? "MEMBERSHIP_APPLICATION_APPROVED"
            : "MEMBERSHIP_APPLICATION_REJECTED",
        targetType: "MembershipApplication",
        targetId: app._id.toString(),
        before: { status: beforeStatus, email: app.email },
        after: { status: app.status, email: app.email },
        ...(app.reviewNote ? { reason: app.reviewNote } : {}),
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return app;
  });

  if (reviewed.status === "approved") {
    const env = getEnv();
    const inviteToken = signMembershipInviteToken({
      applicationId: reviewed._id.toString(),
      email: reviewed.email,
    });
    const registerUrl = `${env.APP_BASE_URL}/register?token=${encodeURIComponent(
      inviteToken,
    )}`;
    try {
      await emailService.sendMail({
        to: reviewed.email,
        toName: reviewed.fullName,
        requestId: meta.requestId,
        subject: "IoT Club - Membership Application Approved",
        text: `Hi ${reviewed.fullName},\n\nYour IoT Club membership application has been approved. You're ready to create your member account.\n\nComplete your account setup here: ${registerUrl}`,
        html: `<p>Hi ${escapeHtml(reviewed.fullName)},</p><p>Your IoT Club membership application has been approved. You're ready to create your member account.</p><p><a href="${escapeHtml(registerUrl)}">Create your member account</a></p>`,
      });
    } catch (err) {
      getLogger().error(
        {
          err,
          requestId: meta.requestId,
          email: reviewed.email,
          applicationId: reviewed._id.toString(),
        },
        "Membership approved, but failed to deliver approval email",
      );
    }
  }

  return toApplicationDto(reviewed);
}

export async function listWhitelistedEmails(
  actorRole: UserRole,
  query: {
    cursor?: string | undefined;
    limit: number;
    search?: string | undefined;
  },
): Promise<{
  items: WhitelistedEmailDto[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can view approved email addresses");
  }

  const filter: QueryFilter<IWhitelistedEmail> = {};
  if (query.cursor) {
    filter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) };
  }
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.email = new RegExp(escaped, "i");
  }

  const docs = await WhitelistedEmailModel.find(filter)
    .sort({ _id: -1 })
    .limit(query.limit + 1);
  const hasMore = docs.length > query.limit;
  const slice = hasMore ? docs.slice(0, query.limit) : docs;
  const last = slice[slice.length - 1];

  return {
    items: slice.map(toWhitelistDto),
    nextCursor: hasMore && last ? last._id.toString() : null,
    hasMore,
  };
}

export async function addWhitelistedEmail(
  actorId: string,
  actorRole: UserRole,
  input: { email: string; note?: string | undefined },
  meta: RequestMeta,
): Promise<WhitelistedEmailDto> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can manage approved email addresses");
  }

  const email = input.email.trim().toLowerCase();

  return withTransaction(async (session) => {
    const existingUser = await UserModel.findOne({ email })
      .session(session)
      .lean();
    if (existingUser) {
      throw conflict("An account with this email is already registered");
    }

    const existingWhitelist = await WhitelistedEmailModel.findOne({ email })
      .session(session)
      .lean();
    if (existingWhitelist) {
      throw conflict("This email is already approved");
    }

    const created = await WhitelistedEmailModel.create(
      [
        {
          email,
          source: "manual",
          addedBy: new mongoose.Types.ObjectId(actorId),
          ...(input.note && input.note.trim().length > 0
            ? { note: input.note.trim() }
            : {}),
        },
      ],
      { session },
    );

    const doc = created[0];
    if (!doc) {
      throw new Error("Failed to add approved email");
    }

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "EMAIL_WHITELISTED",
        targetType: "WhitelistedEmail",
        targetId: doc._id.toString(),
        after: { email: doc.email, source: doc.source },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return toWhitelistDto(doc);
  });
}

export async function removeWhitelistedEmail(
  actorId: string,
  actorRole: UserRole,
  whitelistId: string,
  meta: RequestMeta,
): Promise<void> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can remove approved email addresses");
  }

  await withTransaction(async (session) => {
    const entry =
      await WhitelistedEmailModel.findById(whitelistId).session(session);
    if (!entry) {
      throw notFound("Approved email not found");
    }
    if (entry.usedAt) {
      throw conflict(
        "This approved email has already been used to create an account and can't be removed.",
      );
    }

    await entry.deleteOne({ session });

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "EMAIL_WHITELIST_REMOVED",
        targetType: "WhitelistedEmail",
        targetId: entry._id.toString(),
        before: { email: entry.email, source: entry.source },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );
  });
}
