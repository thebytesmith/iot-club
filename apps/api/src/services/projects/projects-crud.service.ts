import mongoose from "mongoose";
import type {
  ProjectCategory,
  ProjectDto,
  ProjectStatus,
  UserRole,
} from "@iot-club/shared";
import { withTransaction } from "../../db/connection.js";
import {
  ProjectMembershipModel,
  ProjectModel,
  ProjectUpdateModel,
} from "../../db/models/project.model.js";
import { safeDeleteCloudinaryAsset } from "../../lib/cloudinary.js";
import { generateUniqueSlug } from "../../lib/domain-helpers.js";
import { conflict, forbidden, notFound } from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import { toProjectDto } from "./project-queries.service.js";

export {
  getProjectDetail,
  listProjects,
  toProjectDto,
} from "./project-queries.service.js";

export async function createProject(
  actorId: string,
  actorRole: UserRole,
  input: {
    title: string;
    summary: string;
    description: string;
    category?: ProjectCategory | undefined;
    tags: string[];
    hardwareStack: string[];
    techStack: string[];
    repositoryUrl?: string | undefined;
    demoUrl?: string | undefined;
    documentationUrl?: string | undefined;
    openForContributors: boolean;
    lookingForRoles: string[];
    submitForApproval: boolean;
  },
  meta: RequestMeta,
): Promise<ProjectDto> {
  if (actorRole !== "member") {
    throw forbidden("Only club members can propose new projects");
  }
  return withTransaction(async (session) => {
    const status: ProjectStatus = input.submitForApproval
      ? "pending_approval"
      : "draft";

    const created = await ProjectModel.create(
      [
        {
          title: input.title,
          slug: generateUniqueSlug(input.title, "project"),
          summary: input.summary,
          description: input.description,
          status,
          ...(input.category ? { category: input.category } : {}),
          tags: input.tags,
          hardwareStack: input.hardwareStack,
          techStack: input.techStack,
          ...(input.repositoryUrl
            ? { repositoryUrl: input.repositoryUrl }
            : {}),
          ...(input.demoUrl ? { demoUrl: input.demoUrl } : {}),
          ...(input.documentationUrl
            ? { documentationUrl: input.documentationUrl }
            : {}),
          openForContributors: input.openForContributors,
          lookingForRoles: input.openForContributors
            ? input.lookingForRoles
            : [],
          createdBy: new mongoose.Types.ObjectId(actorId),
        },
      ],
      { session },
    );

    const project = created[0];
    if (!project) {
      throw new Error("Failed to create project");
    }

    await ProjectMembershipModel.create(
      [
        {
          projectId: project._id,
          userId: new mongoose.Types.ObjectId(actorId),
          role: "leader",
          status: "active",
          joinedAt: new Date(),
        },
      ],
      { session },
    );

    await recordAuditLog(
      {
        actorId,
        action: "PROJECT_CREATED",
        targetType: "Project",
        targetId: project._id.toString(),
        after: { title: project.title, status: project.status },
        requestId: meta.requestId,
      },
      session,
    );

    return toProjectDto(project);
  });
}

export async function assertProjectLeaderOrStaff(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
): Promise<void> {
  if (actorRole === "core" || actorRole === "admin") {
    return;
  }
  const leader = await ProjectMembershipModel.findOne({
    projectId: new mongoose.Types.ObjectId(projectId),
    userId: new mongoose.Types.ObjectId(actorId),
    role: "leader",
    status: "active",
  }).lean();
  if (!leader) {
    throw forbidden(
      "Only project leaders or club staff can modify this project",
    );
  }
}

export async function updateProject(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
  input: {
    title?: string | undefined;
    summary?: string | undefined;
    description?: string | undefined;
    category?: ProjectCategory | null | undefined;
    tags?: string[] | undefined;
    hardwareStack?: string[] | undefined;
    techStack?: string[] | undefined;
    repositoryUrl?: string | null | undefined;
    demoUrl?: string | null | undefined;
    documentationUrl?: string | null | undefined;
    openForContributors?: boolean | undefined;
    lookingForRoles?: string[] | undefined;
  },
): Promise<ProjectDto> {
  if (actorRole === "core") {
    throw forbidden("Core staff can review projects but cannot edit details");
  }
  if (actorRole !== "admin") {
    await assertProjectLeaderOrStaff(actorId, actorRole, projectId);
  }
  const project = await ProjectModel.findById(projectId);
  if (!project) {
    throw notFound("Project not found");
  }

  if (input.title !== undefined) project.title = input.title;
  if (input.summary !== undefined) project.summary = input.summary;
  if (input.description !== undefined) project.description = input.description;
  if (input.category !== undefined) {
    if (input.category === null) project.set("category", undefined);
    else project.category = input.category;
  }
  if (input.tags !== undefined) project.tags = input.tags;
  if (input.hardwareStack !== undefined) {
    project.hardwareStack = input.hardwareStack;
  }
  if (input.techStack !== undefined) {
    project.techStack = input.techStack;
  }
  if (input.repositoryUrl !== undefined) {
    if (input.repositoryUrl === null) project.set("repositoryUrl", undefined);
    else project.repositoryUrl = input.repositoryUrl;
  }
  if (input.demoUrl !== undefined) {
    if (input.demoUrl === null) project.set("demoUrl", undefined);
    else project.demoUrl = input.demoUrl;
  }
  if (input.documentationUrl !== undefined) {
    if (input.documentationUrl === null) {
      project.set("documentationUrl", undefined);
    } else {
      project.documentationUrl = input.documentationUrl;
    }
  }
  if (input.openForContributors !== undefined) {
    project.openForContributors = input.openForContributors;
    if (!input.openForContributors) {
      project.lookingForRoles = [];
    }
  }
  if (input.lookingForRoles !== undefined) {
    project.lookingForRoles = project.openForContributors
      ? input.lookingForRoles
      : [];
  }

  await project.save();
  return toProjectDto(project);
}

const VALID_PROJECT_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> = {
  draft: ["pending_approval", "archived"],
  pending_approval: ["active", "rejected"],
  active: ["completed", "archived"],
  completed: ["archived"],
  rejected: ["pending_approval", "archived"],
  archived: [],
};

export async function reviewOrTransitionProject(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
  nextStatus:
    "active" | "rejected" | "completed" | "archived" | "pending_approval",
  reason: string | undefined,
  meta: RequestMeta,
): Promise<ProjectDto> {
  return withTransaction(async (session) => {
    const project = await ProjectModel.findById(projectId).session(session);
    if (!project) {
      throw notFound("Project not found");
    }

    const allowed = VALID_PROJECT_TRANSITIONS[project.status];
    if (!allowed.includes(nextStatus)) {
      throw conflict(
        `Invalid project transition from ${project.status} to ${nextStatus}`,
      );
    }

    if (nextStatus === "pending_approval") {
      if (actorRole !== "member") {
        throw forbidden("Only project members can submit projects for review");
      }
      await assertProjectLeaderOrStaff(actorId, actorRole, projectId);
    } else {
      if (actorRole !== "core") {
        throw forbidden(
          "Only core staff can review or transition projects",
        );
      }
      if (
        (nextStatus === "active" || nextStatus === "rejected") &&
        project.createdBy.toString() === actorId
      ) {
        throw forbidden("Cannot approve or reject your own project");
      }
    }

    const prevStatus = project.status;
    project.status = nextStatus;
    if (nextStatus === "active" || nextStatus === "rejected") {
      project.reviewedBy = new mongoose.Types.ObjectId(actorId);
      if (reason) project.reviewReason = reason;
    }
    await project.save({ session });

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: `PROJECT_STATUS_${nextStatus.toUpperCase()}`,
        targetType: "Project",
        targetId: project._id.toString(),
        before: { status: prevStatus },
        after: { status: nextStatus },
        ...(reason ? { reason } : {}),
        requestId: meta.requestId,
      },
      session,
    );

    return toProjectDto(project);
  });
}

export async function deleteDraftProject(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
  meta: RequestMeta,
): Promise<void> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can delete projects");
  }
  const imagePublicIds = await withTransaction(async (session) => {
    const project = await ProjectModel.findById(projectId).session(session);
    if (!project) {
      throw notFound("Project not found");
    }
    if (project.status !== "draft") {
      throw conflict("Only draft projects can be deleted");
    }

    const publicIds = project.images.map((img) => img.publicId);

    await ProjectMembershipModel.deleteMany({
      projectId: project._id,
    }).session(session);
    await ProjectUpdateModel.deleteMany({ projectId: project._id }).session(
      session,
    );
    await ProjectModel.deleteOne({ _id: project._id }).session(session);

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "PROJECT_DELETED",
        targetType: "Project",
        targetId: project._id.toString(),
        before: { title: project.title, slug: project.slug },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return publicIds;
  });

  await Promise.all(
    imagePublicIds.map((publicId) =>
      safeDeleteCloudinaryAsset(publicId, meta.requestId),
    ),
  );
}
