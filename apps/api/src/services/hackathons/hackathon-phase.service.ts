import {
  computeProblemStatementsMeta,
  computeSubmissionWindowMeta,
  type HackathonDto,
  type HackathonStatus,
  type UserRole,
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
import { emailService } from "../email.service.js";
import { renderPastelEmailHtml } from "../../utils/emailLayout.js";

const VALID_HACKATHON_TRANSITIONS: Record<HackathonStatus, HackathonStatus[]> =
  {
    draft: ["upcoming", "registration_open", "cancelled", "archived"],
    upcoming: ["registration_open", "cancelled", "archived"],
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
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (fallback instanceof Date && !Number.isNaN(fallback.getTime())) {
    return fallback.toISOString();
  }
  return new Date(0).toISOString();
}

export function toHackathonDto(
  doc: IHackathon,
  includeGatedDetails = false,
  includeUnreleasedProblemStatements = false,
): HackathonDto {
  const contactInfo = cleanContactInfo(doc.contactInfo);
  const trackDescriptions = serializeTrackDescriptions(doc.trackDescriptions);
  const problemStatementsMeta = computeProblemStatementsMeta({
    mode: doc.problemStatementsReleaseMode,
    releaseAt: doc.problemStatementsReleaseAt,
    startsAt: doc.startsAt,
  });
  const canExposeProblemStatements =
    includeUnreleasedProblemStatements || problemStatementsMeta.isReleased;
  return {
    id: doc._id.toString(),
    title: doc.title,
    slug: doc.slug,
    ...(doc.eyebrowText ? { eyebrowText: doc.eyebrowText } : {}),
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
    eligibility: doc.eligibility ?? "open",
    ...(doc.eligibilityLabel ? { eligibilityLabel: doc.eligibilityLabel } : {}),
    ...(doc.eligibilityNote ? { eligibilityNote: doc.eligibilityNote } : {}),
    ...(doc.allowedColleges.length > 0
      ? { allowedColleges: doc.allowedColleges }
      : {}),
    ...(doc.allowedDepartments.length > 0
      ? { allowedDepartments: doc.allowedDepartments }
      : {}),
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
    problemStatements: canExposeProblemStatements
      ? doc.problemStatements.map((ps) => ({
          ...(ps.id ? { id: ps.id } : {}),
          ...(ps.code ? { code: ps.code } : {}),
          track: ps.track,
          title: ps.title,
          ...(ps.summary ? { summary: ps.summary } : {}),
          description: ps.description || ps.summary || "",
          ...(ps.details ? { details: ps.details } : {}),
          ...(ps.briefUrl ? { briefUrl: ps.briefUrl } : {}),
        }))
      : [],
    problemStatementsReleaseMode: problemStatementsMeta.releaseMode,
    problemStatementsReleaseAt:
      doc.problemStatementsReleaseAt instanceof Date &&
      !Number.isNaN(doc.problemStatementsReleaseAt.getTime())
        ? doc.problemStatementsReleaseAt.toISOString()
        : null,
    problemStatementsMeta,
    ...(Array.isArray(doc.faqs) && doc.faqs.length > 0
      ? {
          faqs: doc.faqs.map((faq) => ({
            question: faq.question,
            answer: faq.answer,
          })),
        }
      : {}),
    ...(doc.prizes !== undefined &&
    (typeof doc.prizes === "string"
      ? doc.prizes.trim().length > 0
      : doc.prizes.length > 0)
      ? { prizes: doc.prizes }
      : {}),
    ...(doc.rulesUrl ? { rulesUrl: doc.rulesUrl } : {}),
    ...(contactInfo ? { contactInfo } : {}),
    ...(includeGatedDetails && doc.confirmationLink
      ? { confirmationLink: doc.confirmationLink }
      : {}),
    ...(includeGatedDetails && doc.confirmationLinkLabel
      ? { confirmationLinkLabel: doc.confirmationLinkLabel }
      : {}),
    ...(doc.postRegistrationMessage
      ? { postRegistrationMessage: doc.postRegistrationMessage }
      : {}),
    ...(doc.submissionRequirements
      ? { submissionRequirements: doc.submissionRequirements }
      : {}),
    submissionOpenHoursBefore: doc.submissionOpenHoursBefore ?? null,
    allowSubmissions: doc.allowSubmissions,
    submissionWindowMeta: computeSubmissionWindowMeta({
      submissionDeadline: doc.submissionDeadline,
      submissionOpenHoursBefore: doc.submissionOpenHoursBefore,
      allowSubmissions: doc.allowSubmissions,
    }),
    ...(doc.banner?.url && doc.banner.publicId
      ? {
          banner: {
            url: doc.banner.url,
            publicId: doc.banner.publicId,
            ...(doc.banner.alt ? { alt: doc.banner.alt } : {}),
          },
        }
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
function isValidDate(value: unknown): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

export function computeTargetHackathonStatus(
  currentStatus: HackathonStatus,
  timestamps: {
    startsAt?: Date | null | undefined;
    registrationClosesAt?: Date | null | undefined;
    submissionDeadline?: Date | null | undefined;
  },
  now: Date = new Date(),
): HackathonStatus {
  const nowMs = now.getTime();
  if (currentStatus === "registration_open") {
    if (
      isValidDate(timestamps.submissionDeadline) &&
      nowMs >= timestamps.submissionDeadline.getTime()
    ) {
      return "judging";
    }
    if (
      isValidDate(timestamps.startsAt) &&
      isValidDate(timestamps.registrationClosesAt)
    ) {
      const openUntilMs = Math.max(
        timestamps.startsAt.getTime(),
        timestamps.registrationClosesAt.getTime(),
      );
      if (nowMs >= openUntilMs) {
        return "in_progress";
      }
    }
    return "registration_open";
  }
  if (currentStatus === "in_progress") {
    if (
      isValidDate(timestamps.submissionDeadline) &&
      nowMs >= timestamps.submissionDeadline.getTime()
    ) {
      return "judging";
    }
    return "in_progress";
  }
  return currentStatus;
}

/**
 * Idempotently backfills legacy Hackathon documents missing required `venue` or
 * `registrationOpensAt` fields before schema enforcement.
 */
export async function backfillRequiredHackathonFields(): Promise<{
  updatedCount: number;
}> {
  interface LegacyHackathonRow {
    _id: mongoose.Types.ObjectId;
    venue?: string | null;
    startsAt?: Date;
    registrationClosesAt?: Date;
    createdAt?: Date;
    registrationOpensAt?: Date | null;
  }

  const legacyHackathons = await HackathonModel.find({
    $or: [
      { venue: { $exists: false } },
      { venue: null },
      { venue: "" },
      { registrationOpensAt: { $exists: false } },
      { registrationOpensAt: null },
    ],
  })
    .select(
      "_id venue startsAt registrationClosesAt createdAt registrationOpensAt",
    )
    .lean<LegacyHackathonRow[]>();

  let updatedCount = 0;
  for (const doc of legacyHackathons) {
    const update: Record<string, unknown> = {};
    if (!doc.venue?.trim()) {
      update["venue"] = "TBA";
    }
    if (!doc.registrationOpensAt) {
      const fallbackBounds: number[] = [];
      if (isValidDate(doc.startsAt)) {
        fallbackBounds.push(doc.startsAt.getTime());
      }
      if (isValidDate(doc.registrationClosesAt)) {
        fallbackBounds.push(doc.registrationClosesAt.getTime() - 1000);
      }
      const upperBoundMs =
        fallbackBounds.length > 0 ? Math.min(...fallbackBounds) : Date.now();
      const createdMs = isValidDate(doc.createdAt)
        ? doc.createdAt.getTime()
        : upperBoundMs;
      update["registrationOpensAt"] = new Date(
        Math.min(createdMs, upperBoundMs),
      );
    }
    if (Object.keys(update).length > 0) {
      await HackathonModel.updateOne({ _id: doc._id }, { $set: update });
      updatedCount += 1;
    }
  }
  return { updatedCount };
}

/**
 * Idempotently backfills `roster` and normalized `memberEmails` on legacy
 * HackathonTeam documents from HackathonTeamMember + User records.
 */
export async function backfillHackathonTeamRosters(): Promise<{
  updatedCount: number;
}> {
  const teams = await HackathonTeamModel.find({
    $or: [
      { memberEmails: { $exists: false } },
      { memberEmails: { $size: 0 } },
      { memberEnrollmentNumbers: { $exists: false } },
    ],
  }).select(
    "_id createdBy roster memberEmails memberEnrollmentNumbers leaderCheckedIn leaderCheckedInAt",
  );

  if (teams.length === 0) {
    return { updatedCount: 0 };
  }

  const teamIds = teams.map((t) => t._id);
  const legacyMembers = await HackathonTeamMemberModel.find({
    teamId: { $in: teamIds },
    status: "active",
  }).lean();

  const userIds = new Set<string>();
  for (const t of teams) {
    userIds.add(t.createdBy.toString());
  }
  for (const m of legacyMembers) {
    userIds.add(m.userId.toString());
  }
  const users = await UserModel.find({
    _id: { $in: Array.from(userIds) },
  })
    .select("_id fullName email enrollmentNumber department yearOfStudy")
    .lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  let updatedCount = 0;
  for (const team of teams) {
    const teamLegacy = legacyMembers.filter(
      (m) => m.teamId.toString() === team._id.toString(),
    );
    const leaderUser = userMap.get(team.createdBy.toString());
    const legacyLeader = teamLegacy.find((m) => m.role === "leader");

    const rosterEntries =
      team.roster.length > 0
        ? team.roster
        : teamLegacy
            .filter((m) => m.role !== "leader")
            .map((m) => {
              const u = userMap.get(m.userId.toString());
              return {
                role: "member" as const,
                fullName: u?.fullName ?? "Teammate",
                enrollmentNumber: (u?.enrollmentNumber ?? "LEGACY").trim().toUpperCase(),
                email: (u?.email ?? "").trim().toLowerCase(),
                phone: "0000000000",
                ...(u?.department ? { branch: u.department } : {}),
                ...(u?.yearOfStudy != null ? { year: u.yearOfStudy } : {}),
                checkedIn: m.checkedIn,
                ...(m.checkedInAt ? { checkedInAt: m.checkedInAt } : {}),
              };
            })
            .filter((entry) => entry.email.length > 0);

    const emails = Array.from(
      new Set(
        [
          leaderUser ? leaderUser.email.trim().toLowerCase() : "",
          ...rosterEntries.map((r) => r.email.trim().toLowerCase()),
        ].filter(Boolean),
      ),
    );
    const enrollmentNumbers = Array.from(
      new Set(
        [
          leaderUser?.enrollmentNumber?.trim().toUpperCase() ?? "",
          ...rosterEntries.map((r) => (r.enrollmentNumber ?? "").trim().toUpperCase()),
        ].filter((val) => val.length > 0 && val !== "LEGACY"),
      ),
    );

    const updateSet: Record<string, unknown> = {
      memberEmails: emails,
      memberEnrollmentNumbers: enrollmentNumbers,
    };
    if (team.roster.length === 0 && rosterEntries.length > 0) {
      updateSet["roster"] = rosterEntries;
    }
    if (legacyLeader && team.leaderCheckedIn == null) {
      updateSet["leaderCheckedIn"] = legacyLeader.checkedIn;
      if (legacyLeader.checkedInAt) {
        updateSet["leaderCheckedInAt"] = legacyLeader.checkedInAt;
      }
    }

    await HackathonTeamModel.updateOne({ _id: team._id }, { $set: updateSet });
    updatedCount += 1;
  }

  return { updatedCount };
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

  const assetsToDelete = await withTransaction(async (session) => {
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
    return {
      paymentQrPublicId: hackathon.paymentQr?.publicId,
      bannerPublicId: hackathon.banner?.publicId,
    };
  });

  if (assetsToDelete.paymentQrPublicId) {
    await safeDeleteCloudinaryAsset(
      assetsToDelete.paymentQrPublicId,
      meta.requestId,
    );
  }
  if (assetsToDelete.bannerPublicId) {
    await safeDeleteCloudinaryAsset(
      assetsToDelete.bannerPublicId,
      meta.requestId,
    );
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
  const updated = await HackathonModel.findByIdAndUpdate(
    hackathon._id,
    { $set: { status: nextStatus } },
    { returnDocument: "after" },
  );
  if (!updated) {
    throw notFound("Hackathon not found");
  }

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
      const registeredTeams = await HackathonTeamModel.find({
        hackathonId: hackathon._id,
        status: { $ne: "disqualified" },
      })
        .select("createdBy")
        .lean();

      const seenUserIds = new Set<string>();
      const leadUserIds: mongoose.Types.ObjectId[] = [];
      for (const team of registeredTeams) {
        const userId = team.createdBy.toString();
        if (seenUserIds.has(userId)) continue;
        seenUserIds.add(userId);
        leadUserIds.push(team.createdBy);
      }

      if (leadUserIds.length > 0) {
        const leads = await UserModel.find({
          _id: { $in: leadUserIds },
          status: "active",
        })
          .select("email fullName")
          .lean();

        const env = getEnv();
        const resultsUrl = `${env.APP_BASE_URL}/events/${encodeURIComponent(hackathon.slug)}`;

        for (const lead of leads) {
          try {
            await emailService.sendMail({
              to: lead.email,
              toName: lead.fullName,
              requestId: meta.requestId,
              subject: `IoT Club - Hackathon Results Published: ${hackathon.title}`,
              text: `Hi ${lead.fullName},\n\nResults for ${hackathon.title} have been published.\n\nView the final standings here: ${resultsUrl}`,
              html: renderPastelEmailHtml({
                pillLabel: "Results Live",
                pillTone: "general",
                eyebrow: "Hackathon Update",
                heading: `Results published for ${hackathon.title}`,
                greeting: `Hi ${lead.fullName},`,
                paragraphs: [
                  `The final standings for ${hackathon.title} are now live. Thank you and your team for building with us.`,
                ],
                cta: {
                  label: "View Final Standings",
                  href: resultsUrl,
                  variant: "primary",
                  showRawUrl: true,
                },
              }),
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

  return toHackathonDto(updated, true, true);
}
