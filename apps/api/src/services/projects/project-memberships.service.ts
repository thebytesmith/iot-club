import mongoose from "mongoose";
import type {
  ProjectInviteDto,
  ProjectMemberRole,
  ProjectUpdateDto,
  UserRole,
} from "@iot-club/shared";
import { withTransaction } from "../../db/connection.js";
import { NotificationModel } from "../../db/models/communications.model.js";
import {
  ProjectMembershipModel,
  ProjectModel,
  ProjectUpdateModel,
} from "../../db/models/project.model.js";
import { UserModel } from "../../db/models/user.model.js";
import { conflict, forbidden, notFound } from "../../lib/errors.js";
import { assertProjectLeaderOrStaff } from "./projects-crud.service.js";

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  );
}

export async function inviteProjectMember(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
  targetUserId: string,
  role: ProjectMemberRole,
): Promise<void> {
  if (actorRole !== "member") {
    throw forbidden("Only club members can invite project teammates");
  }
  await assertProjectLeaderOrStaff(actorId, actorRole, projectId);
  const [project, targetUser] = await Promise.all([
    ProjectModel.findById(projectId).lean(),
    UserModel.findById(targetUserId).lean(),
  ]);
  if (!project) {
    throw notFound("Project not found");
  }
  if (!targetUser || targetUser.status !== "active") {
    throw notFound("Active target member not found");
  }
  if (targetUser.role === "admin" || targetUser.role === "core") {
    throw forbidden("Admin and core staff accounts cannot join project teams");
  }
  if (targetUser.role === "participant") {
    throw forbidden("Participant accounts cannot join club project teams");
  }

  const existing = await ProjectMembershipModel.findOne({
    projectId: project._id,
    userId: targetUser._id,
    status: { $in: ["requested", "invited", "active"] },
  }).lean();
  if (existing) {
    throw conflict(
      "Member already has an active membership, pending invite, or join request",
    );
  }

  let createdMembershipId = "";
  try {
    const created = await ProjectMembershipModel.create({
      projectId: project._id,
      userId: targetUser._id,
      role,
      status: "invited",
    });
    createdMembershipId = created._id.toString();
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw conflict(
        "Member already has an active membership, pending invite, or join request",
      );
    }
    throw err;
  }

  await NotificationModel.create({
    userId: targetUser._id,
    type: "project",
    title: `Project Invite: ${project.title}`,
    body: `You have been invited to join ${project.title} as ${role}. Accept or decline in your Inbox.`,
    linkUrl: "/dashboard/communications",
    idempotencyKey: `proj_invite:${createdMembershipId}`,
  });
}

export async function acceptProjectInvite(
  userId: string,
  actorRole: UserRole,
  projectId: string,
): Promise<void> {
  if (actorRole !== "member") {
    throw forbidden("Only club members can join project teams");
  }
  const updated = await ProjectMembershipModel.findOneAndUpdate(
    {
      projectId: new mongoose.Types.ObjectId(projectId),
      userId: new mongoose.Types.ObjectId(userId),
      status: "invited",
    },
    { $set: { status: "active", joinedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) {
    throw notFound("Pending project invitation not found");
  }
}

export async function declineProjectInvite(
  userId: string,
  actorRole: UserRole,
  projectId: string,
): Promise<void> {
  if (actorRole !== "member") {
    throw forbidden("Only club members can respond to project invites");
  }
  const updated = await ProjectMembershipModel.findOneAndUpdate(
    {
      projectId: new mongoose.Types.ObjectId(projectId),
      userId: new mongoose.Types.ObjectId(userId),
      status: "invited",
    },
    { $set: { status: "declined" } },
    { returnDocument: "after" },
  );
  if (!updated) {
    throw notFound("Pending project invitation not found");
  }
}

export async function requestToJoinProject(
  userId: string,
  actorRole: UserRole,
  projectId: string,
): Promise<void> {
  if (actorRole !== "member") {
    throw forbidden("Only club members can request to join projects");
  }
  const project = await ProjectModel.findById(projectId).lean();
  if (!project) {
    throw notFound("Project not found");
  }
  if (project.status === "archived" || project.status === "rejected") {
    throw conflict(`Cannot request to join a ${project.status} project`);
  }

  const existing = await ProjectMembershipModel.findOne({
    projectId: project._id,
    userId: new mongoose.Types.ObjectId(userId),
    status: { $in: ["requested", "invited", "active"] },
  }).lean();
  if (existing) {
    throw conflict(
      "You already have an active membership, pending invite, or join request for this project",
    );
  }

  try {
    await ProjectMembershipModel.create({
      projectId: project._id,
      userId: new mongoose.Types.ObjectId(userId),
      role: "contributor",
      status: "requested",
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw conflict(
        "You already have an active membership, pending invite, or join request for this project",
      );
    }
    throw err;
  }
}

export async function reviewProjectJoinRequest(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
  membershipId: string,
  action: "approve" | "reject",
): Promise<void> {
  if (actorRole === "admin") {
    throw forbidden("Admins can edit project details but cannot manage teams");
  }
  await assertProjectLeaderOrStaff(actorId, actorRole, projectId);
  const update =
    action === "approve"
      ? { $set: { status: "active" as const, joinedAt: new Date() } }
      : { $set: { status: "rejected" as const } };

  const updated = await ProjectMembershipModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(membershipId),
      projectId: new mongoose.Types.ObjectId(projectId),
      status: "requested",
    },
    update,
    { returnDocument: "after" },
  );
  if (!updated) {
    throw notFound("Pending project join request not found");
  }
}

export async function listMyProjectInvites(
  userId: string,
  actorRole: UserRole,
): Promise<ProjectInviteDto[]> {
  if (actorRole === "admin" || actorRole === "participant") {
    throw forbidden("Only club members or core staff can hold project invites");
  }
  const invites = await ProjectMembershipModel.find({
    userId: new mongoose.Types.ObjectId(userId),
    status: "invited",
  })
    .sort({ createdAt: -1 })
    .lean();

  if (invites.length === 0) {
    return [];
  }

  const projectIds = invites.map((inv) => inv.projectId);
  const projects = await ProjectModel.find({ _id: { $in: projectIds } })
    .select("_id title summary status")
    .lean();
  const projectMap = new Map(projects.map((p) => [p._id.toString(), p]));

  const results: ProjectInviteDto[] = [];
  for (const inv of invites) {
    const project = projectMap.get(inv.projectId.toString());
    if (!project) continue;
    results.push({
      id: inv._id.toString(),
      projectId: inv.projectId.toString(),
      role: inv.role,
      status: inv.status,
      createdAt: inv.createdAt.toISOString(),
      project: {
        id: project._id.toString(),
        title: project.title,
        summary: project.summary,
        status: project.status,
      },
    });
  }
  return results;
}

export async function leaveProject(
  userId: string,
  projectId: string,
): Promise<void> {
  await withTransaction(async (session) => {
    const membership = await ProjectMembershipModel.findOne({
      projectId: new mongoose.Types.ObjectId(projectId),
      userId: new mongoose.Types.ObjectId(userId),
      status: "active",
    }).session(session);

    if (!membership) {
      throw notFound("Active project membership not found");
    }

    if (membership.role === "leader") {
      const otherLeaders = await ProjectMembershipModel.countDocuments({
        projectId: membership.projectId,
        userId: { $ne: membership.userId },
        role: "leader",
        status: "active",
      }).session(session);

      if (otherLeaders === 0) {
        throw conflict(
          "Sole active leader cannot leave without transferring leadership first",
        );
      }
    }

    membership.status = "left";
    membership.leftAt = new Date();
    await membership.save({ session });
  });
}

export async function transferProjectLeadership(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
  newLeaderUserId: string,
): Promise<void> {
  if (actorRole === "admin") {
    throw forbidden("Admins can edit project details but cannot manage teams");
  }
  await assertProjectLeaderOrStaff(actorId, actorRole, projectId);

  await withTransaction(async (session) => {
    const targetMember = await ProjectMembershipModel.findOne({
      projectId: new mongoose.Types.ObjectId(projectId),
      userId: new mongoose.Types.ObjectId(newLeaderUserId),
      status: "active",
    }).session(session);

    if (!targetMember) {
      throw notFound("Target user must be an active member of this project");
    }

    targetMember.role = "leader";
    await targetMember.save({ session });
  });
}

export async function postProjectUpdate(
  actorId: string,
  actorRole: UserRole,
  projectId: string,
  input: { title: string; body: string; milestoneTag?: string | undefined },
): Promise<ProjectUpdateDto> {
  const project = await ProjectModel.findById(projectId);
  if (!project) {
    throw notFound("Project not found");
  }

  const membership = await ProjectMembershipModel.findOne({
    projectId: project._id,
    userId: new mongoose.Types.ObjectId(actorId),
    status: "active",
  }).lean();

  if (!membership && actorRole !== "core") {
    throw forbidden("Only active project members or staff can post updates");
  }

  const created = await ProjectUpdateModel.create({
    projectId: project._id,
    authorId: new mongoose.Types.ObjectId(actorId),
    title: input.title,
    body: input.body,
    ...(input.milestoneTag ? { milestoneTag: input.milestoneTag } : {}),
  });

  return {
    id: created._id.toString(),
    projectId: created.projectId.toString(),
    authorId: created.authorId.toString(),
    title: created.title,
    body: created.body,
    ...(created.milestoneTag ? { milestoneTag: created.milestoneTag } : {}),
    createdAt: created.createdAt.toISOString(),
  };
}
