import mongoose, { type QueryFilter } from "mongoose";
import type {
  HackathonDto,
  HackathonSubmissionDto,
  HackathonTeamDto,
  UserRole,
} from "@iot-club/shared";
import {
  HackathonEvaluationModel,
  HackathonJudgeModel,
  HackathonModel,
  HackathonSubmissionModel,
  HackathonTeamMemberModel,
  HackathonTeamModel,
  type IHackathon,
} from "../../db/models/hackathon.model.js";
import { UserModel } from "../../db/models/user.model.js";
import {
  mediaStorage,
  safeDeleteCloudinaryAsset,
} from "../../lib/cloudinary.js";
import { forbidden, notFound } from "../../lib/errors.js";
import { assertValidRasterImage } from "../../lib/image-validation.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import {
  syncDueHackathonPhases,
  toHackathonDto,
} from "./hackathon-phase.service.js";

export async function listHackathons(
  actorRole?: UserRole,
): Promise<HackathonDto[]> {
  await syncDueHackathonPhases();
  const isStaff = actorRole === "core" || actorRole === "admin";
  const filter: QueryFilter<IHackathon> = isStaff
    ? {}
    : { status: { $nin: ["draft", "cancelled", "archived"] } };
  const docs = await HackathonModel.find(filter).sort({ startsAt: -1 });
  return docs.map(toHackathonDto);
}

export async function getHackathonDetail(
  actor: { userId: string; role: UserRole } | undefined,
  hackathonId: string,
): Promise<{
  hackathon: HackathonDto;
  teams: HackathonTeamDto[];
  submissions: HackathonSubmissionDto[];
  isJudge: boolean;
  judgeAssignedTracks?: string[];
}> {
  await syncDueHackathonPhases();
  const hackathon = await HackathonModel.findById(hackathonId);
  if (!hackathon) {
    throw notFound("Hackathon not found");
  }

  const isStaff = actor?.role === "core" || actor?.role === "admin";
  if (
    !isStaff &&
    (hackathon.status === "draft" ||
      hackathon.status === "cancelled" ||
      hackathon.status === "archived")
  ) {
    throw notFound("Hackathon not found");
  }

  const [teams, teamMembers, submissions, judgeRecord] = await Promise.all([
    HackathonTeamModel.find({ hackathonId: hackathon._id }).sort({
      createdAt: 1,
    }),
    HackathonTeamMemberModel.find({ hackathonId: hackathon._id }),
    HackathonSubmissionModel.find({ hackathonId: hackathon._id }).sort({
      updatedAt: -1,
    }),
    actor
      ? HackathonJudgeModel.findOne({
          hackathonId: hackathon._id,
          userId: new mongoose.Types.ObjectId(actor.userId),
        }).lean()
      : Promise.resolve(null),
  ]);

  const userIds = Array.from(
    new Set(teamMembers.map((m) => m.userId.toString())),
  ).map((id) => new mongoose.Types.ObjectId(id));
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select("_id fullName")
    .lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  const membersByTeam = new Map<string, HackathonTeamDto["members"]>();
  for (const m of teamMembers) {
    const tid = m.teamId.toString();
    const list = membersByTeam.get(tid) ?? [];
    const u = userMap.get(m.userId.toString());
    list.push({
      id: m._id.toString(),
      userId: m.userId.toString(),
      role: m.role,
      status: m.status,
      checkedIn: m.checkedIn,
      ...(m.checkedInAt ? { checkedInAt: m.checkedInAt.toISOString() } : {}),
      ...(u
        ? { user: { id: u._id.toString(), fullName: u.fullName, email: "" } }
        : {}),
    });
    membersByTeam.set(tid, list);
  }

  const teamNameMap = new Map(teams.map((t) => [t._id.toString(), t.name]));
  const teamTrackMap = new Map(teams.map((t) => [t._id.toString(), t.track]));
  const judgeAssignedTracks = judgeRecord?.assignedTracks ?? [];
  const filteredSubmissions =
    !isStaff && judgeRecord && judgeAssignedTracks.length > 0
      ? submissions.filter((s) => {
          const track = teamTrackMap.get(s.teamId.toString());
          return track ? judgeAssignedTracks.includes(track) : false;
        })
      : submissions;

  const canSeeScores =
    hackathon.status === "results_published" || isStaff || Boolean(judgeRecord);

  const evals = canSeeScores
    ? await HackathonEvaluationModel.find({
        hackathonId: hackathon._id,
        isFinal: true,
      }).lean()
    : [];

  const evalsBySub = new Map<string, number[]>();
  for (const ev of evals) {
    const sid = ev.submissionId.toString();
    const arr = evalsBySub.get(sid) ?? [];
    arr.push(ev.weightedTotal);
    evalsBySub.set(sid, arr);
  }

  return {
    hackathon: toHackathonDto(hackathon),
    teams: teams.map((t) => {
      const members = membersByTeam.get(t._id.toString()) ?? [];
      const isTeamMember = Boolean(
        actor &&
          members.some(
            (m) => m.userId === actor.userId && m.status === "active",
          ),
      );
      return {
        id: t._id.toString(),
        hackathonId: t.hackathonId.toString(),
        name: t.name,
        track: t.track,
        ...(t.projectType ? { projectType: t.projectType } : {}),
        needsPowerSocket: isStaff || isTeamMember ? t.needsPowerSocket : false,
        status: t.status,
        createdBy: t.createdBy.toString(),
        memberCount: t.memberCount,
        ...(isStaff || isTeamMember
          ? {
              ...(t.utrNumber ? { utrNumber: t.utrNumber } : {}),
              ...(t.paymentScreenshot?.url
                ? { paymentScreenshotUrl: t.paymentScreenshot.url }
                : {}),
              paymentStatus: t.paymentStatus,
              ...(t.rejectionReason
                ? { rejectionReason: t.rejectionReason }
                : {}),
              ...(t.adminNote ? { adminNote: t.adminNote } : {}),
              ...(t.verifiedAt ? { verifiedAt: t.verifiedAt.toISOString() } : {}),
              ...(t.verifiedBy ? { verifiedBy: t.verifiedBy.toString() } : {}),
              statusEmailsSent: t.statusEmailsSent,
            }
          : {}),
        members,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      };
    }),
    submissions: filteredSubmissions.map((s) => {
      const subEvals = evalsBySub.get(s._id.toString()) ?? [];
      const avg =
        subEvals.length === 0
          ? null
          : Math.round(
              (subEvals.reduce((acc, v) => acc + v, 0) / subEvals.length) * 100,
            ) / 100;
      const tName = teamNameMap.get(s.teamId.toString());
      return {
        id: s._id.toString(),
        hackathonId: s.hackathonId.toString(),
        teamId: s.teamId.toString(),
        ...(tName ? { teamName: tName } : {}),
        projectTitle: s.projectTitle,
        summary: s.summary,
        ...(s.repositoryUrl ? { repositoryUrl: s.repositoryUrl } : {}),
        ...(s.demoUrl ? { demoUrl: s.demoUrl } : {}),
        ...(s.pitchDeckUrl ? { pitchDeckUrl: s.pitchDeckUrl } : {}),
        ...(s.videoUrl ? { videoUrl: s.videoUrl } : {}),
        ...(s.submittedAt ? { submittedAt: s.submittedAt.toISOString() } : {}),
        isDraft: s.isDraft,
        ...(canSeeScores
          ? { averageScore: avg, evaluationCount: subEvals.length }
          : {}),
        updatedAt: s.updatedAt.toISOString(),
      };
    }),
    isJudge: Boolean(judgeRecord),
    ...(judgeRecord ? { judgeAssignedTracks } : {}),
  };
}

export async function getHackathonDetailBySlug(
  actor: { userId: string; role: UserRole } | undefined,
  slug: string,
) {
  const found = await HackathonModel.findOne({
    slug: slug.toLowerCase(),
  })
    .select("_id")
    .lean();
  if (!found) {
    throw notFound("Hackathon not found");
  }
  return getHackathonDetail(actor, found._id.toString());
}

export async function uploadHackathonPaymentQr(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  fileBuffer: Buffer,
  meta: RequestMeta,
): Promise<HackathonDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can manage payment QR codes");
  }
  assertValidRasterImage(fileBuffer);
  const hackathon = await HackathonModel.findById(hackathonId);
  if (!hackathon) {
    throw notFound("Hackathon not found");
  }

  const previousPublicId = hackathon.paymentQr?.publicId;
  const uploaded = await mediaStorage.uploadImage(fileBuffer, "payment-qrs");
  try {
    hackathon.paymentQr = {
      url: uploaded.url,
      publicId: uploaded.publicId,
    };
    await hackathon.save();
    await recordAuditLog({
      actorId,
      actorRole,
      action: "HACKATHON_PAYMENT_QR_UPDATED",
      targetType: "Hackathon",
      targetId: hackathon._id.toString(),
      requestId: meta.requestId,
    });
  } catch (err) {
    await safeDeleteCloudinaryAsset(uploaded.publicId, meta.requestId);
    throw err;
  }
  if (previousPublicId && previousPublicId !== uploaded.publicId) {
    await safeDeleteCloudinaryAsset(previousPublicId, meta.requestId);
  }
  return toHackathonDto(hackathon);
}

export async function removeHackathonPaymentQr(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  meta: RequestMeta,
): Promise<HackathonDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can manage payment QR codes");
  }
  const hackathon = await HackathonModel.findById(hackathonId);
  if (!hackathon) {
    throw notFound("Hackathon not found");
  }

  const previousPublicId = hackathon.paymentQr?.publicId;
  hackathon.set("paymentQr", undefined);
  await hackathon.save();

  await recordAuditLog({
    actorId,
    actorRole,
    action: "HACKATHON_PAYMENT_QR_REMOVED",
    targetType: "Hackathon",
    targetId: hackathon._id.toString(),
    requestId: meta.requestId,
  });

  if (previousPublicId) {
    await safeDeleteCloudinaryAsset(previousPublicId, meta.requestId);
  }
  return toHackathonDto(hackathon);
}
