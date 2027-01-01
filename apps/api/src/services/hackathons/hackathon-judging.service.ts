import mongoose from "mongoose";
import {
  computeSubmissionWindowMeta,
  type UserRole,
} from "@iot-club/shared";
import {
  HackathonEvaluationModel,
  HackathonJudgeModel,
  HackathonModel,
  HackathonSubmissionModel,
  HackathonTeamMemberModel,
  HackathonTeamModel,
} from "../../db/models/hackathon.model.js";
import { UserModel } from "../../db/models/user.model.js";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  validationError,
} from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import { syncDueHackathonPhases } from "./hackathon-crud.service.js";

export async function assignHackathonJudge(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  judgeUserId: string,
  meta: RequestMeta,
  assignedTracks: string[] = [],
): Promise<void> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can assign judges");
  }
  await syncDueHackathonPhases();

  const [hackathon, user, legacyConflict] = await Promise.all([
    HackathonModel.findById(hackathonId),
    UserModel.findById(judgeUserId).lean(),
    HackathonTeamMemberModel.findOne({
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
      userId: new mongoose.Types.ObjectId(judgeUserId),
      status: { $in: ["invited", "active"] },
    }).lean(),
  ]);

  if (!hackathon) throw notFound("Hackathon not found");
  if (!user || user.status !== "active") {
    throw notFound("Active user not found");
  }
  const teamConflict =
    legacyConflict ??
    (await HackathonTeamModel.findOne({
      hackathonId: hackathon._id,
      status: { $ne: "disqualified" },
      $or: [
        { createdBy: user._id },
        { memberEmails: user.email.trim().toLowerCase() },
      ],
    }).lean());
  if (user.role !== "member" && user.role !== "core") {
    throw forbidden(
      "Only club members or core staff can be assigned as judges",
    );
  }
  if (teamConflict) {
    throw conflict(
      "Conflict of interest: user is on or invited to a competing team",
    );
  }
  if (assignedTracks.length > 0 && hackathon.tracks.length > 0) {
    const invalidTrack = assignedTracks.find(
      (t) => !hackathon.tracks.includes(t),
    );
    if (invalidTrack) {
      throw validationError(
        `Assigned track "${invalidTrack}" is not defined on this hackathon`,
      );
    }
  }

  await HackathonJudgeModel.findOneAndUpdate(
    {
      hackathonId: hackathon._id,
      userId: new mongoose.Types.ObjectId(judgeUserId),
    },
    {
      $setOnInsert: { assignedBy: new mongoose.Types.ObjectId(actorId) },
      $set: { assignedTracks },
    },
    { upsert: true, returnDocument: "after" },
  );

  await recordAuditLog({
    actorId,
    actorRole,
    action: "HACKATHON_JUDGE_ASSIGNED",
    targetType: "Hackathon",
    targetId: hackathon._id.toString(),
    after: { judgeUserId, assignedTracks },
    requestId: meta.requestId,
  });
}

export async function removeHackathonJudge(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  judgeUserId: string,
  meta: RequestMeta,
): Promise<void> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can remove judges");
  }
  const deleted = await HackathonJudgeModel.findOneAndDelete({
    hackathonId: new mongoose.Types.ObjectId(hackathonId),
    userId: new mongoose.Types.ObjectId(judgeUserId),
  }).lean();
  if (!deleted) {
    throw notFound("Judge assignment not found");
  }
  await recordAuditLog({
    actorId,
    actorRole,
    action: "HACKATHON_JUDGE_REMOVED",
    targetType: "Hackathon",
    targetId: hackathonId,
    before: { judgeUserId, assignedTracks: deleted.assignedTracks },
    requestId: meta.requestId,
  });
}

export async function evaluateHackathonSubmission(
  judgeUserId: string,
  hackathonId: string,
  submissionId: string,
  input: {
    scores: Record<string, number>;
    feedback?: string | undefined;
    isFinal: boolean;
  },
): Promise<{ weightedTotal: number; isFinal: boolean }> {
  await syncDueHackathonPhases();
  const [hackathon, submission, judgeRecord, legacyTeamMember, teamLeadOrRoster] =
    await Promise.all([
      HackathonModel.findById(hackathonId),
      HackathonSubmissionModel.findOne({
        _id: new mongoose.Types.ObjectId(submissionId),
        hackathonId: new mongoose.Types.ObjectId(hackathonId),
      }),
      HackathonJudgeModel.findOne({
        hackathonId: new mongoose.Types.ObjectId(hackathonId),
        userId: new mongoose.Types.ObjectId(judgeUserId),
      }),
      HackathonTeamMemberModel.findOne({
        hackathonId: new mongoose.Types.ObjectId(hackathonId),
        userId: new mongoose.Types.ObjectId(judgeUserId),
        status: { $in: ["invited", "active"] },
      }).lean(),
      HackathonTeamModel.findOne({
        hackathonId: new mongoose.Types.ObjectId(hackathonId),
        createdBy: new mongoose.Types.ObjectId(judgeUserId),
        status: { $ne: "disqualified" },
      }).lean(),
    ]);

  if (!hackathon || !submission) {
    throw notFound("Hackathon or submission not found");
  }
  if (legacyTeamMember || teamLeadOrRoster) {
    throw forbidden(
      "Conflict of interest: team members cannot judge this hackathon",
    );
  }
  if (!judgeRecord) {
    throw forbidden("You are not an assigned judge for this hackathon");
  }
  if (judgeRecord.assignedTracks.length > 0) {
    const submissionTeam = await HackathonTeamModel.findById(
      submission.teamId,
    ).lean();
    if (
      !submissionTeam ||
      !judgeRecord.assignedTracks.includes(submissionTeam.track)
    ) {
      throw forbidden(
        "You can only evaluate submissions in your assigned tracks",
      );
    }
  }
  if (
    hackathon.status === "results_published" ||
    hackathon.status === "archived"
  ) {
    throw conflict("Evaluations are locked after results are published");
  }
  if (hackathon.status !== "judging") {
    throw conflict("Hackathon is not currently in judging phase");
  }
  const windowMeta = computeSubmissionWindowMeta({
    submissionDeadline: hackathon.submissionDeadline,
    submissionOpenHoursBefore: hackathon.submissionOpenHoursBefore,
    allowSubmissions: hackathon.allowSubmissions,
  });
  if (!windowMeta.isJudgingUnlocked) {
    throw conflict(
      `Judging is locked until ${hackathon.submissionOpenHoursBefore} hour(s) before the submission deadline`,
    );
  }
  if (submission.isDraft) {
    throw conflict("Cannot evaluate a draft submission");
  }

  let totalWeight = 0;
  let weightedSum = 0;
  const validatedScores: Record<string, number> = {};
  for (const criterion of hackathon.rubric) {
    const score = input.scores[criterion.key];
    if (score === undefined || score < 0 || score > criterion.maxScore) {
      throw badRequest(
        `Invalid score for rubric criterion "${criterion.key}" (0..${criterion.maxScore})`,
      );
    }
    validatedScores[criterion.key] = score;
    weightedSum += (score / criterion.maxScore) * criterion.weight;
    totalWeight += criterion.weight;
  }

  const weightedTotal =
    totalWeight === 0
      ? 0
      : Math.round((weightedSum / totalWeight) * 10000) / 100;

  await HackathonEvaluationModel.findOneAndUpdate(
    {
      submissionId: submission._id,
      judgeId: new mongoose.Types.ObjectId(judgeUserId),
    },
    {
      $set: {
        hackathonId: hackathon._id,
        scores: validatedScores,
        weightedTotal,
        ...(input.feedback ? { feedback: input.feedback } : {}),
        isFinal: input.isFinal,
      },
    },
    { upsert: true, returnDocument: "after" },
  );

  return { weightedTotal, isFinal: input.isFinal };
}
