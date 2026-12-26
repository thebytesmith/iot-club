import mongoose from "mongoose";
import type { EventRegistrationDto, UserRole } from "@iot-club/shared";
import {
  EventRegistrationModel,
  type IEventRegistration,
} from "../db/models/event-registration.model.js";
import { EventModel } from "../db/models/event.model.js";
import { UserModel } from "../db/models/user.model.js";
import { forbidden, notFound } from "../lib/errors.js";
import { isEventStaff } from "./event.service.js";

export function toRegistrationDto(
  doc: IEventRegistration,
  extras?: {
    user?: {
      id: string;
      fullName: string;
      email: string;
      enrollmentNumber?: string;
    };
    event?: EventRegistrationDto["event"];
  },
): EventRegistrationDto {
  return {
    id: doc._id.toString(),
    eventId: doc.eventId.toString(),
    userId: doc.userId.toString(),
    ...(extras?.user ? { user: extras.user } : {}),
    ...(extras?.event ? { event: extras.event } : {}),
    status: doc.status,
    isWalkIn: doc.isWalkIn,
    ...(doc.utrNumber ? { utrNumber: doc.utrNumber } : {}),
    ...(doc.paymentScreenshot?.url
      ? { paymentScreenshotUrl: doc.paymentScreenshot.url }
      : {}),
    paymentStatus: doc.paymentStatus,
    ...(doc.rejectionReason ? { rejectionReason: doc.rejectionReason } : {}),
    ...(doc.adminNote ? { adminNote: doc.adminNote } : {}),
    ...(doc.verifiedAt ? { verifiedAt: doc.verifiedAt.toISOString() } : {}),
    ...(doc.verifiedBy ? { verifiedBy: doc.verifiedBy.toString() } : {}),
    ...(doc.statusEmailsSent.length > 0
      ? { statusEmailsSent: doc.statusEmailsSent }
      : {}),
    ...(doc.confirmationEmailSentAt
      ? { confirmationEmailSentAt: doc.confirmationEmailSentAt.toISOString() }
      : {}),
    ...(doc.participationDetails
      ? {
          participationDetails: {
            ...(doc.participationDetails.phone
              ? { phone: doc.participationDetails.phone }
              : {}),
            ...(doc.participationDetails.organization
              ? { organization: doc.participationDetails.organization }
              : {}),
            ...(doc.participationDetails.enrollmentNumber
              ? { enrollmentNumber: doc.participationDetails.enrollmentNumber }
              : {}),
            ...(doc.participationDetails.participationMode
              ? {
                  participationMode: doc.participationDetails.participationMode,
                }
              : {}),
            ...(doc.participationDetails.teamName
              ? { teamName: doc.participationDetails.teamName }
              : {}),
            ...(doc.participationDetails.projectIdea
              ? { projectIdea: doc.participationDetails.projectIdea }
              : {}),
            ...(doc.participationDetails.notes
              ? { notes: doc.participationDetails.notes }
              : {}),
          },
        }
      : {}),
    ...(doc.customAnswers && Object.keys(doc.customAnswers).length > 0
      ? { customAnswers: doc.customAnswers }
      : {}),
    ...(doc.cancelledAt ? { cancelledAt: doc.cancelledAt.toISOString() } : {}),
    ...(doc.cancellationReason
      ? { cancellationReason: doc.cancellationReason }
      : {}),
    ...(doc.qrTokenUsedAt
      ? { qrTokenUsedAt: doc.qrTokenUsedAt.toISOString() }
      : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function listMyRegistrations(
  userId: string,
  query: { cursor?: string | undefined; limit: number },
): Promise<{
  items: EventRegistrationDto[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const filter: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(userId),
  };
  if (query.cursor) {
    filter["_id"] = { $lt: new mongoose.Types.ObjectId(query.cursor) };
  }

  const docs = await EventRegistrationModel.find(filter)
    .sort({ _id: -1 })
    .limit(query.limit + 1);

  const hasMore = docs.length > query.limit;
  const slice = hasMore ? docs.slice(0, query.limit) : docs;
  const last = slice[slice.length - 1];

  const eventIds = slice.map((r) => r.eventId);
  const events = await EventModel.find({ _id: { $in: eventIds } }).lean();
  const eventMap = new Map(events.map((e) => [e._id.toString(), e]));

  return {
    items: slice.map((reg) => {
      const ev = eventMap.get(reg.eventId.toString());
      return toRegistrationDto(reg, {
        ...(ev
          ? {
              event: {
                id: ev._id.toString(),
                title: ev.title,
                slug: ev.slug,
                startsAt: ev.startsAt.toISOString(),
                endsAt: ev.endsAt.toISOString(),
                status: ev.status,
                mode: ev.mode,
                venue: ev.venue,
              },
            }
          : {}),
      });
    }),
    nextCursor: hasMore && last ? last._id.toString() : null,
    hasMore,
  };
}

export async function listEventRegistrations(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
): Promise<EventRegistrationDto[]> {
  const event = await EventModel.findById(eventId);
  if (!event) {
    throw notFound("Event not found");
  }
  if (!isEventStaff(actorId, actorRole, event)) {
    throw forbidden(
      "Only event organizers or staff can view the participant roster",
    );
  }

  const regs = await EventRegistrationModel.find({ eventId: event._id }).sort({
    createdAt: 1,
  });

  const userIds = regs.map((r) => r.userId);
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select("_id fullName email enrollmentNumber")
    .lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  return regs.map((reg) => {
    const user = userMap.get(reg.userId.toString());
    return toRegistrationDto(reg, {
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
