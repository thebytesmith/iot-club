import multer from "multer";
import { MAX_IMAGE_UPLOAD_BYTES } from "@iot-club/shared";
import { badRequest } from "../lib/errors.js";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function rasterImageFilter(
  _req: Express.Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback,
): void {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
    cb(badRequest("Unsupported image format. Allowed: JPEG, PNG, WebP"));
    return;
  }
  cb(null, true);
}

export const imageUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter: rasterImageFilter,
});

export const projectImagesUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_UPLOAD_BYTES,
    files: 10,
  },
  fileFilter: rasterImageFilter,
});

export const brandLogoUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      cb(
        badRequest(
          "Unsupported logo format. Allowed: PNG, WebP, or JPEG (max 2 MB)",
        ),
      );
      return;
    }
    cb(null, true);
  },
});

export function parseMultipartPayload(
  req: { body?: unknown },
  _res: unknown,
  next: (err?: unknown) => void,
): void {
  if (
    req.body &&
    typeof req.body === "object" &&
    "payload" in req.body &&
    typeof (req.body as { payload?: unknown }).payload === "string"
  ) {
    try {
      req.body = JSON.parse(
        (req.body as { payload: string }).payload,
      ) as unknown;
    } catch {
      next(badRequest("Invalid multipart payload JSON"));
      return;
    }
  }
  next();
}
