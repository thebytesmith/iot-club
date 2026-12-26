import mongoose from "mongoose";
import type { EventDto, EventStatus, UserRole } from "@iot-club/shared";
import { withTransaction } from "../../db/connection.js";
import { EventRegistrationModel } from "../../db/models/event-registration.model.js";
import { EventModel } from "../../db/models/event.model.js";
import { safeDeleteCloudinaryAsset } from "../../lib/cloudinary.js";
import { conflict, forbidden, notFound } from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import { computeTargetEventStatus, toEventDto } from "./event-core.service.js";

const VALID_TRANSITIONS: Record<EventStatus, EventStatus[]> = {
  draft: ["published", "cancelled"],
  published: ["completed", "cancelled"],
  completed: ["archived"],
  cancelled: ["published"],
  archived: [],
};

export async function transitionEventStatus(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  nextStatus: EventStatus,
  reason: string | undefined,
  meta: RequestMeta,
): Promise<EventDto> {
  return withTransaction(async (session) => {
    const event = await EventModel.findById(eventId).session(session);
    if (!event) {
      throw notFound("Event not found");
    }
    if (actorRole !== "core" && actorRole !== "admin") {
      throw forbidden("Only core and admin can manage event status");
    }

    const syncedStatus = computeTargetEventStatus(event.status, event.endsAt);
    if (syncedStatus !== event.status) {
      event.status = syncedStatus;
    }

    const allowedNext = VALID_TRANSITIONS[event.status];
    if (!allowedNext.includes(nextStatus)) {
      throw conflict(
        `Invalid event status transition from ${event.status} to ${nextStatus}`,
      );
    }

    const previousStatus = event.status;
    event.status = nextStatus;

    if (nextStatus === "cancelled") {
      event.cancelledAt = new Date();
      event.cancelledBy = new mongoose.Types.ObjectId(actorId);
      if (reason) {
        event.cancellationReason = reason;
      }

      const registrations = await EventRegistrationModel.find(
        {
          eventId: event._id,
          status: { $in: ["confirmed", "waitlisted"] },
        },
        "_id status",
      )
        .session(session)
        .lean();

      if (registrations.length > 0) {
        const cancelledAt = new Date();
        await EventRegistrationModel.bulkWrite(
          registrations.map((registration) => ({
            updateOne: {
              filter: { _id: registration._id, status: registration.status },
              update: {
                $set: {
                  statusBeforeEventCancellation: registration.status,
                  status: "event_cancelled",
                  cancelledAt,
                  cancellationReason:
                    reason ?? "Event cancelled by organizers",
                },
              },
            },
          })),
          { session },
        );
      }
    }

    if (previousStatus === "cancelled" && nextStatus === "published") {
      event.set("cancelledAt", undefined);
      event.set("cancelledBy", undefined);
      event.set("cancellationReason", undefined);
      const registrations = await EventRegistrationModel.find(
        { eventId: event._id, status: "event_cancelled" },
        "_id statusBeforeEventCancellation",
      )
        .session(session)
        .lean();

      if (registrations.length > 0) {
        await EventRegistrationModel.bulkWrite(
          registrations.map((registration) => ({
            updateOne: {
              filter: { _id: registration._id, status: "event_cancelled" },
              update: {
                $set: {
                  status:
                    registration.statusBeforeEventCancellation ?? "confirmed",
                },
                $unset: {
                  cancelledAt: "",
                  cancellationReason: "",
                  statusBeforeEventCancellation: "",
                },
              },
            },
          })),
          { session },
        );
      }
    }

    await event.save({ session });

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: `EVENT_STATUS_${nextStatus.toUpperCase()}`,
        targetType: "Event",
        targetId: event._id.toString(),
        before: { status: previousStatus },
        after: { status: nextStatus },
        ...(reason ? { reason } : {}),
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return toEventDto(event, true);
  });
}

export async function deleteDraftEvent(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  meta: RequestMeta,
): Promise<void> {
  const bannerPublicId = await withTransaction(async (session) => {
    const event = await EventModel.findById(eventId).session(session);
    if (!event) {
      throw notFound("Event not found");
    }
    if (actorRole !== "admin") {
      throw forbidden("Only admins can delete events");
    }
    if (event.status !== "draft") {
      throw conflict("Only draft events can be hard-deleted");
    }

    const regCount = await EventRegistrationModel.countDocuments({
      eventId: event._id,
    }).session(session);
    if (regCount > 0) {
      throw conflict(
        "Cannot delete an event with existing registration history",
      );
    }

    const existingBannerPublicId = event.banner?.publicId;
    const existingQrPublicId = event.paymentQr?.publicId;
    const existingSponsorPublicIds = event.sponsors
      .map((s) => s.logoPublicId)
      .filter((id): id is string => Boolean(id));
    await EventModel.deleteOne({ _id: event._id }).session(session);

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "EVENT_DELETED",
        targetType: "Event",
        targetId: event._id.toString(),
        before: { title: event.title, slug: event.slug },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return {
      existingBannerPublicId,
      existingQrPublicId,
      existingSponsorPublicIds,
    };
  });

  if (bannerPublicId.existingBannerPublicId) {
    await safeDeleteCloudinaryAsset(
      bannerPublicId.existingBannerPublicId,
      meta.requestId,
    );
  }
  if (bannerPublicId.existingQrPublicId) {
    await safeDeleteCloudinaryAsset(
      bannerPublicId.existingQrPublicId,
      meta.requestId,
    );
  }
  if (bannerPublicId.existingSponsorPublicIds.length > 0) {
    await Promise.all(
      bannerPublicId.existingSponsorPublicIds.map((publicId) =>
        safeDeleteCloudinaryAsset(publicId, meta.requestId),
      ),
    );
  }
}
