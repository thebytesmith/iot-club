import mongoose from "mongoose";
import type { z } from "zod";
import type {
  createEventSchema,
  EventDto,
  EventMode,
  UserRole,
} from "@iot-club/shared";
import { withTransaction } from "../../db/connection.js";
import { EventModel } from "../../db/models/event.model.js";
import { UserModel } from "../../db/models/user.model.js";
import {
  cleanContactInfo,
  generateUniqueSlug,
} from "../../lib/domain-helpers.js";
import { conflict, forbidden } from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import {
  normalizeAgenda,
  normalizeMentors,
  normalizeRegistrationFields,
  normalizeSponsors,
  toEventDto,
} from "./event-dto.helper.js";

export {
  computeTargetEventStatus,
  isEventStaff,
  normalizeAgenda,
  normalizeMentors,
  normalizeRegistrationFields,
  normalizeSponsors,
  toEventDto,
} from "./event-dto.helper.js";
export {
  getEventById,
  getEventBySlug,
  listEvents,
  syncDueEventPhases,
} from "./event-queries.service.js";

export async function assertValidCoOrganizers(
  coOrganizerIds: string[],
): Promise<void> {
  if (coOrganizerIds.length === 0) {
    return;
  }
  const uniqueIds = Array.from(new Set(coOrganizerIds));
  const users = await UserModel.find({
    _id: { $in: uniqueIds.map((id) => new mongoose.Types.ObjectId(id)) },
    status: "active",
    role: { $in: ["member", "core"] },
  })
    .select("_id")
    .lean();
  if (users.length !== uniqueIds.length) {
    throw forbidden("Co-organizers must be active club members or core staff");
  }
}

export async function createEvent(
  actorId: string,
  actorRole: UserRole,
  input: z.infer<typeof createEventSchema>,
  meta: RequestMeta,
): Promise<EventDto> {
  if (actorRole !== "admin" && actorRole !== "core") {
    throw forbidden("Only core members or admins can create events");
  }

  await assertValidCoOrganizers(input.coOrganizers);

  const slug = input.slug ?? generateUniqueSlug(input.title, "event");
  const existingSlug = await EventModel.findOne({ slug }).lean();
  if (existingSlug) {
    throw conflict("An event with this slug already exists");
  }

  const cleanedContactInfo = cleanContactInfo(input.contactInfo);

  return withTransaction(async (session) => {
    const created = await EventModel.create(
      [
        {
          title: input.title,
          slug,
          ...(input.shortSummary ? { shortSummary: input.shortSummary } : {}),
          description: input.description,
          type: input.type,
          mode: input.mode,
          venue: input.venue.trim(),
          ...(input.meetingUrl ? { meetingUrl: input.meetingUrl } : {}),
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          registrationOpensAt: input.registrationOpensAt,
          registrationClosesAt: input.registrationClosesAt,
          ...(input.cancellationDeadline
            ? { cancellationDeadline: input.cancellationDeadline }
            : {}),
          capacity: input.capacity,
          registeredCount: 0,
          waitlistEnabled: input.waitlistEnabled,
          waitlistCapacity: input.waitlistCapacity ?? null,
          eligibility: input.eligibility,
          ...(input.eligibilityLabel
            ? { eligibilityLabel: input.eligibilityLabel }
            : {}),
          ...(input.eligibilityNote
            ? { eligibilityNote: input.eligibilityNote }
            : {}),
          allowedColleges: input.allowedColleges ?? [],
          allowedDepartments: input.allowedDepartments ?? [],
          attendancePoints: input.attendancePoints,
          requiresPayment: input.requiresPayment,
          ...(input.requiresPayment && input.feeAmount != null
            ? { feeAmount: input.feeAmount }
            : { feeAmount: null }),
          ...(input.requiresPayment && input.upiId
            ? { upiId: input.upiId.trim() }
            : {}),
          ...(input.requiresPayment && input.bankingName
            ? { bankingName: input.bankingName.trim() }
            : {}),
          ...(input.requiresPayment && input.paymentInstructions
            ? { paymentInstructions: input.paymentInstructions.trim() }
            : {}),
          ...(input.instructor
            ? {
                instructor: {
                  name: input.instructor.name,
                  ...(input.instructor.org ? { org: input.instructor.org } : {}),
                  ...(input.instructor.bio ? { bio: input.instructor.bio } : {}),
                },
              }
            : {}),
          ...(input.prerequisites ? { prerequisites: input.prerequisites } : {}),
          ...(input.toolsRequired ? { toolsRequired: input.toolsRequired } : {}),
          ...(input.resourcesUrl ? { resourcesUrl: input.resourcesUrl } : {}),
          certificateAvailable: input.certificateAvailable,
          ...(input.minTeamSize != null
            ? { minTeamSize: input.minTeamSize }
            : {}),
          ...(input.maxTeamSize != null
            ? { maxTeamSize: input.maxTeamSize }
            : {}),
          ...(input.submissionDeadline
            ? { submissionDeadline: input.submissionDeadline }
            : {}),
          tracks: input.tracks,
          ...(input.prizes ? { prizes: input.prizes } : {}),
          ...(input.judgingRubric ? { judgingRubric: input.judgingRubric } : {}),
          ...(input.rulesUrl ? { rulesUrl: input.rulesUrl } : {}),
          ...(cleanedContactInfo ? { contactInfo: cleanedContactInfo } : {}),
          ...(input.communityGroupUrl
            ? { communityGroupUrl: input.communityGroupUrl }
            : {}),
          ...(input.confirmationLink
            ? { confirmationLink: input.confirmationLink }
            : {}),
          ...(input.confirmationLinkLabel
            ? { confirmationLinkLabel: input.confirmationLinkLabel }
            : {}),
          ...(input.postRegistrationMessage
            ? { postRegistrationMessage: input.postRegistrationMessage }
            : {}),
          agenda: normalizeAgenda(input.agenda),
          faqs: input.faqs,
          tags: input.tags,
          ...(input.venueMapUrl ? { venueMapUrl: input.venueMapUrl } : {}),
          ...(input.feedbackFormUrl
            ? { feedbackFormUrl: input.feedbackFormUrl }
            : {}),
          registrationFields: normalizeRegistrationFields(
            input.registrationFields,
          ),
          ...(input.hardwareProvided
            ? { hardwareProvided: input.hardwareProvided }
            : {}),
          ...(input.certificateAvailable && input.certificateCriteria
            ? { certificateCriteria: input.certificateCriteria }
            : {}),
          mentors: normalizeMentors(input.mentors),
          sponsors: normalizeSponsors(input.sponsors),
          problemStatements: input.problemStatements,
          ...(input.submissionRequirements
            ? { submissionRequirements: input.submissionRequirements }
            : {}),
          status: "draft",
          isPublic: input.isPublic,
          createdBy: new mongoose.Types.ObjectId(actorId),
          coOrganizers: input.coOrganizers.map(
            (id) => new mongoose.Types.ObjectId(id),
          ),
        },
      ],
      { session },
    );

    const event = created[0];
    if (!event) {
      throw new Error("Failed to create event");
    }

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "EVENT_CREATED",
        targetType: "Event",
        targetId: event._id.toString(),
        after: { title: event.title, slug: event.slug, status: event.status },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return toEventDto(event, true);
  });
}

/**
 * Idempotently backfills legacy Event documents missing required `venue` or
 * `registrationOpensAt` fields before schema enforcement.
 */
export async function backfillRequiredEventFields(): Promise<{
  updatedCount: number;
}> {
  interface LegacyEventRow {
    _id: mongoose.Types.ObjectId;
    mode: EventMode;
    venue?: string | null;
    startsAt: Date;
    registrationClosesAt: Date;
    createdAt?: Date;
    registrationOpensAt?: Date | null;
  }

  const legacyEvents = await EventModel.find({
    $or: [
      { venue: { $exists: false } },
      { venue: null },
      { venue: "" },
      { registrationOpensAt: { $exists: false } },
      { registrationOpensAt: null },
    ],
  })
    .select(
      "_id mode venue startsAt registrationClosesAt createdAt registrationOpensAt",
    )
    .lean<LegacyEventRow[]>();

  let updatedCount = 0;
  for (const doc of legacyEvents) {
    const update: Record<string, unknown> = {};
    if (!doc.venue?.trim()) {
      update["venue"] = doc.mode === "online" ? "Online" : "TBA";
    }
    if (!doc.registrationOpensAt) {
      const upperBoundMs = Math.min(
        doc.startsAt.getTime(),
        doc.registrationClosesAt.getTime() - 1000,
      );
      const createdMs =
        doc.createdAt instanceof Date ? doc.createdAt.getTime() : upperBoundMs;
      update["registrationOpensAt"] = new Date(
        Math.min(createdMs, upperBoundMs),
      );
    }
    if (Object.keys(update).length > 0) {
      await EventModel.updateOne({ _id: doc._id }, { $set: update });
      updatedCount += 1;
    }
  }
  return { updatedCount };
}
