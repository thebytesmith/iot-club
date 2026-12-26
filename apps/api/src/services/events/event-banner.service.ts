import type { EventDto, UserRole } from "@iot-club/shared";
import { EventModel } from "../../db/models/event.model.js";
import {
  mediaStorage,
  safeDeleteCloudinaryAsset,
} from "../../lib/cloudinary.js";
import {
  assertValidRasterImage,
  normalizeOptionalAltText,
} from "../../lib/image-validation.js";
import { forbidden, notFound } from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import { isEventStaff, toEventDto } from "./event-core.service.js";

export async function uploadEventBanner(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  fileBuffer: Buffer,
  meta: RequestMeta,
  altText?: unknown,
): Promise<EventDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can manage event banners");
  }
  assertValidRasterImage(fileBuffer);
  const cleanAlt = normalizeOptionalAltText(altText);

  const event = await EventModel.findById(eventId);
  if (!event) {
    throw notFound("Event not found");
  }

  const previousPublicId = event.banner?.publicId;
  const uploaded = await mediaStorage.uploadImage(fileBuffer, "events");

  try {
    event.banner = {
      url: uploaded.url,
      publicId: uploaded.publicId,
      ...(cleanAlt ? { alt: cleanAlt } : {}),
    };
    await event.save();

    await recordAuditLog({
      actorId,
      actorRole,
      action: "EVENT_BANNER_UPDATED",
      targetType: "Event",
      targetId: event._id.toString(),
      requestId: meta.requestId,
      ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
      ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
    });
  } catch (err) {
    await safeDeleteCloudinaryAsset(uploaded.publicId, meta.requestId);
    throw err;
  }

  if (previousPublicId && previousPublicId !== uploaded.publicId) {
    await safeDeleteCloudinaryAsset(previousPublicId, meta.requestId);
  }

  return toEventDto(event, true);
}

export async function removeEventBanner(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  meta: RequestMeta,
): Promise<EventDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can manage event banners");
  }

  const event = await EventModel.findById(eventId);
  if (!event) {
    throw notFound("Event not found");
  }

  const previousPublicId = event.banner?.publicId;
  event.set("banner", undefined);
  await event.save();

  await recordAuditLog({
    actorId,
    actorRole,
    action: "EVENT_BANNER_REMOVED",
    targetType: "Event",
    targetId: event._id.toString(),
    requestId: meta.requestId,
    ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
  });

  if (previousPublicId) {
    await safeDeleteCloudinaryAsset(previousPublicId, meta.requestId);
  }

  return toEventDto(event, true);
}

export async function uploadEventSponsorLogo(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  fileBuffer: Buffer,
  meta: RequestMeta,
): Promise<{ url: string; publicId: string }> {
  assertValidRasterImage(fileBuffer);

  const event = await EventModel.findById(eventId);
  if (!event) {
    throw notFound("Event not found");
  }
  if (!isEventStaff(actorId, actorRole, event)) {
    throw forbidden("Only event staff can upload sponsor logos");
  }

  const uploaded = await mediaStorage.uploadImage(fileBuffer, "events");

  await recordAuditLog({
    actorId,
    actorRole,
    action: "EVENT_SPONSOR_LOGO_UPLOADED",
    targetType: "Event",
    targetId: event._id.toString(),
    after: { publicId: uploaded.publicId },
    requestId: meta.requestId,
    ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
  });

  return {
    url: uploaded.url,
    publicId: uploaded.publicId,
  };
}
