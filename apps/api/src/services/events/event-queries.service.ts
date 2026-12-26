import mongoose, { type QueryFilter } from "mongoose";
import type {
  EventDto,
  EventStatus,
  EventType,
  UserRole,
} from "@iot-club/shared";
import { AttendanceModel } from "../../db/models/attendance.model.js";
import { EventRegistrationModel } from "../../db/models/event-registration.model.js";
import { EventModel, type IEvent } from "../../db/models/event.model.js";
import { notFound } from "../../lib/errors.js";
import {
  isEventStaff,
  toEventDto,
} from "./event-dto.helper.js";

export async function syncDueEventPhases(
  now: Date = new Date(),
): Promise<void> {
  await EventModel.updateMany(
    { status: "published", endsAt: { $lte: now } },
    { $set: { status: "completed" } },
  );
}

export async function listEvents(
  actor: { userId: string; role: UserRole } | undefined,
  query: {
    cursor?: string | undefined;
    limit: number;
    type?: EventType | undefined;
    status?: EventStatus | undefined;
    tag?: string | undefined;
    from?: Date | undefined;
    to?: Date | undefined;
    search?: string | undefined;
  },
): Promise<{ items: EventDto[]; nextCursor: string | null; hasMore: boolean }> {
  await syncDueEventPhases();
  const filter: QueryFilter<IEvent> = {};
  if (query.cursor) {
    filter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) };
  }
  if (query.type) {
    filter.type = query.type;
  }
  if (query.tag) {
    filter.tags = query.tag;
  }
  if (query.from || query.to) {
    const startsAtFilter: { $gte?: Date; $lte?: Date } = {};
    if (query.from) {
      startsAtFilter.$gte = query.from;
    }
    if (query.to) {
      startsAtFilter.$lte = query.to;
    }
    filter.startsAt = startsAtFilter;
  }
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [
      { title: regex },
      { description: regex },
      { venue: regex },
      { tags: regex },
    ];
  }

  const isStaffRole = actor?.role === "admin" || actor?.role === "core";
  if (!actor) {
    filter.isPublic = true;
    if (query.status) {
      if (query.status !== "published" && query.status !== "completed") {
        return { items: [], nextCursor: null, hasMore: false };
      }
      filter.status = query.status;
    } else {
      filter.status = { $in: ["published", "completed"] };
    }
  } else if (!isStaffRole) {
    if (query.status) {
      if (query.status === "draft" || query.status === "archived") {
        return { items: [], nextCursor: null, hasMore: false };
      }
      filter.status = query.status;
    } else {
      filter.status = { $in: ["published", "completed", "cancelled"] };
    }
  } else if (query.status) {
    filter.status = query.status;
  }

  const docs = await EventModel.find(filter)
    .sort({ _id: -1 })
    .limit(query.limit + 1);

  const hasMore = docs.length > query.limit;
  const slice = hasMore ? docs.slice(0, query.limit) : docs;
  const last = slice[slice.length - 1];

  let confirmedEventIds = new Set<string>();
  let presentEventIds = new Set<string>();
  if (actor && !isStaffRole && slice.length > 0) {
    const userObjectId = new mongoose.Types.ObjectId(actor.userId);
    const eventIds = slice.map((e) => e._id);
    const [regs, attendances] = await Promise.all([
      EventRegistrationModel.find({
        userId: userObjectId,
        eventId: { $in: eventIds },
        status: "confirmed",
      })
        .select("eventId")
        .lean(),
      AttendanceModel.find({
        userId: userObjectId,
        eventId: { $in: eventIds },
        status: "present",
      })
        .select("eventId")
        .lean(),
    ]);
    confirmedEventIds = new Set(regs.map((r) => r.eventId.toString()));
    presentEventIds = new Set(attendances.map((a) => a.eventId.toString()));
  }

  return {
    items: slice.map((event) => {
      const staff = isEventStaff(actor?.userId, actor?.role, event);
      const isConfirmed = confirmedEventIds.has(event._id.toString());
      const isPresent = presentEventIds.has(event._id.toString());
      const canSeeGated = staff || isConfirmed;
      const canSeeFeedback =
        staff || (isConfirmed && event.status === "completed") || isPresent;
      return toEventDto(event, canSeeGated, canSeeFeedback);
    }),
    nextCursor: hasMore && last ? last._id.toString() : null,
    hasMore,
  };
}

async function resolveAuthorizedEventDto(
  actor: { userId: string; role: UserRole } | undefined,
  event: IEvent | null,
): Promise<EventDto> {
  if (!event) {
    throw notFound("Event not found");
  }

  const staff = isEventStaff(actor?.userId, actor?.role, event);
  if (!staff) {
    if (
      !actor &&
      (!event.isPublic ||
        (event.status !== "published" && event.status !== "completed"))
    ) {
      throw notFound("Event not found");
    }
    if (actor && (event.status === "draft" || event.status === "archived")) {
      throw notFound("Event not found");
    }
  }

  let isConfirmed = false;
  let isPresent = false;
  if (actor && !staff) {
    const userObjectId = new mongoose.Types.ObjectId(actor.userId);
    const [reg, attendance] = await Promise.all([
      EventRegistrationModel.findOne({
        eventId: event._id,
        userId: userObjectId,
        status: "confirmed",
      })
        .select("_id")
        .lean(),
      AttendanceModel.findOne({
        eventId: event._id,
        userId: userObjectId,
        status: "present",
      })
        .select("_id")
        .lean(),
    ]);
    isConfirmed = Boolean(reg);
    isPresent = Boolean(attendance);
  }

  const includeFeedbackUrl =
    staff || (isConfirmed && event.status === "completed") || isPresent;
  return toEventDto(event, staff || isConfirmed, includeFeedbackUrl);
}

export async function getEventById(
  actor: { userId: string; role: UserRole } | undefined,
  eventId: string,
): Promise<EventDto> {
  await syncDueEventPhases();
  const event = await EventModel.findById(eventId);
  return resolveAuthorizedEventDto(actor, event);
}

export async function getEventBySlug(
  actor: { userId: string; role: UserRole } | undefined,
  slug: string,
): Promise<EventDto> {
  await syncDueEventPhases();
  const event = await EventModel.findOne({ slug: slug.toLowerCase() });
  return resolveAuthorizedEventDto(actor, event);
}


