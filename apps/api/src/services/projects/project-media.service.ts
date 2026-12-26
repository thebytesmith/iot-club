import mongoose from "mongoose";
import {
  PROJECT_MAX_IMAGES,
  type ProjectDto,
  type UserRole,
} from "@iot-club/shared";
import { ProjectModel, type IProject } from "../../db/models/project.model.js";
import {
  mediaStorage,
  safeDeleteCloudinaryAsset,
  type UploadedMediaAsset,
} from "../../lib/cloudinary.js";
import { badRequest, notFound } from "../../lib/errors.js";
import {
  assertValidRasterImage,
  normalizeOptionalAltText,
} from "../../lib/image-validation.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import {
  assertProjectLeaderOrStaff,
  toProjectDto,
} from "./projects-crud.service.js";

function findProjectImageIndex(
  images: IProject["images"],
  imageKey: string,
): number {
  let decoded = imageKey;
  try {
    decoded = decodeURIComponent(imageKey);
  } catch {
    decoded = imageKey;
  }
  return images.findIndex(
    (img) =>
      img._id.toString() === imageKey ||
      img.publicId === imageKey ||
      img.publicId === decoded,
  );
}

export async function uploadProjectImages(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
  files: Array<{ buffer: Buffer; alt?: unknown }>,
  meta: RequestMeta,
): Promise<ProjectDto> {
  if (files.length === 0) {
    throw badRequest("At least one project image file is required");
  }

  const project = await ProjectModel.findById(projectId);
  if (!project) {
    throw notFound("Project not found");
  }
  await assertProjectLeaderOrStaff(actorId, actorRole, projectId);

  if (project.images.length + files.length > PROJECT_MAX_IMAGES) {
    throw badRequest(
      `A project can have at most ${PROJECT_MAX_IMAGES} images (currently ${project.images.length})`,
    );
  }

  const validatedFiles = files.map((file) => {
    assertValidRasterImage(file.buffer);
    return {
      buffer: file.buffer,
      alt: normalizeOptionalAltText(file.alt),
    };
  });

  const uploadedAssets: Array<{ asset: UploadedMediaAsset; alt?: string }> = [];
  try {
    for (const file of validatedFiles) {
      const asset = await mediaStorage.uploadImage(file.buffer, "projects");
      uploadedAssets.push({
        asset,
        ...(file.alt ? { alt: file.alt } : {}),
      });
    }

    const hasExistingCover = project.images.some((img) => img.isCover);
    const newImages = uploadedAssets.map((entry, index) => ({
      _id: new mongoose.Types.ObjectId(),
      url: entry.asset.url,
      publicId: entry.asset.publicId,
      ...(entry.alt ? { alt: entry.alt } : {}),
      isCover: !hasExistingCover && index === 0,
    }));

    const updated = await ProjectModel.findOneAndUpdate(
      {
        _id: project._id,
        $expr: {
          $lte: [
            { $add: [{ $size: "$images" }, newImages.length] },
            PROJECT_MAX_IMAGES,
          ],
        },
      },
      { $push: { images: { $each: newImages } } },
      { returnDocument: "after" },
    );

    if (!updated) {
      throw badRequest(
        `A project can have at most ${PROJECT_MAX_IMAGES} images`,
      );
    }

    await recordAuditLog({
      actorId,
      actorRole,
      action: "PROJECT_IMAGES_UPLOADED",
      targetType: "Project",
      targetId: updated._id.toString(),
      after: {
        uploadedCount: uploadedAssets.length,
        totalImages: updated.images.length,
      },
      requestId: meta.requestId,
      ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
      ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
    });

    return toProjectDto(updated, true);
  } catch (err) {
    await Promise.all(
      uploadedAssets.map((entry) =>
        safeDeleteCloudinaryAsset(entry.asset.publicId, meta.requestId),
      ),
    );
    throw err;
  }
}

export async function setProjectCoverImage(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
  imageKey: string,
  meta: RequestMeta,
): Promise<ProjectDto> {
  const project = await ProjectModel.findById(projectId);
  if (!project) {
    throw notFound("Project not found");
  }
  await assertProjectLeaderOrStaff(actorId, actorRole, projectId);

  const targetIndex = findProjectImageIndex(project.images, imageKey);
  if (targetIndex === -1) {
    throw notFound("Project image not found");
  }

  const targetId = project.images[targetIndex]?._id.toString();
  for (const img of project.images) {
    img.isCover = img._id.toString() === targetId;
  }

  await project.save();

  await recordAuditLog({
    actorId,
    actorRole,
    action: "PROJECT_COVER_UPDATED",
    targetType: "Project",
    targetId: project._id.toString(),
    after: { coverImageId: targetId },
    requestId: meta.requestId,
    ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
  });

  return toProjectDto(project, true);
}

export async function deleteProjectImage(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
  imageKey: string,
  meta: RequestMeta,
): Promise<ProjectDto> {
  const project = await ProjectModel.findById(projectId);
  if (!project) {
    throw notFound("Project not found");
  }
  await assertProjectLeaderOrStaff(actorId, actorRole, projectId);

  const targetIndex = findProjectImageIndex(project.images, imageKey);
  if (targetIndex === -1) {
    throw notFound("Project image not found");
  }

  const removed = project.images[targetIndex];
  if (!removed) {
    throw notFound("Project image not found");
  }
  const removedPublicId = removed.publicId;
  const wasCover = removed.isCover;

  project.images.splice(targetIndex, 1);
  if (
    wasCover &&
    project.images.length > 0 &&
    !project.images.some((img) => img.isCover)
  ) {
    const firstRemaining = project.images[0];
    if (firstRemaining) {
      firstRemaining.isCover = true;
    }
  }

  await project.save();

  await recordAuditLog({
    actorId,
    actorRole,
    action: "PROJECT_IMAGE_DELETED",
    targetType: "Project",
    targetId: project._id.toString(),
    before: { publicId: removedPublicId },
    after: { totalImages: project.images.length },
    requestId: meta.requestId,
    ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
  });

  await safeDeleteCloudinaryAsset(removedPublicId, meta.requestId);

  return toProjectDto(project, true);
}
