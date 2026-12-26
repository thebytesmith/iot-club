import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: "../../.env" });
dotenv.config();

function parseCorsOrigins(raw: string): string[] {
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((entry) => {
      const parsed = new URL(entry);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error(`Invalid protocol for CORS origin: ${entry}`);
      }
      return parsed.origin;
    });
}

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    CORS_ORIGINS: z.string().trim().optional(),
    CORS_ORIGIN: z.string().trim().optional(),
    APP_BASE_URL: z.url("APP_BASE_URL must be a valid URL"),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    MONGODB_URI: z
      .string()
      .min(1, "MONGODB_URI is required")
      .refine(
        (val) =>
          val.startsWith("mongodb://") || val.startsWith("mongodb+srv://"),
        "MONGODB_URI must start with mongodb:// or mongodb+srv://",
      ),
    JWT_ACCESS_SECRET: z
      .string()
      .min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
    JWT_REFRESH_SECRET: z
      .string()
      .min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
    QR_SIGNING_SECRET: z
      .string()
      .min(32, "QR_SIGNING_SECRET must be at least 32 characters"),
    ACCESS_TOKEN_TTL: z.string().min(2).default("15m"),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(14),
    COOKIE_SECURE: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    CLOUDINARY_CLOUD_NAME: z
      .string()
      .min(1, "CLOUDINARY_CLOUD_NAME is required"),
    CLOUDINARY_API_KEY: z.string().min(1, "CLOUDINARY_API_KEY is required"),
    CLOUDINARY_API_SECRET: z
      .string()
      .min(1, "CLOUDINARY_API_SECRET is required"),
    EMAIL_ENABLED: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    BREVO_API_KEY: z.string().trim().optional(),
    EMAIL_FROM_ADDRESS: z.string().trim().optional(),
    EMAIL_FROM_NAME: z.string().trim().min(1).default("IoT Club"),
  })
  .transform((raw, ctx) => {
    if (raw.EMAIL_ENABLED) {
      if (!raw.BREVO_API_KEY) {
        ctx.addIssue({
          code: "custom",
          path: ["BREVO_API_KEY"],
          message: "BREVO_API_KEY is required when EMAIL_ENABLED=true",
        });
      }
      if (
        !raw.EMAIL_FROM_ADDRESS ||
        !z.email().safeParse(raw.EMAIL_FROM_ADDRESS).success
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["EMAIL_FROM_ADDRESS"],
          message:
            "EMAIL_FROM_ADDRESS must be a valid email when EMAIL_ENABLED=true",
        });
      }
    }
    const rawCors = raw.CORS_ORIGINS || raw.CORS_ORIGIN || "";
    if (!rawCors) {
      ctx.addIssue({
        code: "custom",
        path: ["CORS_ORIGINS"],
        message: "CORS_ORIGINS (or CORS_ORIGIN) is required",
      });
      return z.NEVER;
    }
    try {
      const allowedCorsOrigins = Array.from(new Set(parseCorsOrigins(rawCors)));
      if (allowedCorsOrigins.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["CORS_ORIGINS"],
          message: "At least one valid CORS origin is required",
        });
        return z.NEVER;
      }
      return {
        ...raw,
        allowedCorsOrigins,
      };
    } catch {
      ctx.addIssue({
        code: "custom",
        path: ["CORS_ORIGINS"],
        message:
          "CORS_ORIGINS must be a comma-separated list of valid http(s) URLs",
      });
      return z.NEVER;
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function loadEnv(forceReload = false): AppEnv {
  if (cachedEnv && !forceReload) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const missingOrInvalid = parsed.error.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );
    throw new Error(
      `Invalid environment configuration:\n  - ${missingOrInvalid.join("\n  - ")}`,
    );
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getEnv(): AppEnv {
  return loadEnv(false);
}

const bootstrapAdminEnvSchema = z.object({
  BOOTSTRAP_ADMIN_EMAIL: z.email().trim().toLowerCase(),
  BOOTSTRAP_ADMIN_NAME: z.string().trim().min(2).max(120),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().min(10).max(128),
});

export function loadBootstrapAdminEnv(): {
  email: string;
  fullName: string;
  password: string;
} {
  const parsed = bootstrapAdminEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues.map(
      (i) => `${i.path.join(".")}: ${i.message}`,
    );
    throw new Error(
      `Invalid bootstrap admin environment configuration:\n  - ${details.join("\n  - ")}`,
    );
  }
  return {
    email: parsed.data.BOOTSTRAP_ADMIN_EMAIL,
    fullName: parsed.data.BOOTSTRAP_ADMIN_NAME,
    password: parsed.data.BOOTSTRAP_ADMIN_PASSWORD,
  };
}
