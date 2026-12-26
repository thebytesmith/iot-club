import mongoose, { type QueryFilter } from "mongoose";
import type {
  ProjectCategory,
  ProjectDto,
  ProjectMembershipDto,
  ProjectStatus,
  ProjectUpdateDto,
  UserRole,
} from "@iot-club/shared";
import {
  ProjectMembershipModel,
  ProjectModel,
  ProjectUpdateModel,
  type IProject,
} from "../../db/models/project.model.js";
import { UserModel } from "../../db/models/user.model.js";
import { notFound } from "../../lib/errors.js";

export function toProjectDto(
  doc: IProject,
  includePrivateMedia = true,
): ProjectDto {
  const isApprovedPublic =
    doc.status === "active" || doc.status === "completed";
  const canExposeImages = isApprovedPublic || includePrivateMedia;
  const images = canExposeImages
    ? doc.images.map((img) => ({
        id: img._id.toString(),
        url: img.url,
        publicId: img.publicId,
        ...(img.alt ? { alt: img.alt } : {}),
        isCover: img.isCover,
      }))
    : [];

  return {
    id: doc._id.toString(),
    title: doc.title,
    slug: doc.slug,
    summary: doc.summary,
    description: doc.description,
    status: doc.status,
    ...(doc.category ? { category: doc.category } : {}),
    tags: doc.tags,
    hardwareStack: doc.hardwareStack,
    techStack: doc.techStack,
    images,
    ...(doc.repositoryUrl ? { repositoryUrl: doc.repositoryUrl } : {}),
    ...(doc.demoUrl ? { demoUrl: doc.demoUrl } : {}),
    ...(doc.documentationUrl ? { documentationUrl: doc.documentationUrl } : {}),
    openForContributors: doc.openForContributors,
    lookingForRoles: doc.openForContributors ? doc.lookingForRoles : [],
    createdBy: doc.createdBy.toString(),
    ...(doc.reviewedBy ? { reviewedBy: doc.reviewedBy.toString() } : {}),
    ...(doc.reviewReason ? { reviewReason: doc.reviewReason } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function listProjects(
  actor: { userId: string; role: UserRole } | undefined,
  query: {
    cursor?: string | undefined;
    limit: number;
    status?: ProjectStatus | undefined;
    category?: ProjectCategory | undefined;
    openForContributors?: "true" | "false" | undefined;
    search?: string | undefined;
  },
): Promise<{
  items: ProjectDto[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const filter: QueryFilter<IProject> = {};
  const andClauses: QueryFilter<IProject>[] = [];
  if (query.cursor) {
    filter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) };
  }
  if (query.category) {
    filter.category = query.category;
  }
  if (query.openForContributors !== undefined) {
    filter.openForContributors = query.openForContributors === "true";
  }
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    andClauses.push({
      $or: [
        { title: regex },
        { summary: regex },
        { tags: regex },
        { hardwareStack: regex },
        { techStack: regex },
      ],
    });
  }

  const isStaff = actor?.role === "core" || actor?.role === "admin";
  if (!actor || actor.role === "participant") {
    if (query.status) {
      if (query.status !== "active" && query.status !== "completed") {
        return { items: [], nextCursor: null, hasMore: false };
      }
      filter.status = query.status;
    } else {
      filter.status = { $in: ["active", "completed"] };
    }
  } else if (!isStaff) {
    if (query.status) {
      if (query.status === "archived") {
        return { items: [], nextCursor: null, hasMore: false };
      }
      filter.status = query.status;
      if (
        query.status === "draft" ||
        query.status === "pending_approval" ||
        query.status === "rejected"
      ) {
        filter.createdBy = new mongoose.Types.ObjectId(actor.userId);
      }
    } else {
      andClauses.push({
        $or: [
          { status: { $in: ["active", "completed"] } },
          {
            createdBy: new mongoose.Types.ObjectId(actor.userId),
            status: { $ne: "archived" },
          },
        ],
      });
    }
  } else if (query.status) {
    filter.status = query.status;
  }

  if (andClauses.length === 1 && andClauses[0]) {
    Object.assign(filter, andClauses[0]);
  } else if (andClauses.length > 1) {
    filter.$and = andClauses;
  }

  const docs = await ProjectModel.find(filter)
    .sort({ _id: -1 })
    .limit(query.limit + 1);
  const hasMore = docs.length > query.limit;
  const slice = hasMore ? docs.slice(0, query.limit) : docs;
  const last = slice[slice.length - 1];

  return {
    items: slice.map((doc) =>
      toProjectDto(doc, isStaff || actor?.userId === doc.createdBy.toString()),
    ),
    nextCursor: hasMore && last ? last._id.toString() : null,
    hasMore,
  };
}

export async function getProjectDetail(
  actor: { userId: string; role: UserRole } | undefined,
  projectId: string,
): Promise<{
  project: ProjectDto;
  memberships: ProjectMembershipDto[];
  updates: ProjectUpdateDto[];
}> {
  const project = await ProjectModel.findById(projectId);
  if (!project) {
    throw notFound("Project not found");
  }

  const isStaff = actor?.role === "core" || actor?.role === "admin";
  const isOwner = actor?.userId === project.createdBy.toString();

  if (
    !isStaff &&
    !isOwner &&
    project.status !== "active" &&
    project.status !== "completed"
  ) {
    const member = actor
      ? await ProjectMembershipModel.findOne({
          projectId: project._id,
          userId: new mongoose.Types.ObjectId(actor.userId),
          status: { $in: ["invited", "active"] },
        }).lean()
      : null;
    if (!member) {
      throw notFound("Project not found");
    }
  }

  const [memberships, updates] = await Promise.all([
    ProjectMembershipModel.find({ projectId: project._id }).sort({
      createdAt: 1,
    }),
    ProjectUpdateModel.find({ projectId: project._id }).sort({ createdAt: -1 }),
  ]);

  const userIds = Array.from(
    new Set([
      ...memberships.map((m) => m.userId.toString()),
      ...updates.map((u) => u.authorId.toString()),
    ]),
  ).map((id) => new mongoose.Types.ObjectId(id));

  const users = await UserModel.find({ _id: { $in: userIds } })
    .select("_id fullName department")
    .lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  return {
    project: toProjectDto(project, true),
    memberships: memberships.map((m) => {
      const u = userMap.get(m.userId.toString());
      return {
        id: m._id.toString(),
        projectId: m.projectId.toString(),
        userId: m.userId.toString(),
        role: m.role,
        status: m.status,
        ...(m.joinedAt ? { joinedAt: m.joinedAt.toISOString() } : {}),
        ...(m.leftAt ? { leftAt: m.leftAt.toISOString() } : {}),
        ...(u
          ? {
              user: {
                id: u._id.toString(),
                fullName: u.fullName,
                email: "",
                ...(u.department ? { department: u.department } : {}),
              },
            }
          : {}),
      };
    }),
    updates: updates.map((u) => {
      const author = userMap.get(u.authorId.toString());
      return {
        id: u._id.toString(),
        projectId: u.projectId.toString(),
        authorId: u.authorId.toString(),
        title: u.title,
        body: u.body,
        ...(u.milestoneTag ? { milestoneTag: u.milestoneTag } : {}),
        createdAt: u.createdAt.toISOString(),
        ...(author
          ? { author: { id: author._id.toString(), fullName: author.fullName } }
          : {}),
      };
    }),
  };
}
