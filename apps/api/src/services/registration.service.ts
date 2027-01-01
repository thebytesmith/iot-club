import mongoose from "mongoose";
import type {
  EventParticipationDetailsDto,
  EventRegistrationDto,
  UserRole,
} from "@iot-club/shared";
import { withTransaction } from "../db/connection.js";
import { AttendanceModel } from "../db/models/attendance.model.js";
import { EventRegistrationModel } from "../db/models/event-registration.model.js";
import { EventModel } from "../db/models/event.model.js";
import { UserModel } from "../db/models/user.model.js";
import {
  mediaStorage,
  safeDeleteCloudinaryAsset,
  type UploadedMediaAsset,
} from "../lib/cloudinary.js";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import { assertValidRasterImage } from "../lib/image-validation.js";
import { recordAuditLog } from "./audit.service.js";
import type { RequestMeta } from "./auth.service.js";
import { createEventRegistrationInTx } from "./registration-core.service.js";
import { toRegistrationDto } from "./registration-queries.service.js";
import { notifyCoreTeamPaymentPending } from "./shared/core-payment-notification.service.js";

export { participateInEvent } from "./registration-participate.service.js";
export {
  listEventRegistrations,
  listMyRegistrations,
  toRegistrationDto,
} from "./registration-queries.service.js";

export async function registerForEvent(
  userId: string,
  actorRole: UserRole,
  eventId: string,
  meta: RequestMeta,
  utrNumber?: string,
  nonRefundableAccepted?: boolean,
  customAnswers?: Record<string, string | boolean>,
  screenshotBuffer?: Buffer,
  eligibilityConfirmed?: boolean,
  department?: string,
  participationInput?: Partial<EventParticipationDetailsDto>,
): Promise<EventRegistrationDto> {
  if (actorRole === "admin" || actorRole === "core") {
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
  try {
    const cleanedDetails =
      participationInput && Object.keys(participationInput).length > 0
        ? participationInput
        : undefined;
    const registration = await withTransaction(async (session) =>
      createEventRegistrationInTx(
        session,
        userId,
        eventId,
        meta,
        cleanedDetails,
        utrNumber,
        nonRefundableAccepted,
        customAnswers,
        uploadedScreenshot,
        {
          actorRole,
          eligibilityConfirmed,
          department,
        },
      ),
    );
    if (registration.paymentStatus === "pending_verification") {
      const [ev, usr] = await Promise.all([
        EventModel.findById(eventId).select("title feeAmount").lean(),
        UserModel.findById(userId).select("fullName email").lean(),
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
    return registration;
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

export async function cancelMyRegistration(
  userId: string,
  eventId: string,
  reason: string | undefined,
  meta: RequestMeta,
): Promise<EventRegistrationDto> {
  return withTransaction(async (session) => {
    const userObjectId = new mongoose.Types.ObjectId(userId);
    const event = await EventModel.findById(eventId).session(session);
    if (!event) {
      throw notFound("Event not found");
    }

    if (event.requiresPayment) {
      throw conflict(
        "Paid event registrations are non-refundable and cannot be cancelled",
      );
    }

    const registration = await EventRegistrationModel.findOne({
      eventId: event._id,
      userId: userObjectId,
      status: { $in: ["confirmed", "waitlisted"] },
    }).session(session);

    if (!registration) {
      throw notFound("Active registration not found for this event");
    }

    if (event.cancellationDeadline && new Date() > event.cancellationDeadline) {
      throw conflict("Cancellation deadline has passed");
    }

    const attendance = await AttendanceModel.findOne({
      eventId: event._id,
      userId: userObjectId,
      status: "present",
    }).session(session);

    if (attendance) {
      throw conflict(
        "Cannot cancel registration after attendance has been marked",
      );
    }

    const wasConfirmed = registration.status === "confirmed";
    registration.status = "cancelled_by_user";
    registration.cancelledAt = new Date();
    if (reason) {
      registration.cancellationReason = reason;
    }
    await registration.save({ session });

    if (wasConfirmed) {
      const nextWaitlisted = await EventRegistrationModel.findOne({
        eventId: event._id,
        status: "waitlisted",
      })
        .sort({ createdAt: 1, _id: 1 })
        .session(session);

      if (nextWaitlisted) {
        nextWaitlisted.status = "confirmed";
        await nextWaitlisted.save({ session });

        await recordAuditLog(
          {
            actorId: userId,
            action: "WAITLIST_PROMOTED",
            targetType: "EventRegistration",
            targetId: nextWaitlisted._id.toString(),
            after: {
              eventId,
              promotedUserId: nextWaitlisted.userId.toString(),
              status: "confirmed",
            },
            requestId: meta.requestId,
          },
          session,
        );
      } else {
        await EventModel.updateOne(
          { _id: event._id, registeredCount: { $gt: 0 } },
          { $inc: { registeredCount: -1 } },
          { session },
        );
      }
    }

    await recordAuditLog(
      {
        actorId: userId,
        action: "EVENT_REGISTRATION_CANCELLED",
        targetType: "EventRegistration",
        targetId: registration._id.toString(),
        after: { eventId, status: "cancelled_by_user" },
        ...(reason ? { reason } : {}),
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return toRegistrationDto(registration);
  });
}
