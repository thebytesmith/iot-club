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
import {
  assertValidRasterImage,
  normalizeOptionalAltText,
} from "../../lib/image-validation.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import {
  syncDueHackathonPhases,
  toHackathonDto,
} from "./hackathon-phase.service.js";
import { buildHackathonTeamDtos } from "./hackathon-team-dto.helper.js";

export async function listHackathons(
  actorRole?: UserRole,
): Promise<HackathonDto[]> {
  await syncDueHackathonPhases();
  const isStaff = actorRole === "core" || actorRole === "admin";
  const filter: QueryFilter<IHackathon> = isStaff
    ? {}
    : { status: { $nin: ["draft", "cancelled", "archived"] } };
  const docs = await HackathonModel.find(filter).sort({ startsAt: -1 });
  return docs.map((d) => toHackathonDto(d, isStaff, isStaff));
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
  judges?: Array<{
    userId: string;
    fullName: string;
    email: string;
    assignedTracks: string[];
  }>;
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

  const [teams, teamDtos, submissions, judgeRecord] = await Promise.all([
    HackathonTeamModel.find({ hackathonId: hackathon._id }).sort({
      createdAt: 1,
    }),
    HackathonTeamModel.find({ hackathonId: hackathon._id })
      .sort({ createdAt: 1 })
      .then((docs) => buildHackathonTeamDtos(docs, { actor })),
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

  const myTeamIds = new Set(
    actor
      ? teamDtos
          .filter(
            (t) =>
              t.createdBy === actor.userId ||
              t.members.some(
                (m) => m.userId === actor.userId && m.status === "active",
              ),
          )
          .map((t) => t.id)
      : [],
  );

  const visibleTeams =
    isStaff || judgeRecord
      ? teamDtos
      : teamDtos.filter((t) => myTeamIds.has(t.id));

  const teamNameMap = new Map(teams.map((t) => [t._id.toString(), t.name]));
  const teamTrackMap = new Map(teams.map((t) => [t._id.toString(), t.track]));
  const judgeAssignedTracks = judgeRecord?.assignedTracks ?? [];
  const filteredSubmissions =
    !isStaff && judgeRecord && judgeAssignedTracks.length > 0
      ? submissions.filter((s) => {
          const track = teamTrackMap.get(s.teamId.toString());
          return track ? judgeAssignedTracks.includes(track) : false;
        })
      : !isStaff && !judgeRecord
        ? hackathon.status === "results_published"
          ? submissions.filter((s) => !s.isDraft)
          : submissions.filter((s) => myTeamIds.has(s.teamId.toString()))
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

  const canSeeGated =
    isStaff ||
    (actor
      ? teamDtos.some(
          (t) =>
            t.paymentStatus === "confirmed" &&
            (t.createdBy === actor.userId ||
              t.members.some((m) => m.userId === actor.userId)),
        )
      : false);

  const staffJudges = isStaff
    ? await (async () => {
        const docs = await HackathonJudgeModel.find({
          hackathonId: hackathon._id,
        }).lean();
        if (docs.length === 0) return [];
        const users = await UserModel.find({
          _id: { $in: docs.map((d) => d.userId) },
        })
          .select("_id fullName email")
          .lean();
        const uMap = new Map(users.map((u) => [u._id.toString(), u]));
        return docs.map((d) => {
          const u = uMap.get(d.userId.toString());
          return {
            userId: d.userId.toString(),
            fullName: u?.fullName ?? d.userId.toString(),
            email: u?.email ?? "",
            assignedTracks: d.assignedTracks,
          };
        });
      })()
    : undefined;

  return {
    hackathon: toHackathonDto(hackathon, canSeeGated, isStaff),
    teams: visibleTeams,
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
    ...(staffJudges ? { judges: staffJudges } : {}),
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
  let updated: IHackathon | null;
  try {
    updated = await HackathonModel.findByIdAndUpdate(
      hackathon._id,
      {
        $set: {
          paymentQr: {
            url: uploaded.url,
            publicId: uploaded.publicId,
          },
        },
      },
      { returnDocument: "after" },
    );
    if (!updated) {
      throw notFound("Hackathon not found");
    }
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
  return toHackathonDto(updated, true, true);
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
  const updated = await HackathonModel.findByIdAndUpdate(
    hackathon._id,
    { $unset: { paymentQr: "" } },
    { returnDocument: "after" },
  );
  if (!updated) {
    throw notFound("Hackathon not found");
  }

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
  return toHackathonDto(updated, true, true);
}

export async function uploadHackathonBanner(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  fileBuffer: Buffer,
  meta: RequestMeta,
  altText?: unknown,
): Promise<HackathonDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden(
      "Only core or admin staff can manage hackathon cover images",
    );
  }
  assertValidRasterImage(fileBuffer);
  const cleanAlt = normalizeOptionalAltText(altText);

  const hackathon = await HackathonModel.findById(hackathonId);
  if (!hackathon) {
    throw notFound("Hackathon not found");
  }

  const previousPublicId = hackathon.banner?.publicId;
  const uploaded = await mediaStorage.uploadImage(fileBuffer, "hackathons");
  let updated: IHackathon | null;
  try {
    updated = await HackathonModel.findByIdAndUpdate(
      hackathon._id,
      {
        $set: {
          banner: {
            url: uploaded.url,
            publicId: uploaded.publicId,
            ...(cleanAlt ? { alt: cleanAlt } : {}),
          },
        },
      },
      { returnDocument: "after" },
    );
    if (!updated) {
      throw notFound("Hackathon not found");
    }
    await recordAuditLog({
      actorId,
      actorRole,
      action: "HACKATHON_BANNER_UPDATED",
      targetType: "Hackathon",
      targetId: hackathon._id.toString(),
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
  return toHackathonDto(updated, true, true);
}

export async function removeHackathonBanner(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  meta: RequestMeta,
): Promise<HackathonDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden(
      "Only core or admin staff can manage hackathon cover images",
    );
  }
  const hackathon = await HackathonModel.findById(hackathonId);
  if (!hackathon) {
    throw notFound("Hackathon not found");
  }

  const previousPublicId = hackathon.banner?.publicId;
  const updated = await HackathonModel.findByIdAndUpdate(
    hackathon._id,
    { $unset: { banner: "" } },
    { returnDocument: "after" },
  );
  if (!updated) {
    throw notFound("Hackathon not found");
  }

  await recordAuditLog({
    actorId,
    actorRole,
    action: "HACKATHON_BANNER_REMOVED",
    targetType: "Hackathon",
    targetId: hackathon._id.toString(),
    requestId: meta.requestId,
    ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
  });

  if (previousPublicId) {
    await safeDeleteCloudinaryAsset(previousPublicId, meta.requestId);
  }
  return toHackathonDto(updated, true, true);
}

export async function listMyHackathonTeams(
  userId: string,
  role: UserRole,
): Promise<HackathonTeamDto[]> {
  await syncDueHackathonPhases();
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const legacyMemberships = await HackathonTeamMemberModel.find({
    userId: userObjectId,
    status: "active",
  })
    .select("teamId")
    .lean();
  const legacyTeamIds = legacyMemberships.map((m) => m.teamId);

  const teams = await HackathonTeamModel.find({
    $or: [
      { createdBy: userObjectId },
      ...(legacyTeamIds.length > 0 ? [{ _id: { $in: legacyTeamIds } }] : []),
    ],
  }).sort({ createdAt: -1 });

  if (teams.length === 0) return [];

  const hackathonIds = Array.from(
    new Set(teams.map((t) => t.hackathonId.toString())),
  ).map((id) => new mongoose.Types.ObjectId(id));
  const hackathons = await HackathonModel.find({ _id: { $in: hackathonIds } });
  const hackathonMap = new Map(hackathons.map((h) => [h._id.toString(), h]));

  return buildHackathonTeamDtos(teams, {
    actor: { userId, role },
    hackathonMap,
  });
}
