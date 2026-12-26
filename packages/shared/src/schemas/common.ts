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
        "Slug must contain lowercase letters, numbers, and hyphens",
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

export const isoDateSchema = z.coerce.date();

export const cursorPaginationQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
