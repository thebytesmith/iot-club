import {
  hasSpecificEligibility,
  normalizeEligibilityScope,
  type EventRegistrationDto,
  type ParticipationMode,
  type UserRole,
} from "@iot-club/shared";
import { withTransaction } from "../db/connection.js";
import { EventModel } from "../db/models/event.model.js";
import { UserModel } from "../db/models/user.model.js";
import {
  mediaStorage,
  safeDeleteCloudinaryAsset,
  type UploadedMediaAsset,
} from "../lib/cloudinary.js";
import { generateRandomToken, hashPassword } from "../lib/crypto.js";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
} from "../lib/errors.js";
import { assertValidRasterImage } from "../lib/image-validation.js";
import {
  issueUserSessionTokens,
  type AuthTokenBundle,
  type RequestMeta,
} from "./auth.service.js";
import {
  cleanParticipationDetails,
  createEventRegistrationInTx,
} from "./registration-core.service.js";
import { notifyCoreTeamPaymentPending } from "./shared/core-payment-notification.service.js";
import { validateAndNormalizeMember } from "./shared/eligibility-validation.helper.js";

export async function participateInEvent(
  actor: { userId: string; role: UserRole } | undefined,
  eventId: string,
  input: {
    fullName?: string | undefined;
    email?: string | undefined;
    password?: string | undefined;
    phone?: string | undefined;
    organization?: string | undefined;
    college?: string | undefined;
    department?: string | undefined;
    branch?: string | undefined;
    year?: number | undefined;
    enrollmentNumber?: string | undefined;
    participationMode?: ParticipationMode | undefined;
    teamName?: string | undefined;
    projectIdea?: string | undefined;
    notes?: string | undefined;
    utrNumber?: string | undefined;
    nonRefundableAccepted?: boolean | undefined;
    eligibilityConfirmed?: boolean | undefined;
    customAnswers?: Record<string, string | boolean> | undefined;
  },
  meta: RequestMeta,
  screenshotBuffer?: Buffer,
): Promise<{
  registration: EventRegistrationDto;
  authBundle: AuthTokenBundle | null;
}> {
  if (actor?.role === "admin" || actor?.role === "core") {
    throw forbidden(
      "Club organizers can't register as participants for this event.",
    );
  }
  let uploadedScreenshot: UploadedMediaAsset | undefined;
  if (screenshotBuffer) {
    assertValidRasterImage(screenshotBuffer);
    uploadedScreenshot = await mediaStorage.uploadImage(
      screenshotBuffer,
      "payments",
    );
  }
  const details = cleanParticipationDetails(input);

  if (actor) {
    try {
      const registration = await withTransaction(async (session) =>
        createEventRegistrationInTx(
          session,
          actor.userId,
          eventId,
          meta,
          details,
          input.utrNumber,
          input.nonRefundableAccepted,
          input.customAnswers,
          uploadedScreenshot,
          {
            actorRole: actor.role,
            eligibilityConfirmed: input.eligibilityConfirmed,
          },
        ),
      );
      if (registration.paymentStatus === "pending_verification") {
        const [ev, usr] = await Promise.all([
          EventModel.findById(eventId).select("title feeAmount").lean(),
          UserModel.findById(actor.userId).select("fullName email").lean(),
        ]);
        if (ev && usr) {
          await notifyCoreTeamPaymentPending({
            entityType: "event",
            entityId: eventId,
            recordId: registration.id,
            title: ev.title,
            participantName: usr.fullName,
            participantEmail: usr.email,
            utrNumber: registration.utrNumber,
            feeAmount: ev.feeAmount,
            requestId: meta.requestId,
          });
        }
      }
      return { registration, authBundle: null };
    } catch (err) {
      if (uploadedScreenshot) {
        await safeDeleteCloudinaryAsset(
          uploadedScreenshot.publicId,
          meta.requestId,
        );
      }
      throw err;
    }
  }

  const fullName = input.fullName?.trim() ?? "";
  const email = input.email?.trim().toLowerCase() ?? "";
  if (fullName.length < 2 || !email) {
    throw badRequest("Full name and email are required to participate");
  }

  const eventDoc = await EventModel.findById(eventId).lean();
  if (!eventDoc) {
    throw notFound("Event not found");
  }
  if (normalizeEligibilityScope(eventDoc.eligibility) === "members_only") {
    throw forbidden("Only IoT Club members can register for this event.");
  }
  const normalizedGuest = validateAndNormalizeMember({
    config: {
      eligibility: eventDoc.eligibility,
      allowedColleges: eventDoc.allowedColleges,
      allowedDepartments: eventDoc.allowedDepartments,
    },
    member: {
      fullName,
      email,
      phone: details?.phone,
      enrollmentNumber: details?.enrollmentNumber,
      college: details?.college,
      department: details?.department ?? details?.organization,
      branch: details?.branch,
      year: details?.year,
    },
    strict: true,
  });
  const normalizedDetails = details
    ? {
        ...details,
        ...(normalizedGuest.college ? { college: normalizedGuest.college } : {}),
        ...(normalizedGuest.department
          ? { department: normalizedGuest.department }
          : {}),
        ...(normalizedGuest.branch ? { branch: normalizedGuest.branch } : {}),
        ...(normalizedGuest.phone ? { phone: normalizedGuest.phone } : {}),
        ...(normalizedGuest.enrollmentNumber
          ? { enrollmentNumber: normalizedGuest.enrollmentNumber }
          : {}),
      }
    : undefined;
  if (hasSpecificEligibility(eventDoc) && input.eligibilityConfirmed !== true) {
    throw badRequest("Please tick the confirmation box before registering.");
  }

  const rawPassword = input.password?.trim() ?? "";
  if (rawPassword.length < 10) {
    throw badRequest(
      "Create a password (min 10 characters) to access your participant account",
    );
  }

  const existingUser = await UserModel.findOne({ email }).lean();
  if (existingUser) {
    throw conflict(
      "An account with this email already exists. Please sign in first to register for this event.",
    );
  }

  const passwordHash = await hashPassword(
    rawPassword.length >= 10 ? rawPassword : generateRandomToken(24),
  );

  try {
    const txResult = await withTransaction(async (session) => {
      const createdUsers = await UserModel.create(
        [
          {
            fullName,
            email,
            passwordHash,
            ...(normalizedDetails?.organization
              ? { department: normalizedDetails.organization }
              : {}),
            role: "participant",
            status: "active",
            tokenVersion: 0,
          },
        ],
        { session },
      );
      const participantUser = createdUsers[0];
      if (!participantUser) {
        throw new Error("Failed to create participant record");
      }

      const registration = await createEventRegistrationInTx(
        session,
        participantUser._id.toString(),
        eventId,
        meta,
        normalizedDetails,
        input.utrNumber,
        input.nonRefundableAccepted,
        input.customAnswers,
        uploadedScreenshot,
        {
          actorRole: "participant",
          eligibilityConfirmed: input.eligibilityConfirmed,
        },
      );

      const authBundle =
        rawPassword.length >= 10
          ? await issueUserSessionTokens(participantUser, meta, session)
          : null;

      return { registration, authBundle };
    });

    if (txResult.registration.paymentStatus === "pending_verification") {
      await notifyCoreTeamPaymentPending({
        entityType: "event",
        entityId: eventId,
        recordId: txResult.registration.id,
        title: eventDoc.title,
        participantName: fullName,
        participantEmail: email,
        utrNumber: txResult.registration.utrNumber,
        feeAmount: eventDoc.feeAmount,
        requestId: meta.requestId,
      });
    }

    return txResult;
  } catch (err) {
    if (uploadedScreenshot) {
      await safeDeleteCloudinaryAsset(
        uploadedScreenshot.publicId,
        meta.requestId,
      );
    }
    throw err;
  }
}
