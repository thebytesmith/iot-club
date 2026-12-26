import { z } from "zod";

const webEnvSchema = z.object({
  VITE_API_BASE_URL: z
    .string()
    .trim()
    .refine(
      (val) =>
        (val.startsWith("/") && !val.startsWith("//")) ||
        z.url().safeParse(val).success,
      "VITE_API_BASE_URL must be a valid URL or a relative path starting with /",
    )
    .default("http://localhost:4000/api/v1"),
});

const parsed = webEnvSchema.safeParse({
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
});

if (!parsed.success) {
  throw new Error(
    `Invalid frontend environment configuration: ${parsed.error.message}`,
  );
}

export const webEnv = parsed.data;
