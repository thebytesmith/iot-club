import crypto from "node:crypto";
import type { EventContactInfoDto } from "@iot-club/shared";

/**
 * Generates a URL-safe slug with a random 3-byte hex suffix to avoid collisions
 * when no explicit slug is provided.
 */
export function generateUniqueSlug(
  title: string,
  fallbackPrefix = "item",
): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || fallbackPrefix}-${suffix}`;
}

/**
 * Normalizes optional event/hackathon contact info and returns `undefined`
 * when all fields are empty.
 */
export function cleanContactInfo(
  input?: {
    name?: string | undefined;
    phone?: string | undefined;
    email?: string | undefined;
    socialHandle?: string | undefined;
  } | null,
): EventContactInfoDto | undefined {
  if (!input) return undefined;
  const cleaned: EventContactInfoDto = {};
  if (input.name?.trim()) cleaned.name = input.name.trim();
  if (input.phone?.trim()) cleaned.phone = input.phone.trim();
  if (input.email?.trim()) cleaned.email = input.email.trim().toLowerCase();
  if (input.socialHandle?.trim()) {
    cleaned.socialHandle = input.socialHandle.trim();
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}
