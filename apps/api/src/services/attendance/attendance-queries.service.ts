import mongoose from "mongoose";
import type { AttendanceDto, UserRole } from "@iot-club/shared";
import { AttendanceModel } from "../../db/models/attendance.model.js";
import { EventRegistrationModel } from "../../db/models/event-registration.model.js";
import { EventModel } from "../../db/models/event.model.js";
import { UserModel } from "../../db/models/user.model.js";
import { buildCsv } from "../../lib/csv.js";
import { forbidden, notFound } from "../../lib/errors.js";
import { isEventStaff } from "../event.service.js";
import { toAttendanceDto } from "./attendance-mutations.service.js";

export async function listEventAttendance(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
): Promise<AttendanceDto[]> {
  const event = await EventModel.findById(eventId);
  if (!event) {
    throw notFound("Event not found");
  }
  if (!isEventStaff(actorId, actorRole, event)) {
    throw forbidden();
  }

  const records = await AttendanceModel.find({ eventId: event._id }).sort({
    markedAt: -1,
  });

  const userIds = records.map((r) => r.userId);
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select("_id fullName email enrollmentNumber")
    .lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  return records.map((rec) => {
    const user = userMap.get(rec.userId.toString());
    return toAttendanceDto(rec, {
      ...(user
        ? {
            user: {
              id: user._id.toString(),
              fullName: user.fullName,
              email: user.email,
              ...(user.enrollmentNumber
                ? { enrollmentNumber: user.enrollmentNumber }
                : {}),
            },
          }
        : {}),
    });
  });
}

export async function exportEventAttendanceCsv(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
): Promise<string> {
  const records = await listEventAttendance(actorId, actorRole, eventId);
  const markerIds = Array.from(new Set(records.map((r) => r.markedBy))).map(
    (id) => new mongoose.Types.ObjectId(id),
  );

  const markers =
    markerIds.length === 0
      ? []
      : await UserModel.find({ _id: { $in: markerIds } })
          .select("_id fullName email")
          .lean();
  const markerMap = new Map(markers.map((m) => [m._id.toString(), m]));

  return buildCsv(
    ["name", "email", "enrollmentNo", "status", "checkedInAt", "markedBy"],
    records.map((r) => {
      const marker = markerMap.get(r.markedBy);
      const markerLabel = marker
        ? `${marker.fullName} (${marker.email})`
        : r.markedBy;
      return [
        r.user?.fullName ?? "",
        r.user?.email ?? "",
        r.user?.enrollmentNumber ?? "",
        r.status,
        r.markedAt,
        markerLabel,
      ];
    }),
  );
}

export async function getMyAttendanceSummary(userId: string): Promise<{
  records: AttendanceDto[];
  presentCount: number;
  completedRegistrationsCount: number;
  attendancePercentage: number | null;
}> {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const records = await AttendanceModel.find({ userId: userObjectId }).sort({
    markedAt: -1,
  });

  const eventIds = records.map((r) => r.eventId);
  const events = await EventModel.find({ _id: { $in: eventIds } }).lean();
  const eventMap = new Map(events.map((e) => [e._id.toString(), e]));

  const completedEvents = await EventModel.find({ status: "completed" })
    .select("_id")
    .lean();
  const completedEventIds = completedEvents.map((e) => e._id);

  const completedRegistrationsCount =
    completedEventIds.length === 0
      ? 0
      : await EventRegistrationModel.countDocuments({
          userId: userObjectId,
          eventId: { $in: completedEventIds },
          status: "confirmed",
        });

  const presentForCompletedCount =
    completedEventIds.length === 0
      ? 0
      : await AttendanceModel.countDocuments({
          userId: userObjectId,
          eventId: { $in: completedEventIds },
          status: "present",
        });

  const presentCount = records.filter((r) => r.status === "present").length;
  const attendancePercentage =
    completedRegistrationsCount === 0
      ? null
      : Math.round(
          (presentForCompletedCount / completedRegistrationsCount) * 1000,
        ) / 10;

  return {
    records: records.map((rec) => {
      const ev = eventMap.get(rec.eventId.toString());
      return toAttendanceDto(rec, {
        ...(ev
          ? {
              event: {
                id: ev._id.toString(),
                title: ev.title,
                startsAt: ev.startsAt.toISOString(),
                endsAt: ev.endsAt.toISOString(),
                status: ev.status,
              },
            }
          : {}),
      });
    }),
    presentCount,
    completedRegistrationsCount,
    attendancePercentage,
  };
}
