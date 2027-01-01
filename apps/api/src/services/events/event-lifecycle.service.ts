import mongoose from "mongoose";
import type { z } from "zod";
import type { updateEventSchema, EventDto, UserRole } from "@iot-club/shared";
import { withTransaction } from "../../db/connection.js";
import { EventModel } from "../../db/models/event.model.js";
import { safeDeleteCloudinaryAsset } from "../../lib/cloudinary.js";
import { cleanContactInfo } from "../../lib/domain-helpers.js";
import {
  conflict,
  forbidden,
  notFound,
  validationError,
} from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import {
  assertValidCoOrganizers,
  normalizeAgenda,
  normalizeMentors,
  normalizeRegistrationFields,
  normalizeSponsors,
  toEventDto,
} from "./event-core.service.js";

export {
  deleteDraftEvent,
  transitionEventStatus,
} from "./event-status.service.js";

export async function updateEvent(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  input: z.infer<typeof updateEventSchema>,
  meta: RequestMeta,
): Promise<EventDto> {
  let staleQrPublicId: string | undefined;
  const staleSponsorPublicIds: string[] = [];
  const updated = await withTransaction(async (session) => {
    const event = await EventModel.findById(eventId).session(session);
    if (!event) {
      throw notFound("Event not found");
    }
    if (actorRole !== "core" && actorRole !== "admin") {
      throw forbidden("Only core and admin can update events");
    }
    if (event.status === "cancelled" || event.status === "archived") {
      throw conflict(`Cannot edit an event in ${event.status} status`);
    }

    const nextStartsAt = input.startsAt ?? event.startsAt;
    const nextEndsAt = input.endsAt ?? event.endsAt;
    const nextRegOpens = input.registrationOpensAt ?? event.registrationOpensAt;
    const nextRegCloses =
      input.registrationClosesAt ?? event.registrationClosesAt;
    const nextCancelDeadline =
      input.cancellationDeadline === null
        ? undefined
        : (input.cancellationDeadline ?? event.cancellationDeadline);

    if (nextStartsAt >= nextEndsAt) {
      throw validationError("startsAt must be before endsAt");
    }
    if (nextRegOpens >= nextRegCloses) {
      throw validationError(
        "registrationOpensAt must be before registrationClosesAt",
      );
    }
    if (nextRegOpens > nextStartsAt) {
      throw validationError("registrationOpensAt must be on or before startsAt");
    }
    if (nextRegCloses > nextEndsAt) {
      throw validationError("registrationClosesAt must be on or before endsAt");
    }
    if (nextCancelDeadline && nextCancelDeadline > nextEndsAt) {
      throw validationError("cancellationDeadline must be on or before endsAt");
    }
    const nextVenue = input.venue ?? event.venue;
    if (!nextVenue || nextVenue.trim().length < 2) {
      throw validationError("Venue is required");
    }

    if (
      input.capacity !== undefined &&
      input.capacity !== null &&
      input.capacity < event.registeredCount
    ) {
      if (actorRole !== "admin" || !input.forceCapacityReduction) {
        throw conflict(
          `Cannot reduce capacity (${input.capacity}) below registered count (${event.registeredCount})`,
        );
      }
    }

    const before = {
      title: event.title,
      capacity: event.capacity,
      startsAt: event.startsAt.toISOString(),
    };

    if (input.title !== undefined) event.title = input.title;
    if (input.slug !== undefined && input.slug !== event.slug) {
      const existingSlug = await EventModel.findOne({
        slug: input.slug,
        _id: { $ne: event._id },
      })
        .select("_id")
        .session(session)
        .lean();
      if (existingSlug) {
        throw conflict("An event with this slug already exists");
      }
      event.slug = input.slug;
    }
    if (input.shortSummary !== undefined) {
      if (input.shortSummary === null) event.set("shortSummary", undefined);
      else event.shortSummary = input.shortSummary;
    }
    if (input.description !== undefined) event.description = input.description;
    if (input.type !== undefined) event.type = input.type;
    if (input.mode !== undefined) event.mode = input.mode;
    if (input.venue !== undefined) {
      event.venue = input.venue.trim();
    }
    if (input.meetingUrl !== undefined) {
      if (input.meetingUrl === null) event.set("meetingUrl", undefined);
      else event.meetingUrl = input.meetingUrl;
    }
    event.startsAt = nextStartsAt;
    event.endsAt = nextEndsAt;
    event.registrationOpensAt = nextRegOpens;
    event.registrationClosesAt = nextRegCloses;
    if (input.cancellationDeadline !== undefined) {
      if (input.cancellationDeadline === null) {
        event.set("cancellationDeadline", undefined);
      } else {
        event.cancellationDeadline = input.cancellationDeadline;
      }
    }
    if (input.capacity !== undefined) event.capacity = input.capacity;
    if (input.waitlistEnabled !== undefined) {
      event.waitlistEnabled = input.waitlistEnabled;
    }
    if (input.waitlistCapacity !== undefined) {
      event.waitlistCapacity = input.waitlistCapacity;
    }
    if (input.eligibility !== undefined) {
      if (input.eligibility === null) event.eligibility = "open";
      else event.eligibility = input.eligibility;
    }
    if (input.eligibilityLabel !== undefined) {
      if (input.eligibilityLabel === null) {
        event.set("eligibilityLabel", undefined);
      } else {
        event.eligibilityLabel = input.eligibilityLabel;
      }
    }
    if (input.eligibilityNote !== undefined) {
      if (input.eligibilityNote === null) {
        event.set("eligibilityNote", undefined);
      } else {
        event.eligibilityNote = input.eligibilityNote;
      }
    }
    if (input.allowedColleges !== undefined) {
      event.allowedColleges =
        input.allowedColleges === null ? [] : input.allowedColleges;
    }
    if (input.allowedDepartments !== undefined) {
      event.allowedDepartments =
        input.allowedDepartments === null ? [] : input.allowedDepartments;
    }
    if (input.attendancePoints !== undefined) {
      event.attendancePoints = input.attendancePoints;
    }
    if (input.instructor !== undefined) {
      if (input.instructor === null) {
        event.set("instructor", undefined);
      } else {
        event.instructor = {
          name: input.instructor.name,
          ...(input.instructor.org ? { org: input.instructor.org } : {}),
          ...(input.instructor.bio ? { bio: input.instructor.bio } : {}),
        };
      }
    }
    if (input.prerequisites !== undefined) {
      if (input.prerequisites === null) event.set("prerequisites", undefined);
      else event.prerequisites = input.prerequisites;
    }
    if (input.toolsRequired !== undefined) {
      if (input.toolsRequired === null) event.set("toolsRequired", undefined);
      else event.toolsRequired = input.toolsRequired;
    }
    if (input.resourcesUrl !== undefined) {
      if (input.resourcesUrl === null) event.set("resourcesUrl", undefined);
      else event.resourcesUrl = input.resourcesUrl;
    }
    if (input.certificateAvailable !== undefined) {
      event.certificateAvailable = input.certificateAvailable;
    }
    const nextMinTeamSize =
      input.minTeamSize === null
        ? undefined
        : (input.minTeamSize ?? event.minTeamSize);
    const nextMaxTeamSize =
      input.maxTeamSize === null
        ? undefined
        : (input.maxTeamSize ?? event.maxTeamSize);
    if (
      nextMinTeamSize != null &&
      nextMaxTeamSize != null &&
      nextMinTeamSize > nextMaxTeamSize
    ) {
      throw validationError(
        "maxTeamSize must be greater than or equal to minTeamSize",
      );
    }
    if (input.minTeamSize !== undefined) {
      if (input.minTeamSize === null) event.set("minTeamSize", undefined);
      else event.minTeamSize = input.minTeamSize;
    }
    if (input.maxTeamSize !== undefined) {
      if (input.maxTeamSize === null) event.set("maxTeamSize", undefined);
      else event.maxTeamSize = input.maxTeamSize;
    }
    if (input.submissionDeadline !== undefined) {
      if (input.submissionDeadline === null) {
        event.set("submissionDeadline", undefined);
      } else {
        event.submissionDeadline = input.submissionDeadline;
      }
    }
    if (input.tracks !== undefined) {
      event.tracks = input.tracks;
    }
    if (input.prizes !== undefined) {
      if (input.prizes === null) event.set("prizes", undefined);
      else event.prizes = input.prizes;
    }
    if (input.judgingRubric !== undefined) {
      if (input.judgingRubric === null) event.set("judgingRubric", undefined);
      else event.judgingRubric = input.judgingRubric;
    }
    if (input.rulesUrl !== undefined) {
      if (input.rulesUrl === null) event.set("rulesUrl", undefined);
      else event.rulesUrl = input.rulesUrl;
    }
    if (input.contactInfo !== undefined) {
      const cleaned = cleanContactInfo(input.contactInfo);
      if (!cleaned) event.set("contactInfo", undefined);
      else event.contactInfo = cleaned;
    }
    if (input.communityGroupUrl !== undefined) {
      if (input.communityGroupUrl === null) {
        event.set("communityGroupUrl", undefined);
      } else {
        event.communityGroupUrl = input.communityGroupUrl;
      }
    }
    if (input.confirmationLink !== undefined) {
      if (input.confirmationLink === null) {
        event.set("confirmationLink", undefined);
      } else {
        event.confirmationLink = input.confirmationLink;
      }
    }
    if (input.confirmationLinkLabel !== undefined) {
      if (input.confirmationLinkLabel === null) {
        event.set("confirmationLinkLabel", undefined);
      } else {
        event.confirmationLinkLabel = input.confirmationLinkLabel;
      }
    }
    if (input.postRegistrationMessage !== undefined) {
      if (input.postRegistrationMessage === null) {
        event.set("postRegistrationMessage", undefined);
      } else {
        event.postRegistrationMessage = input.postRegistrationMessage;
      }
    }
    if (input.agenda !== undefined) {
      event.agenda = normalizeAgenda(input.agenda);
    }
    if (input.faqs !== undefined) {
      event.faqs = input.faqs;
    }
    if (input.tags !== undefined) {
      event.tags = input.tags;
    }
    if (input.venueMapUrl !== undefined) {
      if (input.venueMapUrl === null) event.set("venueMapUrl", undefined);
      else event.venueMapUrl = input.venueMapUrl;
    }
    if (input.feedbackFormUrl !== undefined) {
      if (input.feedbackFormUrl === null) {
        event.set("feedbackFormUrl", undefined);
      } else {
        event.feedbackFormUrl = input.feedbackFormUrl;
      }
    }
    if (input.registrationFields !== undefined) {
      event.registrationFields = normalizeRegistrationFields(
        input.registrationFields,
      );
    }
    if (input.hardwareProvided !== undefined) {
      if (input.hardwareProvided === null) {
        event.set("hardwareProvided", undefined);
      } else {
        event.hardwareProvided = input.hardwareProvided;
      }
    }
    if (!event.certificateAvailable) {
      event.set("certificateCriteria", undefined);
    } else if (input.certificateCriteria !== undefined) {
      if (input.certificateCriteria === null) {
        event.set("certificateCriteria", undefined);
      } else {
        event.certificateCriteria = input.certificateCriteria;
      }
    }
    if (input.mentors !== undefined) {
      event.mentors = normalizeMentors(input.mentors);
    }
    if (input.sponsors !== undefined) {
      const nextPublicIds = new Set(
        input.sponsors
          .map((s) => s.logoPublicId)
          .filter((id): id is string => Boolean(id)),
      );
      for (const prev of event.sponsors) {
        if (prev.logoPublicId && !nextPublicIds.has(prev.logoPublicId)) {
          staleSponsorPublicIds.push(prev.logoPublicId);
        }
      }
      event.sponsors = normalizeSponsors(input.sponsors);
    }
    if (input.problemStatements !== undefined) {
      event.problemStatements = input.problemStatements;
    }
    if (input.submissionRequirements !== undefined) {
      if (input.submissionRequirements === null) {
        event.set("submissionRequirements", undefined);
      } else {
        event.submissionRequirements = input.submissionRequirements;
      }
    }
    if (input.isPublic !== undefined) event.isPublic = input.isPublic;
    if (input.coOrganizers !== undefined) {
      await assertValidCoOrganizers(input.coOrganizers);
      event.coOrganizers = input.coOrganizers.map(
        (id) => new mongoose.Types.ObjectId(id),
      );
    }

    const nextRequiresPayment = input.requiresPayment ?? event.requiresPayment;
    if (nextRequiresPayment) {
      const nextFeeAmount =
        input.feeAmount === undefined ? event.feeAmount : input.feeAmount;
      const nextUpiId =
        input.upiId === undefined
          ? event.upiId
          : (input.upiId?.trim() ?? undefined);
      const nextBankingName =
        input.bankingName === undefined
          ? event.bankingName
          : (input.bankingName?.trim() ?? undefined);
      const nextInstructions =
        input.paymentInstructions === undefined
          ? event.paymentInstructions
          : (input.paymentInstructions?.trim() ?? undefined);

      if (nextFeeAmount == null || nextFeeAmount <= 0) {
        throw validationError(
          "Fee amount must be a positive number when payment is required",
        );
      }
      if (!nextUpiId || nextUpiId.length < 3) {
        throw validationError("UPI ID is required when payment is required");
      }
      if (!nextBankingName || nextBankingName.length < 2) {
        throw validationError(
          "Banking name is required when payment is required",
        );
      }

      event.requiresPayment = true;
      event.feeAmount = nextFeeAmount;
      event.upiId = nextUpiId;
      event.bankingName = nextBankingName;
      if (nextInstructions) {
        event.paymentInstructions = nextInstructions;
      } else {
        event.set("paymentInstructions", undefined);
      }
    } else if (input.requiresPayment === false) {
      event.requiresPayment = false;
      event.feeAmount = null;
      event.set("upiId", undefined);
      event.set("bankingName", undefined);
      event.set("paymentInstructions", undefined);
      if (event.paymentQr?.publicId) {
        staleQrPublicId = event.paymentQr.publicId;
        event.set("paymentQr", undefined);
      }
    }

    await event.save({ session });

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "EVENT_UPDATED",
        targetType: "Event",
        targetId: event._id.toString(),
        before,
        after: {
          title: event.title,
          capacity: event.capacity,
          startsAt: event.startsAt.toISOString(),
        },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return toEventDto(event, true);
  });

  if (staleQrPublicId) {
    await safeDeleteCloudinaryAsset(staleQrPublicId, meta.requestId);
  }
  if (staleSponsorPublicIds.length > 0) {
    await Promise.all(
      staleSponsorPublicIds.map((publicId) =>
        safeDeleteCloudinaryAsset(publicId, meta.requestId),
      ),
    );
  }
  return updated;
}
