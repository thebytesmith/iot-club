import { z } from "zod";
import { httpsUrlSchema } from "./common.js";

export const instructorSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    org: z.string().trim().max(120).optional(),
    bio: z.string().trim().max(240).optional(),
  })
  .strict();

export const REGISTRATION_FIELD_TYPES = ["text", "select", "checkbox"] as const;
export type RegistrationFieldType = (typeof REGISTRATION_FIELD_TYPES)[number];

export const eventContactInfoSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().min(3).max(32).optional(),
    email: z.email().trim().toLowerCase().max(254).optional(),
    socialHandle: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const eventAgendaItemSchema = z
  .object({
    time: z.string().trim().min(1).max(60),
    title: z.string().trim().min(1).max(160),
    speaker: z.string().trim().max(120).optional(),
  })
  .strict();

export const eventFaqItemSchema = z
  .object({
    question: z.string().trim().min(1).max(240),
    answer: z.string().trim().min(1).max(1000),
  })
  .strict();

export const eventRegistrationFieldSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(
        /^[a-zA-Z0-9_-]+$/,
        "Field key must contain only letters, numbers, underscores, and hyphens",
      ),
    label: z.string().trim().min(1).max(120),
    type: z.enum(REGISTRATION_FIELD_TYPES),
    required: z.boolean().default(false),
    options: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  })
  .strict();

export const eventMentorSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    role: z.string().trim().max(120).optional(),
    org: z.string().trim().max(120).optional(),
  })
  .strict();

export const eventSponsorSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    logoUrl: httpsUrlSchema,
    logoPublicId: z.string().trim().min(1).max(240).optional(),
    websiteUrl: httpsUrlSchema.optional(),
  })
  .strict();

export const eventProblemStatementSchema = z
  .object({
    track: z.string().trim().min(1).max(80),
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().min(1).max(2000),
  })
  .strict();

export const eventSubmissionRequirementsSchema = z
  .object({
    requireRepoUrl: z.boolean().default(false),
    requireDemoUrl: z.boolean().default(false),
    requirePitchDeckUrl: z.boolean().default(false),
  })
  .strict();

export const tagsSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(20)
  .transform((items) =>
    Array.from(new Set(items.map((item) => item.trim()).filter(Boolean))),
  );

export function validateRegistrationFields(
  fields: Array<z.infer<typeof eventRegistrationFieldSchema>> | undefined,
  ctx: z.RefinementCtx,
): void {
  if (!fields) return;
  const seenKeys = new Set<string>();
  fields.forEach((field, index) => {
    if (seenKeys.has(field.key)) {
      ctx.addIssue({
        code: "custom",
        message: `Duplicate registration field key "${field.key}"`,
        path: ["registrationFields", index, "key"],
      });
    } else {
      seenKeys.add(field.key);
    }
    if (
      field.type === "select" &&
      (!field.options || field.options.length === 0)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Select fields require at least one option",
        path: ["registrationFields", index, "options"],
      });
    }
  });
}

export interface EventInstructorDto {
  name: string;
  org?: string;
  bio?: string;
}

export interface EventContactInfoDto {
  name?: string;
  phone?: string;
  email?: string;
  socialHandle?: string;
}

export interface EventAgendaItemDto {
  time: string;
  title: string;
  speaker?: string;
}

export interface EventFaqItemDto {
  question: string;
  answer: string;
}

export interface EventRegistrationFieldDto {
  key: string;
  label: string;
  type: RegistrationFieldType;
  required: boolean;
  options?: string[];
}

export interface EventMentorDto {
  name: string;
  role?: string;
  org?: string;
}

export interface EventSponsorDto {
  name: string;
  logoUrl: string;
  logoPublicId?: string;
  websiteUrl?: string;
}

export interface EventProblemStatementDto {
  track: string;
  title: string;
  description: string;
}

export interface EventSubmissionRequirementsDto {
  requireRepoUrl: boolean;
  requireDemoUrl: boolean;
  requirePitchDeckUrl: boolean;
}
