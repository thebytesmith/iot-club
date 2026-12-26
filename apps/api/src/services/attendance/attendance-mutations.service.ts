import mongoose, { type ClientSession } from "mongoose";
import type { AttendanceDto, UserRole } from "@iot-club/shared";
import { withTransaction } from "../../db/connection.js";
import {
  AttendanceModel,
  type IAttendance,
} from "../../db/models/attendance.model.js";
import { EventRegistrationModel } from "../../db/models/event-registration.model.js";
import { EventModel, type IEvent } from "../../db/models/event.model.js";
import { UserModel } from "../../db/models/user.model.js";
import { badRequest, conflict, forbidden, notFound } from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import { isEventStaff } from "../event.service.js";

export type AttendanceSideEffectHook = (params: {
  action: "award" | "revoke";
  userId: string;
  event: IEvent;
  attendanceId: string;
  actorId: string;
  session: ClientSession;
}) => Promise<void>;

let attendancePointHook: AttendanceSideEffectHook | null = null;

export function registerAttendancePointHook(
  hook: AttendanceSideEffectHook,
): void {
  attendancePointHook = hook;
}

export function toAttendanceDto(
  doc: IAttendance,
  extras?: {
    user?: {
      id: string;
      fullName: string;
      email: string;
      enrollmentNumber?: string;
    };
    event?: AttendanceDto["event"];
  },
): AttendanceDto {
  return {
    id: doc._id.toString(),
    registrationId: doc.registrationId.toString(),
    eventId: doc.eventId.toString(),
    userId: doc.userId.toString(),
    status: doc.status,
    markedBy: doc.markedBy.toString(),
    markedAt: doc.markedAt.toISOString(),
    ...(doc.revokedBy ? { revokedBy: doc.revokedBy.toString() } : {}),
    ...(doc.revokedAt ? { revokedAt: doc.revokedAt.toISOString() } : {}),
    ...(doc.revokeReason ? { revokeReason: doc.revokeReason } : {}),
    ...(extras?.user ? { user: extras.user } : {}),
    ...(extras?.event ? { event: extras.event } : {}),
  };
}

export function assertCheckInWindow(
  actorRole: UserRole,
  event: IEvent,
  reason: string | undefined,
): void {
  const now = Date.now();
  const windowStart = event.startsAt.getTime() - 30 * 60 * 1000;
  const windowEnd = event.endsAt.getTime() + 72 * 60 * 60 * 1000;

  if (now < windowStart || now > windowEnd) {
    if (actorRole !== "admin") {
      throw forbidden(
        "Check-in outside [startsAt - 30m, endsAt + 72h] requires an admin",
      );
    }
    if (!reason || reason.trim().length < 3) {
      throw badRequest(
        "A reason is required for out-of-window attendance check-in",
      );
    }
  }
}

export async function markAttendanceInSession(
  session: ClientSession,
  actorId: string,
  actorRole: UserRole,
  event: IEvent,
  targetUserId: string,
  reason: string | undefined,
  meta: RequestMeta,
  auditAction = "ATTENDANCE_MARKED",
): Promise<{ attendance: AttendanceDto; alreadyPresent: boolean }> {
  if (event.status !== "published" && event.status !== "completed") {
    throw conflict(
      "Attendance can only be marked for published or completed events",
    );
  }

  assertCheckInWindow(actorRole, event, reason);

  const targetObjectId = new mongoose.Types.ObjectId(targetUserId);
  const existingPresent = await AttendanceModel.findOne({
    eventId: event._id,
    userId: targetObjectId,
    status: "present",
  }).session(session);

  if (existingPresent) {
    return {
      attendance: toAttendanceDto(existingPresent),
      alreadyPresent: true,
    };
  }

  const registration = await EventRegistrationModel.findOne({
    eventId: event._id,
    userId: targetObjectId,
    status: "confirmed",
  }).session(session);

  if (!registration) {
    throw conflict(
      "Member does not have a confirmed registration for this event",
    );
  }

  const created = await AttendanceModel.create(
    [
      {
        registrationId: registration._id,
        eventId: event._id,
        userId: targetObjectId,
        status: "present",
        markedBy: new mongoose.Types.ObjectId(actorId),
        markedAt: new Date(),
      },
    ],
    { session },
  );

  const attendance = created[0];
  if (!attendance) {
    throw new Error("Failed to mark attendance");
  }

  if (attendancePointHook) {
    await attendancePointHook({
      action: "award",
      userId: targetUserId,
      event,
      attendanceId: attendance._id.toString(),
      actorId,
      session,
    });
  }

  await recordAuditLog(
    {
      actorId,
      actorRole,
      action: auditAction,
      targetType: "Attendance",
      targetId: attendance._id.toString(),
      after: {
        eventId: event._id.toString(),
        userId: targetUserId,
        status: "present",
      },
      ...(reason ? { reason } : {}),
      requestId: meta.requestId,
      ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
      ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
    },
    session,
  );

  return {
    attendance: toAttendanceDto(attendance),
    alreadyPresent: false,
  };
}

export async function markAttendance(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  targetUserId: string,
  reason: string | undefined,
  meta: RequestMeta,
): Promise<{ attendance: AttendanceDto; alreadyPresent: boolean }> {
  return withTransaction(async (session) => {
    const event = await EventModel.findById(eventId).session(session);
    if (!event) {
      throw notFound("Event not found");
    }
    if (!isEventStaff(actorId, actorRole, event)) {
      throw forbidden();
    }
    return markAttendanceInSession(
      session,
      actorId,
      actorRole,
      event,
      targetUserId,
      reason,
      meta,
    );
  });
}

export async function walkInAttendance(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  targetUserId: string,
  reason: string | undefined,
  meta: RequestMeta,
): Promise<{ attendance: AttendanceDto; alreadyPresent: boolean }> {
  return withTransaction(async (session) => {
    const event = await EventModel.findById(eventId).session(session);
    if (!event) {
      throw notFound("Event not found");
    }
    if (!isEventStaff(actorId, actorRole, event)) {
      throw forbidden();
    }
    if (event.status !== "published" && event.status !== "completed") {
      throw conflict(
        "Walk-in check-in requires a published or completed event",
      );
    }

    assertCheckInWindow(actorRole, event, reason);

    const targetUser = await UserModel.findById(targetUserId).session(session);
    if (!targetUser || targetUser.status !== "active") {
      throw notFound("Active member not found");
    }
    if (targetUser.role === "admin") {
      throw forbidden("Admin accounts cannot be checked in as event attendees");
    }

    const existingPresent = await AttendanceModel.findOne({
      eventId: event._id,
      userId: targetUser._id,
      status: "present",
    }).session(session);

    if (existingPresent) {
      return {
        attendance: toAttendanceDto(existingPresent),
        alreadyPresent: true,
      };
    }

    let registration = await EventRegistrationModel.findOne({
      eventId: event._id,
      userId: targetUser._id,
      status: { $in: ["confirmed", "waitlisted"] },
    }).session(session);

    if (registration) {
      if (registration.status === "waitlisted") {
        registration.status = "confirmed";
        await registration.save({ session });
        await EventModel.updateOne(
          { _id: event._id },
          { $inc: { registeredCount: 1 } },
          { session },
        );
      }
    } else {
      const createdReg = await EventRegistrationModel.create(
        [
          {
            eventId: event._id,
            userId: targetUser._id,
            status: "confirmed",
            isWalkIn: true,
          },
        ],
        { session },
      );
      registration = createdReg[0] ?? null;
      await EventModel.updateOne(
        { _id: event._id },
        { $inc: { registeredCount: 1 } },
        { session },
      );
    }

    if (!registration) {
      throw new Error("Failed to establish walk-in registration");
    }

    const createdAttendance = await AttendanceModel.create(
      [
        {
          registrationId: registration._id,
          eventId: event._id,
          userId: targetUser._id,
          status: "present",
          markedBy: new mongoose.Types.ObjectId(actorId),
          markedAt: new Date(),
        },
      ],
      { session },
    );

    const attendance = createdAttendance[0];
    if (!attendance) {
      throw new Error("Failed to create walk-in attendance");
    }

    if (attendancePointHook) {
      await attendancePointHook({
        action: "award",
        userId: targetUserId,
        event,
        attendanceId: attendance._id.toString(),
        actorId,
        session,
      });
    }

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "ATTENDANCE_WALK_IN",
        targetType: "Attendance",
        targetId: attendance._id.toString(),
        after: {
          eventId,
          userId: targetUserId,
          isWalkIn: registration.isWalkIn,
        },
        ...(reason ? { reason } : {}),
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return {
      attendance: toAttendanceDto(attendance),
      alreadyPresent: false,
    };
  });
}

export async function revokeAttendance(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  targetUserId: string,
  reason: string,
  meta: RequestMeta,
): Promise<AttendanceDto> {
  return withTransaction(async (session) => {
    const event = await EventModel.findById(eventId).session(session);
    if (!event) {
      throw notFound("Event not found");
    }
    if (!isEventStaff(actorId, actorRole, event)) {
      throw forbidden();
    }

    const attendance = await AttendanceModel.findOne({
      eventId: event._id,
      userId: new mongoose.Types.ObjectId(targetUserId),
      status: "present",
    }).session(session);

    if (!attendance) {
      throw notFound("Active present attendance record not found");
    }

    attendance.status = "revoked";
    attendance.revokedBy = new mongoose.Types.ObjectId(actorId);
    attendance.revokedAt = new Date();
    attendance.revokeReason = reason;
    await attendance.save({ session });

    if (attendancePointHook) {
      await attendancePointHook({
        action: "revoke",
        userId: targetUserId,
        event,
        attendanceId: attendance._id.toString(),
        actorId,
        session,
      });
    }

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "ATTENDANCE_REVOKED",
        targetType: "Attendance",
        targetId: attendance._id.toString(),
        before: { status: "present" },
        after: { status: "revoked" },
        reason,
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return toAttendanceDto(attendance);
  });
}
