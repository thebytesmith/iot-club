import { z } from "zod";
import type {
  EventAgendaItemDto,
  EventContactInfoDto,
  EventDto,
  EventFaqItemDto,
  EventMentorDto,
  EventProblemStatementDto,
  EventRegistrationFieldDto,
  EventSponsorDto,
  EventSubmissionRequirementsDto,
  EventType,
} from "@iot-club/shared";

export function validateCustomAnswersClient(
  fields: EventRegistrationFieldDto[] | undefined,
  values: Record<string, string | boolean>,
): Record<string, string> {
  if (!fields || fields.length === 0) return {};
  const shape: Record<string, z.ZodType> = {};

  for (const field of fields) {
    if (field.type === "checkbox") {
      shape[field.key] = field.required
        ? z.literal(true, {
            error: `"${field.label}" is required`,
          })
        : z.boolean().optional();
    } else if (field.type === "select") {
      const options = field.options ?? [];
      shape[field.key] = field.required
        ? z
            .string()
            .trim()
            .min(1, `"${field.label}" is required`)
            .refine((v) => options.includes(v), "Select a valid option")
        : z
            .string()
            .trim()
            .refine(
              (v) => v === "" || options.includes(v),
              "Select a valid option",
            )
            .optional();
    } else {
      shape[field.key] = field.required
        ? z
            .string()
            .trim()
            .min(1, `"${field.label}" is required`)
            .max(500, "Maximum 500 characters")
        : z.string().trim().max(500, "Maximum 500 characters").optional();
    }
  }

  const schema = z.object(shape);
  const parsed = schema.safeParse(values);
  if (parsed.success) return {};

  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}

export function buildCleanCustomAnswersPayload(
  fields: EventRegistrationFieldDto[] | undefined,
  values: Record<string, string | boolean>,
): Record<string, string | boolean> | undefined {
  if (!fields || fields.length === 0) return undefined;
  const cleaned: Record<string, string | boolean> = {};
  for (const field of fields) {
    const val = values[field.key];
    if (field.type === "checkbox") {
      if (typeof val === "boolean") {
        cleaned[field.key] = val;
      }
    } else if (typeof val === "string" && val.trim()) {
      cleaned[field.key] = val.trim();
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export interface EventExtendedFormState {
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  contactSocialHandle: string;
  communityGroupUrl: string;
  postRegistrationMessage: string;
  venueMapUrl: string;
  feedbackFormUrl: string;
  tagsText: string;
  agenda: EventAgendaItemDto[];
  faqs: EventFaqItemDto[];
  registrationFields: EventRegistrationFieldDto[];
  hardwareProvided: string;
  certificateCriteria: string;
  mentors: EventMentorDto[];
  sponsors: Array<EventSponsorDto & { pendingLogoFile?: File }>;
  problemStatements: EventProblemStatementDto[];
  submissionRequirements: EventSubmissionRequirementsDto;
}

export const EMPTY_EXTENDED_STATE: EventExtendedFormState = {
  contactName: "",
  contactPhone: "",
  contactEmail: "",
  contactSocialHandle: "",
  communityGroupUrl: "",
  postRegistrationMessage: "",
  venueMapUrl: "",
  feedbackFormUrl: "",
  tagsText: "",
  agenda: [],
  faqs: [],
  registrationFields: [],
  hardwareProvided: "",
  certificateCriteria: "",
  mentors: [],
  sponsors: [],
  problemStatements: [],
  submissionRequirements: {
    requireRepoUrl: false,
    requireDemoUrl: false,
    requirePitchDeckUrl: false,
  },
};

export function eventToExtendedState(event: EventDto): EventExtendedFormState {
  return {
    contactName: event.contactInfo?.name ?? "",
    contactPhone: event.contactInfo?.phone ?? "",
    contactEmail: event.contactInfo?.email ?? "",
    contactSocialHandle: event.contactInfo?.socialHandle ?? "",
    communityGroupUrl: event.communityGroupUrl ?? "",
    postRegistrationMessage: event.postRegistrationMessage ?? "",
    venueMapUrl: event.venueMapUrl ?? "",
    feedbackFormUrl: event.feedbackFormUrl ?? "",
    tagsText: (event.tags ?? []).join(", "),
    agenda: (event.agenda ?? []).map((item) => ({ ...item })),
    faqs: (event.faqs ?? []).map((item) => ({ ...item })),
    registrationFields: (event.registrationFields ?? []).map((field) => ({
      ...field,
      ...(field.options ? { options: [...field.options] } : {}),
    })),
    hardwareProvided: event.hardwareProvided ?? "",
    certificateCriteria: event.certificateCriteria ?? "",
    mentors: (event.mentors ?? []).map((m) => ({ ...m })),
    sponsors: (event.sponsors ?? []).map((s) => ({ ...s })),
    problemStatements: (event.problemStatements ?? []).map((p) => ({ ...p })),
    submissionRequirements: {
      requireRepoUrl: Boolean(event.submissionRequirements?.requireRepoUrl),
      requireDemoUrl: Boolean(event.submissionRequirements?.requireDemoUrl),
      requirePitchDeckUrl: Boolean(
        event.submissionRequirements?.requirePitchDeckUrl,
      ),
    },
  };
}

function cleanOptionalText(val: string): string | undefined {
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function buildSharedExtendedFields(state: EventExtendedFormState) {
  const contactInfo: EventContactInfoDto = {};
  if (state.contactName.trim()) contactInfo.name = state.contactName.trim();
  if (state.contactPhone.trim()) contactInfo.phone = state.contactPhone.trim();
  if (state.contactEmail.trim()) {
    contactInfo.email = state.contactEmail.trim().toLowerCase();
  }
  if (state.contactSocialHandle.trim()) {
    contactInfo.socialHandle = state.contactSocialHandle.trim();
  }
  const hasContactInfo = Object.keys(contactInfo).length > 0;

  const tags = Array.from(
    new Set(
      state.tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  );

  return {
    contactInfo: hasContactInfo ? contactInfo : undefined,
    tags,
    agenda: state.agenda
      .filter((a) => a.time.trim() && a.title.trim())
      .map((a) => ({
        time: a.time.trim(),
        title: a.title.trim(),
        ...(a.speaker?.trim() ? { speaker: a.speaker.trim() } : {}),
      })),
    faqs: state.faqs
      .filter((f) => f.question.trim() && f.answer.trim())
      .map((f) => ({
        question: f.question.trim(),
        answer: f.answer.trim(),
      })),
    registrationFields: state.registrationFields
      .filter((f) => f.key.trim() && f.label.trim())
      .map((f) => ({
        key: f.key.trim(),
        label: f.label.trim(),
        type: f.type,
        required: f.required,
        ...(f.type === "select"
          ? {
              options: (f.options ?? []).map((o) => o.trim()).filter(Boolean),
            }
          : {}),
      })),
    mentors: state.mentors
      .filter((m) => m.name.trim())
      .map((m) => ({
        name: m.name.trim(),
        ...(m.role?.trim() ? { role: m.role.trim() } : {}),
        ...(m.org?.trim() ? { org: m.org.trim() } : {}),
      })),
    sponsors: state.sponsors
      .filter((s) => s.name.trim() && s.logoUrl.trim())
      .map((s) => ({
        name: s.name.trim(),
        logoUrl: s.logoUrl.trim(),
        ...(s.logoPublicId ? { logoPublicId: s.logoPublicId } : {}),
        ...(s.websiteUrl?.trim() ? { websiteUrl: s.websiteUrl.trim() } : {}),
      })),
    problemStatements: state.problemStatements
      .filter((p) => p.track.trim() && p.title.trim() && p.description.trim())
      .map((p) => ({
        track: p.track.trim(),
        title: p.title.trim(),
        description: p.description.trim(),
      })),
    submissionRequirements: {
      requireRepoUrl: state.submissionRequirements.requireRepoUrl,
      requireDemoUrl: state.submissionRequirements.requireDemoUrl,
      requirePitchDeckUrl: state.submissionRequirements.requirePitchDeckUrl,
    },
  };
}

export function buildExtendedCreatePayload(
  state: EventExtendedFormState,
  eventType: EventType,
  certificateAvailable: boolean,
) {
  const shared = buildSharedExtendedFields(state);
  const isWorkshopType =
    eventType === "workshop" ||
    eventType === "session" ||
    eventType === "seminar";
  const isCompetitionType = eventType === "competition";

  return {
    ...(shared.contactInfo ? { contactInfo: shared.contactInfo } : {}),
    ...(cleanOptionalText(state.communityGroupUrl)
      ? { communityGroupUrl: cleanOptionalText(state.communityGroupUrl) }
      : {}),
    ...(cleanOptionalText(state.postRegistrationMessage)
      ? {
          postRegistrationMessage: cleanOptionalText(
            state.postRegistrationMessage,
          ),
        }
      : {}),
    ...(cleanOptionalText(state.venueMapUrl)
      ? { venueMapUrl: cleanOptionalText(state.venueMapUrl) }
      : {}),
    ...(cleanOptionalText(state.feedbackFormUrl)
      ? { feedbackFormUrl: cleanOptionalText(state.feedbackFormUrl) }
      : {}),
    tags: shared.tags,
    agenda: shared.agenda,
    faqs: shared.faqs,
    registrationFields: shared.registrationFields,
    ...(isWorkshopType
      ? {
          ...(cleanOptionalText(state.hardwareProvided)
            ? { hardwareProvided: cleanOptionalText(state.hardwareProvided) }
            : {}),
          ...(certificateAvailable &&
          cleanOptionalText(state.certificateCriteria)
            ? {
                certificateCriteria: cleanOptionalText(
                  state.certificateCriteria,
                ),
              }
            : {}),
        }
      : {}),
    ...(isCompetitionType
      ? {
          mentors: shared.mentors,
          sponsors: shared.sponsors,
          problemStatements: shared.problemStatements,
          submissionRequirements: shared.submissionRequirements,
        }
      : {
          mentors: [],
          sponsors: [],
          problemStatements: [],
        }),
  };
}

export function buildExtendedUpdatePayload(
  state: EventExtendedFormState,
  eventType: EventType,
  certificateAvailable: boolean,
) {
  const shared = buildSharedExtendedFields(state);
  const isWorkshopType =
    eventType === "workshop" ||
    eventType === "session" ||
    eventType === "seminar";
  const isCompetitionType = eventType === "competition";

  return {
    contactInfo: shared.contactInfo ?? null,
    communityGroupUrl: cleanOptionalText(state.communityGroupUrl) ?? null,
    postRegistrationMessage:
      cleanOptionalText(state.postRegistrationMessage) ?? null,
    venueMapUrl: cleanOptionalText(state.venueMapUrl) ?? null,
    feedbackFormUrl: cleanOptionalText(state.feedbackFormUrl) ?? null,
    tags: shared.tags,
    agenda: shared.agenda,
    faqs: shared.faqs,
    registrationFields: shared.registrationFields,
    ...(isWorkshopType
      ? {
          hardwareProvided: cleanOptionalText(state.hardwareProvided) ?? null,
          certificateCriteria: certificateAvailable
            ? (cleanOptionalText(state.certificateCriteria) ?? null)
            : null,
        }
      : { hardwareProvided: null, certificateCriteria: null }),
    ...(isCompetitionType
      ? {
          mentors: shared.mentors,
          sponsors: shared.sponsors,
          problemStatements: shared.problemStatements,
          submissionRequirements: shared.submissionRequirements,
        }
      : {
          mentors: [],
          sponsors: [],
          problemStatements: [],
          submissionRequirements: null,
        }),
  };
}
