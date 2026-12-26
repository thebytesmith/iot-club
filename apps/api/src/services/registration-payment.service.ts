import mongoose from "mongoose";
import type { EventRegistrationDto, UserRole } from "@iot-club/shared";
import { withTransaction } from "../db/connection.js";
import { EventRegistrationModel } from "../db/models/event-registration.model.js";
import { EventModel, type IEvent } from "../db/models/event.model.js";
import { UserModel } from "../db/models/user.model.js";
import {
  mediaStorage,
  safeDeleteCloudinaryAsset,
} from "../lib/cloudinary.js";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import { assertValidRasterImage } from "../lib/image-validation.js";
import { recordAuditLog } from "./audit.service.js";
import type { RequestMeta } from "./auth.service.js";
import { toRegistrationDto } from "./registration.service.js";
import {
  applyPaymentVerificationTransition,
  dispatchPaymentStatusEmail,
} from "./shared/payment-verification.helper.js";

async function sendPaymentStatusEmail(params: {
  registrationId: string;
  status: "confirmed" | "rejected" | "flagged_hold";
  userEmail: string;
  userName: string;
  event: IEvent;
  utrNumber?: string;
  rejectionReason?: string;
  requestId: string;
}): Promise<Date | null> {
  const modeLabel = params.event.mode.replace("_", " ");
  const venueOrMode = params.event.venue
    ? `${params.event.venue} (${modeLabel})`
    : `Online (${modeLabel})`;
  return dispatchPaymentStatusEmail({
    entityId: params.registrationId,
    status: params.status,
    recipientEmail: params.userEmail,
    recipientName: params.userName,
    target: {
      entityLabel: "event",
      title: params.event.title,
      slug: params.event.slug,
      startsAt: params.event.startsAt,
      venueOrMode,
      feeAmount: params.event.feeAmount,
      communityGroupUrl: params.event.communityGroupUrl,
      postRegistrationMessage: params.event.postRegistrationMessage,
      contactInfo: params.event.contactInfo,
    },
    ...(params.utrNumber ? { utrNumber: params.utrNumber } : {}),
    ...(params.rejectionReason
      ? { rejectionReason: params.rejectionReason }
      : {}),
    requestId: params.requestId,
    markSent: async (sentAt) => {
      await EventRegistrationModel.updateOne(
        { _id: new mongoose.Types.ObjectId(params.registrationId) },
        {
          $addToSet: { statusEmailsSent: params.status },
          ...(params.status === "confirmed"
            ? { $set: { confirmationEmailSentAt: sentAt } }
            : {}),
        },
      );
    },
  });
}

export async function uploadPaymentScreenshot(
  actorId: string,
  eventId: string,
  registrationId: string,
  fileBuffer: Buffer,
  meta: RequestMeta,
): Promise<EventRegistrationDto> {
  assertValidRasterImage(fileBuffer);

  const event = await EventModel.findById(eventId);
  if (!event) {
    throw notFound("Event not found");
  }
  if (!event.requiresPayment) {
    throw conflict("This event does not require payment");
  }

  const registration = await EventRegistrationModel.findById(registrationId);
  if (
    !registration ||
    registration.eventId.toString() !== event._id.toString()
  ) {
    throw notFound("Registration not found for this event");
  }

  if (registration.userId.toString() !== actorId) {
    throw forbidden(
      "You can only upload payment screenshots for your own registration",
    );
  }

  if (
    registration.status !== "confirmed" &&
    registration.status !== "waitlisted"
  ) {
    throw conflict("Cannot upload payment screenshot for an inactive registration");
  }

  if (registration.paymentStatus === "confirmed") {
    throw conflict("Payment is already confirmed");
  }

  const previousPublicId = registration.paymentScreenshot?.publicId;
  const uploaded = await mediaStorage.uploadImage(fileBuffer, "payments");

  try {
    registration.paymentScreenshot = {
      url: uploaded.url,
      publicId: uploaded.publicId,
    };
    if (
      registration.paymentStatus === "awaiting_screenshot" ||
      registration.paymentStatus === "rejected" ||
      registration.paymentStatus === "flagged_hold"
    ) {
      registration.paymentStatus = "pending_verification";
      registration.set("rejectionReason", undefined);
    }
    await registration.save();

    await recordAuditLog({
      actorId,
      action: "EVENT_PAYMENT_SCREENSHOT_UPLOADED",
      targetType: "EventRegistration",
      targetId: registration._id.toString(),
      requestId: meta.requestId,
      ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
      ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
    });
  } catch (err) {
    await safeDeleteCloudinaryAsset(uploaded.publicId, meta.requestId);
    throw err;
  }

  if (previousPublicId && previousPublicId !== uploaded.publicId) {
    await safeDeleteCloudinaryAsset(previousPublicId, meta.requestId);
  }

  return toRegistrationDto(registration);
}

export async function verifyRegistrationPayment(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  registrationId: string,
  input: {
    action: "confirm" | "reject" | "flag_hold";
    rejectionReason?: string | undefined;
    adminNote?: string | undefined;
  },
  meta: RequestMeta,
): Promise<EventRegistrationDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can verify, reject, or hold payments");
  }
  const result = await withTransaction(async (session) => {
    const event = await EventModel.findById(eventId).session(session);
    if (!event) {
      throw notFound("Event not found");
    }
    if (!event.requiresPayment) {
      throw conflict("This event does not require payment");
    }

    const registration = await EventRegistrationModel.findById(
      registrationId,
    ).session(session);
    if (
      !registration ||
      registration.eventId.toString() !== event._id.toString()
    ) {
      throw notFound("Registration not found for this event");
    }

    if (
      registration.status !== "confirmed" &&
      registration.status !== "waitlisted"
    ) {
      throw conflict("Cannot verify payment for an inactive registration");
    }
    if (input.action === "confirm" && !registration.paymentScreenshot?.url) {
      throw conflict(
        "Payment screenshot must be uploaded before confirming payment",
      );
    }

    const nextStatus = await applyPaymentVerificationTransition({
      doc: registration,
      action: input.action,
      actorId,
      actorRole,
      targetType: "EventRegistration",
      auditPrefix: "EVENT_PAYMENT",
      rejectionReason: input.rejectionReason,
      adminNote: input.adminNote,
      meta,
      session,
    });

    const user = await UserModel.findById(registration.userId)
      .select("_id fullName email enrollmentNumber")
      .session(session)
      .lean();

    return { registration, event, user, nextStatus };
  });

  const alreadySent = result.registration.statusEmailsSent.includes(
    result.nextStatus,
  );
  if (!alreadySent && result.user?.email) {
    const sentAt = await sendPaymentStatusEmail({
      registrationId: result.registration._id.toString(),
      status: result.nextStatus,
      userEmail: result.user.email,
      userName: result.user.fullName,
      event: result.event,
      ...(result.registration.utrNumber
        ? { utrNumber: result.registration.utrNumber }
        : {}),
      ...(result.registration.rejectionReason
        ? { rejectionReason: result.registration.rejectionReason }
        : {}),
      requestId: meta.requestId,
    });
    if (sentAt) {
      result.registration.statusEmailsSent = [
        ...result.registration.statusEmailsSent,
        result.nextStatus,
      ];
      if (result.nextStatus === "confirmed") {
        result.registration.confirmationEmailSentAt = sentAt;
      }
    }
  }

  return toRegistrationDto(result.registration, {
    ...(result.user
      ? {
          user: {
            id: result.user._id.toString(),
            fullName: result.user.fullName,
            email: result.user.email,
            ...(result.user.enrollmentNumber
              ? { enrollmentNumber: result.user.enrollmentNumber }
              : {}),
          },
        }
      : {}),
  });
}

export async function resendPaymentConfirmationEmail(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  registrationId: string,
  meta: RequestMeta,
): Promise<EventRegistrationDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden(
      "Only core or admin staff can resend payment confirmation emails",
    );
  }
  const event = await EventModel.findById(eventId);
  if (!event) {
    throw notFound("Event not found");
  }

  const registration = await EventRegistrationModel.findById(registrationId);
  if (
    !registration ||
    registration.eventId.toString() !== event._id.toString()
  ) {
    throw notFound("Registration not found for this event");
  }
  if (registration.paymentStatus !== "confirmed") {
    throw conflict(
      "Confirmation emails can only be sent for confirmed payments",
    );
  }

  const user = await UserModel.findById(registration.userId)
    .select("_id fullName email enrollmentNumber")
    .lean();
  if (!user) {
    throw notFound("Registered user not found");
  }

  const sentAt = await sendPaymentStatusEmail({
    registrationId: registration._id.toString(),
    status: "confirmed",
    userEmail: user.email,
    userName: user.fullName,
    event,
    ...(registration.utrNumber ? { utrNumber: registration.utrNumber } : {}),
    requestId: meta.requestId,
  });

  if (sentAt) {
    registration.confirmationEmailSentAt = sentAt;
    if (!registration.statusEmailsSent.includes("confirmed")) {
      registration.statusEmailsSent.push("confirmed");
    }
  }

  await recordAuditLog({
    actorId,
    actorRole,
    action: "EVENT_PAYMENT_CONFIRMATION_RESENT",
    targetType: "EventRegistration",
    targetId: registration._id.toString(),
    requestId: meta.requestId,
    ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
  });

  return toRegistrationDto(registration, {
    user: {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      ...(user.enrollmentNumber
        ? { enrollmentNumber: user.enrollmentNumber }
        : {}),
    },
  });
}
