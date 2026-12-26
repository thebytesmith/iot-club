import type { EventDto, UserRole } from "@iot-club/shared";
import { EventModel } from "../../db/models/event.model.js";
import {
  mediaStorage,
  safeDeleteCloudinaryAsset,
} from "../../lib/cloudinary.js";
import { forbidden, notFound } from "../../lib/errors.js";
import { assertValidRasterImage } from "../../lib/image-validation.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import { isEventStaff, toEventDto } from "./event-core.service.js";

export async function uploadEventPaymentQr(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  fileBuffer: Buffer,
  meta: RequestMeta,
): Promise<EventDto> {
  assertValidRasterImage(fileBuffer);

  const event = await EventModel.findById(eventId);
  if (!event) {
    throw notFound("Event not found");
  }
  if (!isEventStaff(actorId, actorRole, event)) {
    throw forbidden("Only event staff can manage payment QR codes");
  }

  const previousPublicId = event.paymentQr?.publicId;
  const uploaded = await mediaStorage.uploadImage(fileBuffer, "payment-qrs");

  try {
    event.paymentQr = {
      url: uploaded.url,
      publicId: uploaded.publicId,
    };
    await event.save();

    await recordAuditLog({
      actorId,
      actorRole,
      action: "EVENT_PAYMENT_QR_UPDATED",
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

export async function removeEventPaymentQr(
  actorId: string,
  actorRole: UserRole,
  eventId: string,
  meta: RequestMeta,
): Promise<EventDto> {
  const event = await EventModel.findById(eventId);
  if (!event) {
    throw notFound("Event not found");
  }
  if (!isEventStaff(actorId, actorRole, event)) {
    throw forbidden("Only event staff can manage payment QR codes");
  }

  const previousPublicId = event.paymentQr?.publicId;
  event.set("paymentQr", undefined);
  await event.save();

  await recordAuditLog({
    actorId,
    actorRole,
    action: "EVENT_PAYMENT_QR_REMOVED",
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
