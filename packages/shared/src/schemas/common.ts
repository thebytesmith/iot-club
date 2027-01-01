import { z } from "zod";

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
export const PROJECT_MAX_IMAGES = 5;

export interface MediaAssetDto {
  url: string;
  publicId: string;
  alt?: string;
}

export const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export const objectIdSchema = z
  .string()
  .trim()
  .regex(OBJECT_ID_REGEX, "Invalid resource identifier");

export const idParamSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const slugParamSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^[a-z0-9-]+$/,
        "Page link must contain only lowercase letters, numbers, and hyphens",
      )
      .min(3)
      .max(120),
  })
  .strict();

export const eventRegistrationParamSchema = z
  .object({
    id: objectIdSchema,
    registrationId: objectIdSchema,
  })
  .strict();

export const projectImageParamSchema = z
  .object({
    id: objectIdSchema,
    imageId: z
      .string()
      .trim()
      .min(1, "Image identifier is required")
      .max(240)
      .refine((v) => !v.includes(".."), "Invalid image identifier"),
  })
  .strict();

export const httpsUrlSchema = z
  .url("Must be a valid URL")
  .trim()
  .refine((val) => val.startsWith("https://"), {
    error: "URL must use https://",
  });

export const httpOrHttpsUrlSchema = z
  .string()
  .trim()
  .max(500, "Confirmation link must be 500 characters or fewer")
  .pipe(z.url("Enter a valid http:// or https:// URL"))
  .refine((val) => val.startsWith("http://") || val.startsWith("https://"), {
    error: "URL must start with http:// or https://",
  });

export const optionalConfirmationLinkCreateSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === "" ? undefined : v))
  .pipe(httpOrHttpsUrlSchema.optional());

export const optionalConfirmationLinkUpdateSchema = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v))
  .pipe(httpOrHttpsUrlSchema.nullable().optional());

export const optionalConfirmationLinkLabelCreateSchema = z
  .string()
  .trim()
  .max(60, "Button label must be 60 characters or fewer")
  .optional()
  .transform((v) => (v === "" ? undefined : v));

export const optionalConfirmationLinkLabelUpdateSchema = z
  .string()
  .trim()
  .max(60, "Button label must be 60 characters or fewer")
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v));

export const optionalEligibilityLabelCreateSchema = z
  .string()
  .trim()
  .max(60, "Custom badge text must be 60 characters or fewer")
  .optional()
  .transform((v) => (v === "" ? undefined : v));

export const optionalEligibilityLabelUpdateSchema = z
  .string()
  .trim()
  .max(60, "Custom badge text must be 60 characters or fewer")
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v));

export const optionalEligibilityNoteCreateSchema = z
  .string()
  .trim()
  .max(240, "Note for students must be 240 characters or fewer")
  .optional()
  .transform((v) => (v === "" ? undefined : v));

export const optionalEligibilityNoteUpdateSchema = z
  .string()
  .trim()
  .max(240, "Note for students must be 240 characters or fewer")
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v));

export const allowedDepartmentsSchema = z.preprocess(
  (val: unknown) => {
    if (!Array.isArray(val)) return val;
    const items = val as unknown[];
    return Array.from(
      new Set(
        items
          .map((item) => (typeof item === "string" ? item.trim() : item))
          .filter((item) => item !== ""),
      ),
    );
  },
  z
    .array(
      z
        .string()
        .trim()
        .min(1, "Department name cannot be empty")
        .max(100, "Department name must be 100 characters or fewer"),
    )
    .max(20, "You can list at most 20 allowed departments"),
);

export const allowedCollegesSchema = z.preprocess(
  (val: unknown) => {
    if (!Array.isArray(val)) return val;
    const items = val as unknown[];
    return Array.from(
      new Set(
        items
          .map((item) => (typeof item === "string" ? item.trim() : item))
          .filter((item) => item !== ""),
      ),
    );
  },
  z
    .array(
      z
        .string()
        .trim()
        .min(1, "College name cannot be empty")
        .max(160, "College name must be 160 characters or fewer"),
    )
    .max(20, "You can list at most 20 allowed colleges"),
);

export const isoDateSchema = z.coerce.date();

export const cursorPaginationQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
