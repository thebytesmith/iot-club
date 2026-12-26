import mongoose from "mongoose";
import {
  UPI_REFERENCE_ERROR,
  UPI_REFERENCE_REGEX,
  type HackathonProjectType,
  type HackathonTeamDto,
  type UserRole,
} from "@iot-club/shared";
import { withTransaction } from "../../db/connection.js";
import {
  HackathonJudgeModel,
  HackathonModel,
  HackathonTeamMemberModel,
  HackathonTeamModel,
} from "../../db/models/hackathon.model.js";
import { UserModel } from "../../db/models/user.model.js";
import {
  mediaStorage,
  safeDeleteCloudinaryAsset,
} from "../../lib/cloudinary.js";
import {
  conflict,
  forbidden,
  notFound,
  validationError,
} from "../../lib/errors.js";
import { assertValidRasterImage } from "../../lib/image-validation.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import { syncDueHackathonPhases } from "./hackathon-crud.service.js";

export async function createHackathonTeam(
  userId: string,
  actorRole: UserRole,
  hackathonId: string,
  input: {
    name: string;
    track: string;
    projectType?: HackathonProjectType | undefined;
    needsPowerSocket: boolean;
  },
): Promise<HackathonTeamDto> {
  if (actorRole === "admin" || actorRole === "core") {
    throw forbidden(
      "Admin and core staff cannot create or join hackathon teams",
    );
  }
  await syncDueHackathonPhases();
  return withTransaction(async (session) => {
    const hackathon =
      await HackathonModel.findById(hackathonId).session(session);
    if (!hackathon) {
      throw notFound("Hackathon not found");
    }
    if (hackathon.status !== "registration_open") {
      throw conflict("Hackathon team registration is not open");
    }
    if (new Date() < hackathon.registrationOpensAt) {
      throw forbidden("Hackathon registration has not opened yet");
    }
    if (
      hackathon.tracks.length > 0 &&
      !hackathon.tracks.includes(input.track)
    ) {
      throw validationError("Selected track is not valid for this hackathon");
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);
    const judgeRecord = await HackathonJudgeModel.findOne({
      hackathonId: hackathon._id,
      userId: userObjectId,
    }).session(session);
    if (judgeRecord) {
      throw conflict(
        "Assigned judges cannot join or create teams in this hackathon",
      );
    }

    const existingActive = await HackathonTeamMemberModel.findOne({
      hackathonId: hackathon._id,
      userId: userObjectId,
      status: "active",
    }).session(session);
    if (existingActive) {
      throw conflict(
        "You are already an active member of a team in this hackathon",
      );
    }

    const createdTeams = await HackathonTeamModel.create(
      [
        {
          hackathonId: hackathon._id,
          name: input.name,
          track: input.track,
          ...(input.projectType ? { projectType: input.projectType } : {}),
          needsPowerSocket: input.needsPowerSocket,
          status: "forming",
          createdBy: userObjectId,
          memberCount: 1,
        },
      ],
      { session },
    );
    const team = createdTeams[0];
    if (!team) throw new Error("Failed to create hackathon team");

    const createdMembers = await HackathonTeamMemberModel.create(
      [
        {
          hackathonId: hackathon._id,
          teamId: team._id,
          userId: userObjectId,
          role: "leader",
          status: "active",
        },
      ],
      { session },
    );
    const leader = createdMembers[0];

    return {
      id: team._id.toString(),
      hackathonId: team.hackathonId.toString(),
      name: team.name,
      track: team.track,
      ...(team.projectType ? { projectType: team.projectType } : {}),
      needsPowerSocket: team.needsPowerSocket,
      status: team.status,
      createdBy: team.createdBy.toString(),
      memberCount: team.memberCount,
      members: leader
        ? [
            {
              id: leader._id.toString(),
              userId: leader.userId.toString(),
              role: leader.role,
              status: leader.status,
              checkedIn: leader.checkedIn,
            },
          ]
        : [],
      createdAt: team.createdAt.toISOString(),
    };
  });
}

export async function inviteHackathonMember(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  target: { userId?: string | undefined; email?: string | undefined },
): Promise<void> {
  if (actorRole === "admin" || actorRole === "core") {
    throw forbidden(
      "Admin and core staff cannot participate in hackathon teams",
    );
  }
  await syncDueHackathonPhases();
  const [hackathon, leader] = await Promise.all([
    HackathonModel.findById(hackathonId),
    HackathonTeamMemberModel.findOne({
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
      teamId: new mongoose.Types.ObjectId(teamId),
      userId: new mongoose.Types.ObjectId(actorId),
      role: "leader",
      status: "active",
    }),
  ]);

  if (!hackathon) throw notFound("Hackathon not found");
  if (!leader) throw forbidden("Only the team leader can invite members");

  const targetUser = target.userId
    ? await UserModel.findById(target.userId).lean()
    : target.email
      ? await UserModel.findOne({
          email: target.email.trim().toLowerCase(),
        }).lean()
      : null;

  if (!targetUser || targetUser.status !== "active") {
    throw notFound("Active target user or participant not found");
  }
  if (targetUser.role === "admin" || targetUser.role === "core") {
    throw forbidden(
      "Admin and core staff cannot be invited to hackathon teams",
    );
  }

  const targetJudge = await HackathonJudgeModel.findOne({
    hackathonId: hackathon._id,
    userId: targetUser._id,
  }).lean();
  if (targetJudge) {
    throw conflict("Cannot invite an assigned hackathon judge to a team");
  }

  const existing = await HackathonTeamMemberModel.findOne({
    hackathonId: hackathon._id,
    userId: targetUser._id,
    status: { $in: ["invited", "active"] },
  }).lean();
  if (existing) {
    throw conflict("User already has an active team or pending invite");
  }

  await HackathonTeamMemberModel.create({
    hackathonId: hackathon._id,
    teamId: new mongoose.Types.ObjectId(teamId),
    userId: targetUser._id,
    role: "member",
    status: "invited",
  });
}

export async function acceptHackathonInvite(
  userId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
): Promise<void> {
  if (actorRole === "admin" || actorRole === "core") {
    throw forbidden("Admin and core staff cannot join hackathon teams");
  }
  await syncDueHackathonPhases();
  await withTransaction(async (session) => {
    const hackathon =
      await HackathonModel.findById(hackathonId).session(session);
    if (!hackathon) throw notFound("Hackathon not found");

    const invite = await HackathonTeamMemberModel.findOne({
      hackathonId: hackathon._id,
      teamId: new mongoose.Types.ObjectId(teamId),
      userId: new mongoose.Types.ObjectId(userId),
      status: "invited",
    }).session(session);

    if (!invite) {
      throw notFound("Pending team invitation not found");
    }

    const updatedTeam = await HackathonTeamModel.findOneAndUpdate(
      {
        _id: invite.teamId,
        hackathonId: hackathon._id,
        memberCount: { $lt: hackathon.maxTeamSize },
      },
      { $inc: { memberCount: 1 } },
      { session, returnDocument: "after" },
    );

    if (!updatedTeam) {
      throw conflict(`Team has reached maxTeamSize (${hackathon.maxTeamSize})`);
    }

    invite.status = "active";
    await invite.save({ session });
  });
}

export async function finalizeTeamRegistration(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  paymentInput?: {
    utrNumber?: string | undefined;
    nonRefundableAccepted?: boolean | undefined;
    screenshotBuffer?: Buffer | undefined;
    requestId?: string | undefined;
  },
): Promise<void> {
  if (actorRole === "admin" || actorRole === "core") {
    throw forbidden(
      "Admin and core staff cannot participate in hackathon teams",
    );
  }
  await syncDueHackathonPhases();
  const [hackathon, team, leader] = await Promise.all([
    HackathonModel.findById(hackathonId),
    HackathonTeamModel.findOne({
      _id: new mongoose.Types.ObjectId(teamId),
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
    }),
    HackathonTeamMemberModel.findOne({
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
      teamId: new mongoose.Types.ObjectId(teamId),
      userId: new mongoose.Types.ObjectId(actorId),
      role: "leader",
      status: "active",
    }),
  ]);

  if (!hackathon || !team) throw notFound("Hackathon or team not found");
  if (!leader)
    throw forbidden("Only the team leader can finalize team registration");
  if (hackathon.status !== "registration_open") {
    throw conflict("Registration is not open");
  }
  if (new Date() < hackathon.registrationOpensAt) {
    throw forbidden("Hackathon registration has not opened yet");
  }
  if (team.memberCount < hackathon.minTeamSize) {
    throw conflict(
      `Team requires at least ${hackathon.minTeamSize} active members to register`,
    );
  }

  if (hackathon.requiresPayment) {
    if (paymentInput?.nonRefundableAccepted !== true) {
      throw validationError(
        "You must acknowledge that paid hackathon registrations are non-refundable",
      );
    }
    const trimmedUtr = paymentInput.utrNumber?.trim() ?? "";
    if (!UPI_REFERENCE_REGEX.test(trimmedUtr)) {
      throw validationError(UPI_REFERENCE_ERROR);
    }
    const duplicateUtr = await HackathonTeamModel.findOne({
      hackathonId: hackathon._id,
      _id: { $ne: team._id },
      utrNumber: trimmedUtr,
      paymentStatus: {
        $in: ["awaiting_screenshot", "pending_verification", "confirmed"],
      },
    })
      .select("_id")
      .lean();
    if (duplicateUtr) {
      throw conflict("This UPI Reference Number has already been submitted");
    }
    if (!paymentInput.screenshotBuffer && !team.paymentScreenshot?.url) {
      throw validationError(
        "Payment screenshot is required for paid hackathons",
      );
    }
    if (paymentInput.screenshotBuffer) {
      assertValidRasterImage(paymentInput.screenshotBuffer);
      const uploaded = await mediaStorage.uploadImage(
        paymentInput.screenshotBuffer,
        "hackathon-payments",
      );
      team.paymentScreenshot = {
        url: uploaded.url,
        publicId: uploaded.publicId,
      };
    }
    team.paymentStatus = "pending_verification";
    team.utrNumber = trimmedUtr;
    team.set("rejectionReason", undefined);
  } else {
    team.paymentStatus = "not_required";
  }

  team.status = "registered";
  try {
    await team.save();
  } catch (err) {
    if (team.paymentScreenshot?.publicId && paymentInput?.screenshotBuffer) {
      await safeDeleteCloudinaryAsset(
        team.paymentScreenshot.publicId,
        paymentInput.requestId,
      );
    }
    throw err;
  }
}

export async function checkInHackathonMember(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  memberId: string,
  checkedIn: boolean,
  meta: RequestMeta,
): Promise<{ id: string; checkedIn: boolean; checkedInAt?: string }> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can check in team members");
  }
  const member = await HackathonTeamMemberModel.findOne({
    _id: new mongoose.Types.ObjectId(memberId),
    hackathonId: new mongoose.Types.ObjectId(hackathonId),
    teamId: new mongoose.Types.ObjectId(teamId),
    status: "active",
  });
  if (!member) {
    throw notFound("Active team member not found");
  }
  member.checkedIn = checkedIn;
  if (checkedIn) {
    member.checkedInAt = new Date();
  } else {
    member.set("checkedInAt", undefined);
  }
  await member.save();

  await recordAuditLog({
    actorId,
    actorRole,
    action: "HACKATHON_MEMBER_CHECKED_IN",
    targetType: "HackathonTeamMember",
    targetId: member._id.toString(),
    after: { checkedIn },
    requestId: meta.requestId,
  });

  return {
    id: member._id.toString(),
    checkedIn: member.checkedIn,
    ...(member.checkedInAt
      ? { checkedInAt: member.checkedInAt.toISOString() }
      : {}),
  };
}
