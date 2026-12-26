import { v2 as cloudinary } from "cloudinary";
import { ERROR_CODES } from "@iot-club/shared";
import { getEnv } from "../config/env.js";
import { getLogger } from "../config/logger.js";
import { AppError } from "./errors.js";
import { assertValidRasterImage } from "./image-validation.js";

export interface UploadedMediaAsset {
  url: string;
  publicId: string;
}

export interface MediaStorageAdapter {
  uploadImage(buffer: Buffer, folder: string): Promise<UploadedMediaAsset>;
  deleteImage(publicId: string): Promise<void>;
}

let configured = false;

function ensureCloudinaryConfigured(): void {
  const env = getEnv();
  if (
    !env.CLOUDINARY_CLOUD_NAME.trim() ||
    !env.CLOUDINARY_API_KEY.trim() ||
    !env.CLOUDINARY_API_SECRET.trim()
  ) {
    throw new AppError(
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      "Cloudinary media storage is not configured",
    );
  }
  if (configured) {
    return;
  }
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  configured = true;
}

export const mediaStorage: MediaStorageAdapter = {
  async uploadImage(
    buffer: Buffer,
    folder: string,
  ): Promise<UploadedMediaAsset> {
    ensureCloudinaryConfigured();
    assertValidRasterImage(buffer);
    return new Promise<UploadedMediaAsset>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: `iot-club/${folder}`,
          resource_type: "image",
          allowed_formats: ["jpg", "jpeg", "png", "webp"],
        },
        (err, result) => {
          if (err || !result) {
            const upstream = err as
              | { message?: string; name?: string; http_code?: number; status?: number }
              | undefined;
            getLogger().error(
              {
                folder,
                errName: upstream?.name,
                errMessage: upstream?.message,
                httpCode: upstream?.http_code,
                status: upstream?.status,
              },
              "Cloudinary upload failed",
            );
            reject(
              new AppError(
                502,
                ERROR_CODES.SERVICE_UNAVAILABLE,
                "Media upload failed",
              ),
            );
            return;
          }
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
          });
        },
      );
      uploadStream.end(buffer);
    });
  },

  async deleteImage(publicId: string): Promise<void> {
    ensureCloudinaryConfigured();
    await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
  },
};

export async function safeDeleteCloudinaryAsset(
  publicId: string,
  requestId?: string,
): Promise<void> {
  try {
    await mediaStorage.deleteImage(publicId);
  } catch (err) {
    getLogger().error(
      { err, requestId, publicId },
      "Failed to delete Cloudinary asset; reconciliation required",
    );
  }
}
