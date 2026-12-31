import mongoose, { type ClientSession } from "mongoose";
import {
  formatDepartmentRestrictionError,
  hasSpecificEligibility,
  resolveAllowedDepartment,
  UPI_REFERENCE_ERROR,
  UPI_REFERENCE_REGEX,
  type EventParticipationDetailsDto,
  type EventRegistrationDto,
  type EventRegistrationFieldDto,
  type ParticipationMode,
  type UserRole,
} from "@iot-club/shared";
import { EventRegistrationModel } from "../db/models/event-registration.model.js";
import { EventModel } from "../db/models/event.model.js";
import { UserModel } from "../db/models/user.model.js";
import { type UploadedMediaAsset } from "../lib/cloudinary.js";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  validationError,
} from "../lib/errors.js";
import { recordAuditLog } from "./audit.service.js";
import type { RequestMeta } from "./auth.service.js";
import { toRegistrationDto } from "./registration-queries.service.js";

const MAX_REGISTRATION_ATTEMPTS_PER_EVENT = 3;

export function cleanParticipationDetails(input?: {
  phone?: string | undefined;
  organization?: string | undefined;
  enrollmentNumber?: string | undefined;
  participationMode?: ParticipationMode | undefined;
  teamName?: string | undefined;
  projectIdea?: string | undefined;
  notes?: string | undefined;
}): EventParticipationDetailsDto | undefined {
  if (!input) return undefined;
  const details: EventParticipationDetailsDto = {};
  if (input.phone?.trim()) details.phone = input.phone.trim();
  if (input.organization?.trim())
    details.organization = input.organization.trim();
  if (input.enrollmentNumber?.trim()) {
    details.enrollmentNumber = input.enrollmentNumber.trim().toUpperCase();
  }
  if (input.participationMode)
    details.participationMode = input.participationMode;
  if (input.teamName?.trim()) details.teamName = input.teamName.trim();
  if (input.projectIdea?.trim()) details.projectIdea = input.projectIdea.trim();
  if (input.notes?.trim()) details.notes = input.notes.trim();
  return Object.keys(details).length > 0 ? details : undefined;
}

function validateAndNormalizeCustomAnswers(
  fields: EventRegistrationFieldDto[] | undefined,
  rawAnswers: Record<string, string | boolean> | undefined,
): Record<string, string | boolean> | undefined {
  const configured = fields ?? [];
  const provided = rawAnswers ?? {};
  const fieldByKey = new Map(configured.map((f) => [f.key, f]));

  for (const key of Object.keys(provided)) {
    if (!fieldByKey.has(key)) {
      throw validationError(
        `Unexpected custom registration answer key "${key}"`,
      );
    }
  }

  const normalized: Record<string, string | boolean> = {};
  for (const field of configured) {
    const raw = provided[field.key];
    if (field.type === "checkbox") {
      if (raw !== undefined && typeof raw !== "boolean") {
        throw validationError(`Field "${field.label}" must be a boolean`);
      }
      if (field.required && raw !== true) {
        throw validationError(`Field "${field.label}" is required`);
      }
      if (raw !== undefined) {
        normalized[field.key] = raw;
      }
      continue;
    }

    if (raw !== undefined && typeof raw !== "string") {
      throw validationError(`Field "${field.label}" must be a text value`);
    }
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    if (field.required && !trimmed) {
      throw validationError(`Field "${field.label}" is required`);
    }
    if (field.type === "select" && trimmed) {
      const allowed = field.options ?? [];
      if (!allowed.includes(trimmed)) {
        throw validationError(`Invalid option selected for "${field.label}"`);
      }
    }
    if (trimmed) {
      normalized[field.key] = trimmed;
    }
  }

  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

export async function createEventRegistrationInTx(
  session: ClientSession,
  userId: string,
  eventId: string,
  meta: RequestMeta,
  participationDetails?: EventParticipationDetailsDto,
  utrNumberInput?: string,
  nonRefundableAccepted?: boolean,
  customAnswersInput?: Record<string, string | boolean>,
  uploadedScreenshot?: UploadedMediaAsset,
  eligibilityInput?: {
    actorRole?: UserRole | undefined;
    eligibilityConfirmed?: boolean | undefined;
    department?: string | undefined;
  },
): Promise<EventRegistrationDto> {
  const event = await EventModel.findById(eventId).session(session);
  if (!event) {
    throw notFound("Event not found");
  }
  if (event.status !== "published") {
    throw conflict("Registration is only allowed for published events");
  }

  const now = new Date();
  if (now < event.registrationOpensAt) {
    throw conflict("Registration has not opened yet for this event");
  }
  if (now > event.registrationClosesAt || now > event.endsAt) {
    throw conflict("Registration window has closed for this event");
  }

  if (
    event.eligibility === "members_only" &&
    eligibilityInput?.actorRole !== "member"
  ) {
    throw forbidden("Only IoT Club members can register for this event.");
  }

  if (event.allowedDepartments.length > 0) {
    let departmentToCheck =
      eligibilityInput?.department?.trim() ||
      participationDetails?.organization?.trim();
    if (!departmentToCheck) {
      const userDoc = await UserModel.findById(userId)
        .select("department")
        .session(session)
        .lean();
      departmentToCheck = userDoc?.department?.trim();
    }
    const resolvedDepartment = resolveAllowedDepartment(
      departmentToCheck,
      event.allowedDepartments,
    );
    if (!resolvedDepartment) {
      throw badRequest(
        formatDepartmentRestrictionError(event.allowedDepartments),
      );
    }
  }

  if (
    hasSpecificEligibility(event) &&
    eligibilityInput?.eligibilityConfirmed !== true
  ) {
    throw badRequest("Please tick the confirmation box before registering.");
  }

  const normalizedCustomAnswers = validateAndNormalizeCustomAnswers(
    event.registrationFields,
    customAnswersInput,
  );

  const trimmedUtr = utrNumberInput?.trim() ?? "";
  if (event.requiresPayment) {
    if (nonRefundableAccepted !== true) {
      throw validationError(
        "Non-refundable acknowledgment is required for paid events",
      );
    }
    if (!UPI_REFERENCE_REGEX.test(trimmedUtr)) {
      throw validationError(UPI_REFERENCE_ERROR);
    }
    const duplicateUtr = await EventRegistrationModel.findOne({
      utrNumber: trimmedUtr,
      paymentStatus: {
        $in: ["awaiting_screenshot", "pending_verification", "confirmed"],
      },
    })
      .session(session)
      .lean();
    if (duplicateUtr) {
      throw conflict("This UPI Transaction ID has already been used.");
    }
  }

  const userObjectId = new mongoose.Types.ObjectId(userId);
  const existingActive = await EventRegistrationModel.findOne({
    eventId: event._id,
    userId: userObjectId,
    status: { $in: ["confirmed", "waitlisted"] },
  }).session(session);

  if (existingActive) {
    throw conflict("You already have an active registration for this event");
  }

  const totalAttempts = await EventRegistrationModel.countDocuments({
    eventId: event._id,
    userId: userObjectId,
  }).session(session);

  if (totalAttempts >= MAX_REGISTRATION_ATTEMPTS_PER_EVENT) {
    throw conflict("Maximum registration attempts reached for this event");
  }

  let status: "confirmed" | "waitlisted" = "confirmed";

  const seatClaimed = await EventModel.findOneAndUpdate(
    {
      _id: event._id,
      $or: [
        { capacity: null },
        { $expr: { $lt: ["$registeredCount", "$capacity"] } },
      ],
    },
    { $inc: { registeredCount: 1 } },
    { returnDocument: "after", session },
  );

  if (!seatClaimed) {
    if (!event.waitlistEnabled) {
      throw conflict("Event is full and waitlist is disabled");
    }
    if (event.waitlistCapacity !== null) {
      const currentWaitlisted = await EventRegistrationModel.countDocuments({
        eventId: event._id,
        status: "waitlisted",
      }).session(session);
      if (currentWaitlisted >= event.waitlistCapacity) {
        throw conflict("Event waitlist is full");
      }
    }
    status = "waitlisted";
  }

  try {
    const created = await EventRegistrationModel.create(
      [
        {
          eventId: event._id,
          userId: userObjectId,
          status,
          isWalkIn: false,
          paymentStatus: event.requiresPayment
            ? uploadedScreenshot
              ? "pending_verification"
              : "awaiting_screenshot"
            : "not_required",
          ...(event.requiresPayment ? { utrNumber: trimmedUtr } : {}),
          ...(event.requiresPayment && uploadedScreenshot
            ? { paymentScreenshot: uploadedScreenshot }
            : {}),
          ...(participationDetails ? { participationDetails } : {}),
          ...(normalizedCustomAnswers
            ? { customAnswers: normalizedCustomAnswers }
            : {}),
        },
      ],
      { session },
    );

    const registration = created[0];
    if (!registration) {
      throw new Error("Failed to create registration");
    }

    await recordAuditLog(
      {
        actorId: userId,
        action:
          status === "confirmed"
            ? "EVENT_REGISTERED_CONFIRMED"
            : "EVENT_REGISTERED_WAITLISTED",
        targetType: "EventRegistration",
        targetId: registration._id.toString(),
        after: { eventId, status },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return toRegistrationDto(registration);
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: number }).code === 11000
    ) {
      throw conflict(
        "You're already registered, or this UPI Transaction ID has already been used.",
      );
    }
    throw err;
  }
}
