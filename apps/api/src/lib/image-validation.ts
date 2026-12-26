import { MAX_IMAGE_UPLOAD_BYTES } from "@iot-club/shared";
import { badRequest } from "./errors.js";

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

export type RasterImageFormat = "jpeg" | "png" | "webp";

function detectRasterImageFormat(
  buffer: Buffer,
): RasterImageFormat | null {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return null;
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "jpeg";
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return "png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export function assertValidRasterImage(buffer: Buffer): RasterImageFormat {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw badRequest("Image file is empty");
  }
  if (buffer.length > MAX_IMAGE_UPLOAD_BYTES) {
    throw badRequest("Uploaded file exceeds 5MB limit");
  }
  const detected = detectRasterImageFormat(buffer);
  if (!detected) {
    throw badRequest(
      "Invalid or unsupported image file. Allowed formats: JPEG, PNG, WebP (max 5 MB)",
    );
  }
  return detected;
}

export function normalizeOptionalAltText(alt: unknown): string | undefined {
  if (typeof alt !== "string") {
    return undefined;
  }
  const trimmed = alt.trim();
  if (!trimmed) {
    return undefined;
  }
  if (trimmed.length > 160) {
    throw badRequest("Image alt text must be 160 characters or fewer");
  }
  return trimmed;
}
