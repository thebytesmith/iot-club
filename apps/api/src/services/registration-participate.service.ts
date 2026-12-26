import type {
  EventRegistrationDto,
  ParticipationMode,
  UserRole,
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

export async function participateInEvent(
  actor: { userId: string; role: UserRole } | undefined,
  eventId: string,
  input: {
    fullName?: string | undefined;
    email?: string | undefined;
    password?: string | undefined;
    phone?: string | undefined;
    organization?: string | undefined;
    enrollmentNumber?: string | undefined;
    participationMode?: ParticipationMode | undefined;
    teamName?: string | undefined;
    projectIdea?: string | undefined;
    notes?: string | undefined;
    utrNumber?: string | undefined;
    nonRefundableAccepted?: boolean | undefined;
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
      "Admin and core staff cannot register as event attendees",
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
        ),
      );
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
    return await withTransaction(async (session) => {
      const createdUsers = await UserModel.create(
        [
          {
            fullName,
            email,
            passwordHash,
            ...(details?.organization
              ? { department: details.organization }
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
        details,
        input.utrNumber,
        input.nonRefundableAccepted,
        input.customAnswers,
        uploadedScreenshot,
      );

      const authBundle =
        rawPassword.length >= 10
          ? await issueUserSessionTokens(participantUser, meta, session)
          : null;

      return { registration, authBundle };
    });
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
