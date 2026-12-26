import mongoose from "mongoose";
import type { HackathonSubmissionDto, UserRole } from "@iot-club/shared";
import {
  HackathonModel,
  HackathonSubmissionModel,
  HackathonTeamMemberModel,
  HackathonTeamModel,
} from "../../db/models/hackathon.model.js";
import {
  conflict,
  forbidden,
  notFound,
  validationError,
} from "../../lib/errors.js";
import { syncDueHackathonPhases } from "./hackathon-crud.service.js";

export async function upsertHackathonSubmission(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  input: {
    projectTitle: string;
    summary: string;
    repositoryUrl?: string | undefined;
    demoUrl?: string | undefined;
    pitchDeckUrl?: string | undefined;
    videoUrl?: string | undefined;
    submitFinal: boolean;
  },
): Promise<HackathonSubmissionDto> {
  if (actorRole === "admin" || actorRole === "core") {
    throw forbidden(
      "Admin and core staff cannot submit as a hackathon participant",
    );
  }
  await syncDueHackathonPhases();
  const [hackathon, team, member] = await Promise.all([
    HackathonModel.findById(hackathonId),
    HackathonTeamModel.findOne({
      _id: new mongoose.Types.ObjectId(teamId),
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
    }),
    HackathonTeamMemberModel.findOne({
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
      teamId: new mongoose.Types.ObjectId(teamId),
      userId: new mongoose.Types.ObjectId(actorId),
      status: "active",
    }),
  ]);

  if (!hackathon || !team) throw notFound("Hackathon or team not found");
  if (!member) throw forbidden("Only active team members can submit");
  if (team.status !== "registered") {
    throw conflict("Team must complete registration before submitting");
  }
  if (
    hackathon.status !== "in_progress" &&
    hackathon.status !== "registration_open"
  ) {
    throw conflict("Submissions are closed for this hackathon");
  }

  const reqs = hackathon.submissionRequirements ?? {
    requireRepoUrl: true,
    requireDemoUrl: false,
    requirePitchDeckUrl: false,
  };
  if (reqs.requireRepoUrl && !input.repositoryUrl) {
    throw validationError("Repository URL is required for this hackathon");
  }
  if (reqs.requireDemoUrl && !input.demoUrl) {
    throw validationError("Demo URL is required for this hackathon");
  }
  if (reqs.requirePitchDeckUrl && !input.pitchDeckUrl) {
    throw validationError("Pitch deck URL is required for this hackathon");
  }

  const saved = await HackathonSubmissionModel.findOneAndUpdate(
    { hackathonId: hackathon._id, teamId: team._id },
    {
      $set: {
        projectTitle: input.projectTitle,
        summary: input.summary,
        ...(input.repositoryUrl ? { repositoryUrl: input.repositoryUrl } : {}),
        ...(input.demoUrl ? { demoUrl: input.demoUrl } : {}),
        ...(input.pitchDeckUrl ? { pitchDeckUrl: input.pitchDeckUrl } : {}),
        ...(input.videoUrl ? { videoUrl: input.videoUrl } : {}),
        isDraft: !input.submitFinal,
        ...(input.submitFinal ? { submittedAt: new Date() } : {}),
      },
    },
    { upsert: true, returnDocument: "after" },
  );

  return {
    id: saved._id.toString(),
    hackathonId: saved.hackathonId.toString(),
    teamId: saved.teamId.toString(),
    projectTitle: saved.projectTitle,
    summary: saved.summary,
    ...(saved.repositoryUrl ? { repositoryUrl: saved.repositoryUrl } : {}),
    ...(saved.demoUrl ? { demoUrl: saved.demoUrl } : {}),
    ...(saved.pitchDeckUrl ? { pitchDeckUrl: saved.pitchDeckUrl } : {}),
    ...(saved.videoUrl ? { videoUrl: saved.videoUrl } : {}),
    ...(saved.submittedAt
      ? { submittedAt: saved.submittedAt.toISOString() }
      : {}),
    isDraft: saved.isDraft,
    updatedAt: saved.updatedAt.toISOString(),
  };
}
