import mongoose from "mongoose";
import type { AttendanceDto, UserRole } from "@iot-club/shared";
import { withTransaction } from "../db/connection.js";
import { EventRegistrationModel } from "../db/models/event-registration.model.js";
import { EventModel } from "../db/models/event.model.js";
import {
  generateRandomToken,
  sha256Hex,
  signQrToken,
  verifyQrToken,
} from "../lib/crypto.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import {
  assertCheckInWindow,
  markAttendanceInSession,
} from "./attendance.service.js";
import { recordAuditLog } from "./audit.service.js";
import type { RequestMeta } from "./auth.service.js";
import { isEventStaff } from "./event.service.js";

export async function issueEventQrTicket(
  userId: string,
  actorRole: UserRole,
  eventId: string,
): Promise<{ qrToken: string; expiresAt: string }> {
  if (actorRole === "admin" || actorRole === "core") {
    throw forbidden(
      "Admin and core staff accounts cannot request participant QR tickets",
    );
  }
  const [event, registration] = await Promise.all([
    EventModel.findById(eventId),
    EventRegistrationModel.findOne({
      eventId: new mongoose.Types.ObjectId(eventId),
      userId: new mongoose.Types.ObjectId(userId),
      status: "confirmed",
    }),
  ]);

  if (!event) {
    throw notFound("Event not found");
  }
  if (!registration) {
    throw forbidden(
      "Only confirmed registrants can generate a QR check-in ticket",
    );
  }
  if (registration.qrTokenUsedAt) {
    throw conflict("Your QR check-in ticket has already been used");
  }

  const expiresAt = new Date(event.endsAt.getTime() + 72 * 60 * 60 * 1000);
  const qrToken = signQrToken(
    {
      registrationId: registration._id.toString(),
      eventId: event._id.toString(),
      userId,
      nonce: generateRandomToken(8),
    },
    expiresAt,
  );

  registration.qrTokenHash = sha256Hex(qrToken);
  await registration.save();

  return {
    qrToken,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function checkInWithQrToken(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  qrToken: string,
  reason: string | undefined,
  meta: RequestMeta,
): Promise<AttendanceDto> {
  let payload;
  try {
    payload = verifyQrToken(qrToken);
  } catch {
    throw badRequest("Invalid or expired QR check-in token");
  }

  if (payload.eventId !== eventId) {
    throw badRequest("QR ticket does not belong to this event");
  }

  const tokenHash = sha256Hex(qrToken);

  return withTransaction(async (session) => {
    const event = await EventModel.findById(eventId).session(session);
    if (!event) {
      throw notFound("Event not found");
    }
    if (!isEventStaff(actorId, actorRole, event)) {
      throw forbidden("Only event staff can scan QR tickets");
    }

    assertCheckInWindow(actorRole, event, reason);

    const consumed = await EventRegistrationModel.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(payload.registrationId),
        eventId: event._id,
        userId: new mongoose.Types.ObjectId(payload.userId),
        status: "confirmed",
        qrTokenHash: tokenHash,
        qrTokenUsedAt: { $exists: false },
      },
      { $set: { qrTokenUsedAt: new Date() } },
      { session, returnDocument: "after" },
    );

    if (!consumed) {
      throw conflict("QR ticket is invalid or has already been redeemed");
    }

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "ATTENDANCE_QR_REDEEMED",
        targetType: "EventRegistration",
        targetId: consumed._id.toString(),
        after: { eventId, userId: payload.userId },
        requestId: meta.requestId,
      },
      session,
    );

    const result = await markAttendanceInSession(
      session,
      actorId,
      actorRole,
      event,
      payload.userId,
      reason,
      meta,
      "ATTENDANCE_QR_CHECKIN",
    );
    return result.attendance;
  });
}
