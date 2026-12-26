import type {
  HackathonDto,
  HackathonStatus,
  UserRole,
} from "@iot-club/shared";
import type mongoose from "mongoose";
import { getEnv } from "../../config/env.js";
import { getLogger } from "../../config/logger.js";
import { withTransaction } from "../../db/connection.js";
import {
  HackathonJudgeModel,
  HackathonModel,
  HackathonSubmissionModel,
  HackathonTeamMemberModel,
  HackathonTeamModel,
  type IHackathon,
} from "../../db/models/hackathon.model.js";
import { UserModel } from "../../db/models/user.model.js";
import { safeDeleteCloudinaryAsset } from "../../lib/cloudinary.js";
import { cleanContactInfo } from "../../lib/domain-helpers.js";
import { conflict, forbidden, notFound } from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import { emailService, escapeHtml } from "../email.service.js";

const VALID_HACKATHON_TRANSITIONS: Record<HackathonStatus, HackathonStatus[]> =
  {
    draft: ["registration_open", "cancelled", "archived"],
    registration_open: ["in_progress", "cancelled", "archived"],
    in_progress: ["judging", "cancelled", "archived"],
    judging: ["results_published", "cancelled", "archived"],
    results_published: ["archived"],
    cancelled: ["registration_open"],
    archived: [],
  };

function serializeTrackDescriptions(
  raw: Map<string, string> | Record<string, string> | undefined,
): Record<string, string> | undefined {
  if (!raw) return undefined;
  const entries =
    raw instanceof Map ? Array.from(raw.entries()) : Object.entries(raw);
  const cleaned = entries.filter(
    ([k, v]) =>
      k.trim().length > 0 && typeof v === "string" && v.trim().length > 0,
  );
  return cleaned.length > 0 ? Object.fromEntries(cleaned) : undefined;
}

function safeIsoString(value: Date | undefined, fallback: Date): string {
  return (value ?? fallback).toISOString();
}

export function toHackathonDto(doc: IHackathon): HackathonDto {
  const contactInfo = cleanContactInfo(doc.contactInfo);
  const trackDescriptions = serializeTrackDescriptions(doc.trackDescriptions);
  return {
    id: doc._id.toString(),
    title: doc.title,
    slug: doc.slug,
    description: doc.description,
    venue: doc.venue || "TBA",
    status: doc.status,
    startsAt: doc.startsAt.toISOString(),
    endsAt: doc.endsAt.toISOString(),
    registrationOpensAt: safeIsoString(
      doc.registrationOpensAt,
      doc.createdAt,
    ),
    registrationClosesAt: doc.registrationClosesAt.toISOString(),
    submissionDeadline: doc.submissionDeadline.toISOString(),
    minTeamSize: doc.minTeamSize,
    maxTeamSize: doc.maxTeamSize,
    rubric: doc.rubric.map((r) => ({
      key: r.key,
      label: r.label,
      maxScore: r.maxScore,
      weight: r.weight,
    })),
    requiresPayment: doc.requiresPayment,
    ...(doc.requiresPayment && doc.feeAmount != null
      ? { feeAmount: doc.feeAmount }
      : {}),
    ...(doc.requiresPayment && doc.upiId ? { upiId: doc.upiId } : {}),
    ...(doc.requiresPayment && doc.bankingName
      ? { bankingName: doc.bankingName }
      : {}),
    ...(doc.requiresPayment && doc.paymentQr?.url
      ? { paymentQrUrl: doc.paymentQr.url }
      : {}),
    ...(doc.requiresPayment && doc.paymentInstructions
      ? { paymentInstructions: doc.paymentInstructions }
      : {}),
    ...(doc.tracks.length > 0 ? { tracks: doc.tracks } : {}),
    ...(trackDescriptions ? { trackDescriptions } : {}),
    ...(doc.schedule.length > 0
      ? {
          schedule: doc.schedule.map((slot) => ({
            time: slot.time,
            title: slot.title,
            detail: slot.detail,
          })),
        }
      : {}),
    ...(doc.problemStatements.length > 0
      ? { problemStatements: doc.problemStatements }
      : {}),
    ...(doc.prizes !== undefined &&
    (typeof doc.prizes === "string"
      ? doc.prizes.trim().length > 0
      : doc.prizes.length > 0)
      ? { prizes: doc.prizes }
      : {}),
    ...(doc.rulesUrl ? { rulesUrl: doc.rulesUrl } : {}),
    ...(contactInfo ? { contactInfo } : {}),
    ...(doc.postRegistrationMessage
      ? { postRegistrationMessage: doc.postRegistrationMessage }
      : {}),
    ...(doc.submissionRequirements
      ? { submissionRequirements: doc.submissionRequirements }
      : {}),
    createdBy: doc.createdBy.toString(),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/**
 * Deterministic time-based phase calculation for hackathons.
 * Synced to the database on read and before manual phase transitions.
 * Draft, judging, results_published, and archived are never auto-transitioned.
 */
export function computeTargetHackathonStatus(
  currentStatus: HackathonStatus,
  timestamps: {
    startsAt: Date;
    registrationClosesAt: Date;
    submissionDeadline: Date;
  },
  now: Date = new Date(),
): HackathonStatus {
  const nowMs = now.getTime();
  if (currentStatus === "registration_open") {
    if (nowMs >= timestamps.submissionDeadline.getTime()) {
      return "judging";
    }
    const openUntilMs = Math.max(
      timestamps.startsAt.getTime(),
      timestamps.registrationClosesAt.getTime(),
    );
    if (nowMs >= openUntilMs) {
      return "in_progress";
    }
    return "registration_open";
  }
  if (currentStatus === "in_progress") {
    if (nowMs >= timestamps.submissionDeadline.getTime()) {
      return "judging";
    }
    return "in_progress";
  }
  return currentStatus;
}

export async function syncDueHackathonPhases(
  now: Date = new Date(),
): Promise<void> {
  const candidates = await HackathonModel.find({
    status: { $in: ["registration_open", "in_progress"] },
  }).select("_id status startsAt registrationClosesAt submissionDeadline");

  for (const doc of candidates) {
    const target = computeTargetHackathonStatus(
      doc.status,
      {
        startsAt: doc.startsAt,
        registrationClosesAt: doc.registrationClosesAt,
        submissionDeadline: doc.submissionDeadline,
      },
      now,
    );
    if (target !== doc.status) {
      await HackathonModel.updateOne(
        { _id: doc._id, status: doc.status },
        { $set: { status: target } },
      );
    }
  }
}

export async function deleteDraftHackathon(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  meta: RequestMeta,
): Promise<void> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can delete hackathons");
  }

  const paymentQrPublicId = await withTransaction(async (session) => {
    const hackathon = await HackathonModel.findById(hackathonId).session(
      session,
    );
    if (!hackathon) {
      throw notFound("Hackathon not found");
    }
    if (hackathon.status !== "draft") {
      throw conflict("Only draft hackathons can be deleted");
    }

    const [teamCount, submissionCount] = await Promise.all([
      HackathonTeamModel.countDocuments({ hackathonId: hackathon._id }).session(
        session,
      ),
      HackathonSubmissionModel.countDocuments({
        hackathonId: hackathon._id,
      }).session(session),
    ]);
    if (teamCount > 0 || submissionCount > 0) {
      throw conflict(
        "Cannot delete a hackathon with team or submission history",
      );
    }

    await HackathonJudgeModel.deleteMany({ hackathonId: hackathon._id }).session(
      session,
    );
    await HackathonModel.deleteOne({ _id: hackathon._id }).session(session);
    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "HACKATHON_DELETED",
        targetType: "Hackathon",
        targetId: hackathon._id.toString(),
        before: { title: hackathon.title, slug: hackathon.slug },
        requestId: meta.requestId,
      },
      session,
    );
    return hackathon.paymentQr?.publicId;
  });

  if (paymentQrPublicId) {
    await safeDeleteCloudinaryAsset(paymentQrPublicId, meta.requestId);
  }
}

export async function transitionHackathonStatus(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  nextStatus: HackathonStatus,
  meta: RequestMeta,
): Promise<HackathonDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden();
  }

  await syncDueHackathonPhases();

  const hackathon = await HackathonModel.findById(hackathonId);
  if (!hackathon) {
    throw notFound("Hackathon not found");
  }

  if (!VALID_HACKATHON_TRANSITIONS[hackathon.status].includes(nextStatus)) {
    throw conflict(
      `Invalid hackathon transition from ${hackathon.status} to ${nextStatus}`,
    );
  }

  const prev = hackathon.status;
  hackathon.status = nextStatus;
  await hackathon.save();

  await recordAuditLog({
    actorId,
    actorRole,
    action: `HACKATHON_STATUS_${nextStatus.toUpperCase()}`,
    targetType: "Hackathon",
    targetId: hackathon._id.toString(),
    before: { status: prev },
    after: { status: nextStatus },
    requestId: meta.requestId,
  });

  if (nextStatus === "results_published") {
    try {
      const leaderMembers = await HackathonTeamMemberModel.find({
        hackathonId: hackathon._id,
        role: "leader",
        status: "active",
      })
        .select("teamId userId")
        .lean();

      const seenTeamIds = new Set<string>();
      const leadUserIds: mongoose.Types.ObjectId[] = [];
      const seenUserIds = new Set<string>();

      for (const m of leaderMembers) {
        const teamId = m.teamId.toString();
        const userId = m.userId.toString();
        if (seenTeamIds.has(teamId) || seenUserIds.has(userId)) {
          continue;
        }
        seenTeamIds.add(teamId);
        seenUserIds.add(userId);
        leadUserIds.push(m.userId);
      }

      if (leadUserIds.length > 0) {
        const leads = await UserModel.find({
          _id: { $in: leadUserIds },
          status: "active",
        })
          .select("email fullName")
          .lean();

        const env = getEnv();
        const resultsUrl = `${env.APP_BASE_URL}/hackathons/${hackathon._id.toString()}`;
        const safeTitle = escapeHtml(hackathon.title);
        const safeUrl = escapeHtml(resultsUrl);

        for (const lead of leads) {
          try {
            await emailService.sendMail({
              to: lead.email,
              toName: lead.fullName,
              requestId: meta.requestId,
              subject: `IoT Club - Hackathon Results Published: ${hackathon.title}`,
              text: `Hi ${lead.fullName},\n\nResults for ${hackathon.title} have been published.\n\nView the final standings here: ${resultsUrl}`,
              html: `<p>Hi ${escapeHtml(lead.fullName)},</p><p>Results for <strong>${safeTitle}</strong> have been published.</p><p><a href="${safeUrl}">View hackathon results</a></p>`,
            });
          } catch (err) {
            getLogger().error(
              {
                err,
                requestId: meta.requestId,
                hackathonId: hackathon._id.toString(),
                email: lead.email,
              },
              "Hackathon results published, but failed to deliver team lead email",
            );
          }
        }
      }
    } catch (err) {
      getLogger().error(
        {
          err,
          requestId: meta.requestId,
          hackathonId: hackathon._id.toString(),
        },
        "Hackathon results published, but failed to query team leads for notification",
      );
    }
  }

  return toHackathonDto(hackathon);
}
