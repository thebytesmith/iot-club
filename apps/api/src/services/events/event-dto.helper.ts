import {
  ELIGIBILITY_TIERS,
  type EligibilityTier,
  type EventDto,
  type EventStatus,
  type UserRole,
} from "@iot-club/shared";
import type { IEvent } from "../../db/models/event.model.js";
import { cleanContactInfo } from "../../lib/domain-helpers.js";

export function isEventStaff(
  actorId: string | undefined,
  actorRole: UserRole | undefined,
  event: IEvent,
): boolean {
  if (!actorId || !actorRole) {
    return false;
  }
  if (actorRole === "admin" || actorRole === "core") {
    return true;
  }
  if (event.createdBy.toString() === actorId) {
    return true;
  }
  return event.coOrganizers.some((id) => id.toString() === actorId);
}

export function normalizeAgenda(
  items: Array<{ time: string; title: string; speaker?: string | undefined }>,
) {
  return items.map((item) => ({
    time: item.time,
    title: item.title,
    ...(item.speaker ? { speaker: item.speaker } : {}),
  }));
}

export function normalizeRegistrationFields(
  items: Array<{
    key: string;
    label: string;
    type: "text" | "select" | "checkbox";
    required: boolean;
    options?: string[] | undefined;
  }>,
) {
  return items.map((field) => ({
    key: field.key,
    label: field.label,
    type: field.type,
    required: field.required,
    ...(field.options && field.options.length > 0
      ? { options: field.options }
      : {}),
  }));
}

export function normalizeMentors(
  items: Array<{
    name: string;
    role?: string | undefined;
    org?: string | undefined;
  }>,
) {
  return items.map((mentor) => ({
    name: mentor.name,
    ...(mentor.role ? { role: mentor.role } : {}),
    ...(mentor.org ? { org: mentor.org } : {}),
  }));
}

export function normalizeSponsors(
  items: Array<{
    name: string;
    logoUrl: string;
    logoPublicId?: string | undefined;
    websiteUrl?: string | undefined;
  }>,
) {
  return items.map((sponsor) => ({
    name: sponsor.name,
    logoUrl: sponsor.logoUrl,
    ...(sponsor.logoPublicId ? { logoPublicId: sponsor.logoPublicId } : {}),
    ...(sponsor.websiteUrl ? { websiteUrl: sponsor.websiteUrl } : {}),
  }));
}

function safeIsoString(value: Date | undefined, fallback: Date): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (fallback instanceof Date && !Number.isNaN(fallback.getTime())) {
    return fallback.toISOString();
  }
  return new Date(0).toISOString();
}

export function toEventDto(
  event: IEvent,
  includeGatedDetails: boolean,
  includeFeedbackUrl: boolean = includeGatedDetails,
): EventDto {
  const spotsLeft =
    event.capacity !== null
      ? Math.max(0, event.capacity - event.registeredCount)
      : null;

  const contactInfo = cleanContactInfo(event.contactInfo);

  return {
    id: event._id.toString(),
    title: event.title,
    slug: event.slug,
    ...(event.shortSummary ? { shortSummary: event.shortSummary } : {}),
    description: event.description,
    type: event.type,
    mode: event.mode,
    venue: event.venue,
    ...(includeGatedDetails && event.meetingUrl
      ? { meetingUrl: event.meetingUrl }
      : {}),
    startsAt: safeIsoString(event.startsAt, event.createdAt),
    endsAt: safeIsoString(event.endsAt, event.createdAt),
    registrationOpensAt: safeIsoString(
      event.registrationOpensAt,
      event.createdAt,
    ),
    registrationClosesAt: safeIsoString(
      event.registrationClosesAt,
      event.endsAt,
    ),
    ...(event.cancellationDeadline
      ? { cancellationDeadline: event.cancellationDeadline.toISOString() }
      : {}),
    capacity: event.capacity,
    registeredCount: event.registeredCount,
    spotsLeft,
    waitlistEnabled: event.waitlistEnabled,
    waitlistCapacity: event.waitlistCapacity,
    eligibility:
      event.eligibility &&
      (ELIGIBILITY_TIERS as readonly string[]).includes(event.eligibility)
        ? (event.eligibility as EligibilityTier)
        : "open",
    ...(event.eligibilityLabel
      ? { eligibilityLabel: event.eligibilityLabel }
      : {}),
    ...(event.eligibilityNote
      ? { eligibilityNote: event.eligibilityNote }
      : {}),
    ...(event.allowedColleges.length > 0
      ? { allowedColleges: event.allowedColleges }
      : {}),
    ...(event.allowedDepartments.length > 0
      ? { allowedDepartments: event.allowedDepartments }
      : {}),
    attendancePoints: event.attendancePoints,
    requiresPayment: event.requiresPayment,
    ...(event.requiresPayment && event.feeAmount != null
      ? { feeAmount: event.feeAmount }
      : {}),
    ...(event.requiresPayment && event.upiId ? { upiId: event.upiId } : {}),
    ...(event.requiresPayment && event.bankingName
      ? { bankingName: event.bankingName }
      : {}),
    ...(event.requiresPayment && event.paymentQr?.url
      ? { paymentQrUrl: event.paymentQr.url }
      : {}),
    ...(event.requiresPayment && event.paymentInstructions
      ? { paymentInstructions: event.paymentInstructions }
      : {}),
    ...(event.instructor?.name
      ? {
          instructor: {
            name: event.instructor.name,
            ...(event.instructor.org ? { org: event.instructor.org } : {}),
            ...(event.instructor.bio ? { bio: event.instructor.bio } : {}),
          },
        }
      : {}),
    ...(event.prerequisites ? { prerequisites: event.prerequisites } : {}),
    ...(event.toolsRequired ? { toolsRequired: event.toolsRequired } : {}),
    ...(includeGatedDetails && event.resourcesUrl
      ? { resourcesUrl: event.resourcesUrl }
      : {}),
    certificateAvailable: event.certificateAvailable,
    ...(event.minTeamSize != null ? { minTeamSize: event.minTeamSize } : {}),
    ...(event.maxTeamSize != null ? { maxTeamSize: event.maxTeamSize } : {}),
    ...(event.submissionDeadline
      ? { submissionDeadline: event.submissionDeadline.toISOString() }
      : {}),
    tracks: event.tracks,
    ...(event.prizes ? { prizes: event.prizes } : {}),
    ...(event.judgingRubric ? { judgingRubric: event.judgingRubric } : {}),
    ...(event.rulesUrl ? { rulesUrl: event.rulesUrl } : {}),
    ...(contactInfo ? { contactInfo } : {}),
    ...(includeGatedDetails && event.communityGroupUrl
      ? { communityGroupUrl: event.communityGroupUrl }
      : {}),
    ...(includeGatedDetails && event.confirmationLink
      ? { confirmationLink: event.confirmationLink }
      : {}),
    ...(includeGatedDetails && event.confirmationLinkLabel
      ? { confirmationLinkLabel: event.confirmationLinkLabel }
      : {}),
    ...(event.postRegistrationMessage
      ? { postRegistrationMessage: event.postRegistrationMessage }
      : {}),
    agenda: event.agenda.map((item) => ({
      time: item.time,
      title: item.title,
      ...(item.speaker ? { speaker: item.speaker } : {}),
    })),
    faqs: event.faqs.map((item) => ({
      question: item.question,
      answer: item.answer,
    })),
    tags: event.tags,
    ...(event.venueMapUrl ? { venueMapUrl: event.venueMapUrl } : {}),
    ...(includeFeedbackUrl && event.feedbackFormUrl
      ? { feedbackFormUrl: event.feedbackFormUrl }
      : {}),
    registrationFields: event.registrationFields.map((field) => ({
      key: field.key,
      label: field.label,
      type: field.type,
      required: field.required,
      ...(field.options && field.options.length > 0
        ? { options: field.options }
        : {}),
    })),
    ...(event.hardwareProvided
      ? { hardwareProvided: event.hardwareProvided }
      : {}),
    ...(event.certificateAvailable && event.certificateCriteria
      ? { certificateCriteria: event.certificateCriteria }
      : {}),
    mentors: event.mentors.map((mentor) => ({
      name: mentor.name,
      ...(mentor.role ? { role: mentor.role } : {}),
      ...(mentor.org ? { org: mentor.org } : {}),
    })),
    sponsors: event.sponsors.map((sponsor) => ({
      name: sponsor.name,
      logoUrl: sponsor.logoUrl,
      ...(sponsor.logoPublicId ? { logoPublicId: sponsor.logoPublicId } : {}),
      ...(sponsor.websiteUrl ? { websiteUrl: sponsor.websiteUrl } : {}),
    })),
    problemStatements: event.problemStatements.map((stmt) => ({
      track: stmt.track,
      title: stmt.title,
      description: stmt.description,
    })),
    ...(event.submissionRequirements
      ? {
          submissionRequirements: {
            requireRepoUrl: event.submissionRequirements.requireRepoUrl,
            requireDemoUrl: event.submissionRequirements.requireDemoUrl,
            requirePitchDeckUrl:
              event.submissionRequirements.requirePitchDeckUrl,
          },
        }
      : {}),
    ...(event.banner?.url && event.banner.publicId
      ? {
          banner: {
            url: event.banner.url,
            publicId: event.banner.publicId,
            ...(event.banner.alt ? { alt: event.banner.alt } : {}),
          },
        }
      : {}),
    status: event.status,
    isPublic: event.isPublic,
    createdBy: event.createdBy.toString(),
    coOrganizers: event.coOrganizers.map((id) => id.toString()),
    ...(event.cancelledAt
      ? { cancelledAt: event.cancelledAt.toISOString() }
      : {}),
    ...(event.cancellationReason
      ? { cancellationReason: event.cancellationReason }
      : {}),
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

/**
 * Deterministic time-based phase calculation for events.
 * Synced to the database on read and before manual status transitions.
 * Only published events whose endsAt has passed advance to completed.
 */
export function computeTargetEventStatus(
  currentStatus: EventStatus,
  endsAt: Date,
  now: Date = new Date(),
): EventStatus {
  if (currentStatus === "published" && now.getTime() >= endsAt.getTime()) {
    return "completed";
  }
  return currentStatus;
}
