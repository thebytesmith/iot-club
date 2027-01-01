import mongoose from "mongoose";
import type {
  EventSubmissionRequirementsDto,
  HackathonDto,
  HackathonEligibility,
  HackathonFaqDto,
  HackathonPrizeItemDto,
  HackathonProblemStatementDto,
  HackathonScheduleSlotDto,
  ProblemStatementsReleaseMode,
  UserRole,
} from "@iot-club/shared";
import {
  HackathonModel,
  HackathonTeamModel,
} from "../../db/models/hackathon.model.js";
import {
  cleanContactInfo,
  generateUniqueSlug,
} from "../../lib/domain-helpers.js";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  validationError,
} from "../../lib/errors.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import {
  syncDueHackathonPhases,
  toHackathonDto,
} from "./hackathon-phase.service.js";

export {
  computeTargetHackathonStatus,
  deleteDraftHackathon,
  syncDueHackathonPhases,
  transitionHackathonStatus,
} from "./hackathon-phase.service.js";
export {
  getHackathonDetail,
  getHackathonDetailBySlug,
  listHackathons,
  removeHackathonBanner,
  removeHackathonPaymentQr,
  uploadHackathonBanner,
  uploadHackathonPaymentQr,
} from "./hackathon-queries.service.js";

export async function createHackathon(
  actorId: string,
  actorRole: UserRole,
  input: {
    title: string;
    slug?: string | undefined;
    eyebrowText?: string | undefined;
    description: string;
    venue: string;
    startsAt: Date;
    endsAt: Date;
    registrationOpensAt: Date;
    registrationClosesAt: Date;
    submissionDeadline: Date;
    minTeamSize: number;
    maxTeamSize: number;
    eligibility?: HackathonEligibility | undefined;
    eligibilityLabel?: string | undefined;
    eligibilityNote?: string | undefined;
    allowedColleges?: string[] | undefined;
    allowedDepartments?: string[] | undefined;
    rubric: Array<{
      key: string;
      label: string;
      maxScore: number;
      weight: number;
    }>;
    requiresPayment?: boolean | undefined;
    feeAmount?: number | null | undefined;
    upiId?: string | null | undefined;
    bankingName?: string | null | undefined;
    paymentInstructions?: string | null | undefined;
    tracks?: string[] | undefined;
    trackDescriptions?: Record<string, string> | undefined;
    schedule?: HackathonScheduleSlotDto[] | undefined;
    problemStatements?:
      | Array<
          Omit<HackathonProblemStatementDto, "description"> & {
            description?: string | undefined;
          }
        >
      | undefined;
    problemStatementsReleaseMode?: ProblemStatementsReleaseMode | undefined;
    problemStatementsReleaseAt?: Date | null | undefined;
    faqs?: HackathonFaqDto[] | undefined;
    prizes?: string | HackathonPrizeItemDto[] | undefined;
    rulesUrl?: string | undefined;
    contactInfo?:
      | {
          name?: string | undefined;
          phone?: string | undefined;
          email?: string | undefined;
          socialHandle?: string | undefined;
        }
      | undefined;
    confirmationLink?: string | undefined;
    confirmationLinkLabel?: string | undefined;
    postRegistrationMessage?: string | undefined;
    submissionRequirements?: EventSubmissionRequirementsDto | undefined;
    submissionOpenHoursBefore?: number | null | undefined;
    allowSubmissions?: boolean | undefined;
  },
  meta: RequestMeta,
): Promise<HackathonDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can create hackathons");
  }

  if (input.registrationOpensAt >= input.registrationClosesAt) {
    throw validationError(
      "registrationOpensAt must be before registrationClosesAt",
    );
  }
  if (!input.venue.trim()) {
    throw validationError("Venue is required");
  }

  const slug = input.slug ?? generateUniqueSlug(input.title, "hackathon");
  const existing = await HackathonModel.findOne({ slug }).lean();
  if (existing) {
    throw conflict("Hackathon with this slug already exists");
  }

  const cleanedContactInfo = cleanContactInfo(input.contactInfo);
  const requiresPayment = Boolean(input.requiresPayment);

  const hackathon = await HackathonModel.create({
    title: input.title,
    slug,
    ...(input.eyebrowText ? { eyebrowText: input.eyebrowText.trim() } : {}),
    description: input.description,
    venue: input.venue.trim(),
    status: "draft",
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    registrationOpensAt: input.registrationOpensAt,
    registrationClosesAt: input.registrationClosesAt,
    submissionDeadline: input.submissionDeadline,
    minTeamSize: input.minTeamSize,
    maxTeamSize: input.maxTeamSize,
    eligibility: input.eligibility ?? "open",
    ...(input.eligibilityLabel
      ? { eligibilityLabel: input.eligibilityLabel.trim() }
      : {}),
    ...(input.eligibilityNote
      ? { eligibilityNote: input.eligibilityNote.trim() }
      : {}),
    allowedColleges: input.allowedColleges ?? [],
    allowedDepartments: input.allowedDepartments ?? [],
    rubric: input.rubric,
    requiresPayment,
    ...(requiresPayment && input.feeAmount != null
      ? { feeAmount: input.feeAmount }
      : {}),
    ...(requiresPayment && input.upiId ? { upiId: input.upiId.trim() } : {}),
    ...(requiresPayment && input.bankingName
      ? { bankingName: input.bankingName.trim() }
      : {}),
    ...(requiresPayment && input.paymentInstructions
      ? { paymentInstructions: input.paymentInstructions.trim() }
      : {}),
    tracks: input.tracks ?? [],
    ...(input.trackDescriptions && Object.keys(input.trackDescriptions).length > 0
      ? { trackDescriptions: input.trackDescriptions }
      : {}),
    schedule: input.schedule ?? [],
    problemStatements: (input.problemStatements ?? []).map((ps) => ({
      ...ps,
      description: (ps.description || ps.summary || "").trim(),
    })),
    problemStatementsReleaseMode:
      input.problemStatementsReleaseMode ?? "scheduled",
    problemStatementsReleaseAt: input.problemStatementsReleaseAt ?? null,
    faqs: input.faqs ?? [],
    ...(input.prizes !== undefined ? { prizes: input.prizes } : {}),
    ...(input.rulesUrl ? { rulesUrl: input.rulesUrl } : {}),
    ...(cleanedContactInfo ? { contactInfo: cleanedContactInfo } : {}),
    ...(input.confirmationLink
      ? { confirmationLink: input.confirmationLink.trim() }
      : {}),
    ...(input.confirmationLinkLabel
      ? { confirmationLinkLabel: input.confirmationLinkLabel.trim() }
      : {}),
    ...(input.postRegistrationMessage
      ? { postRegistrationMessage: input.postRegistrationMessage.trim() }
      : {}),
    ...(input.submissionRequirements
      ? { submissionRequirements: input.submissionRequirements }
      : {}),
    ...(input.submissionOpenHoursBefore !== undefined
      ? { submissionOpenHoursBefore: input.submissionOpenHoursBefore }
      : {}),
    allowSubmissions: input.allowSubmissions ?? true,
    createdBy: new mongoose.Types.ObjectId(actorId),
  });

  await recordAuditLog({
    actorId,
    actorRole,
    action: "HACKATHON_CREATED",
    targetType: "Hackathon",
    targetId: hackathon._id.toString(),
    after: { title: hackathon.title, status: hackathon.status },
    requestId: meta.requestId,
  });

  return toHackathonDto(hackathon, true, true);
}

export async function updateHackathon(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  input: {
    title?: string | undefined;
    slug?: string | undefined;
    eyebrowText?: string | null | undefined;
    description?: string | undefined;
    venue?: string | undefined;
    startsAt?: Date | undefined;
    endsAt?: Date | undefined;
    registrationOpensAt?: Date | undefined;
    registrationClosesAt?: Date | undefined;
    submissionDeadline?: Date | undefined;
    minTeamSize?: number | undefined;
    maxTeamSize?: number | undefined;
    eligibility?: HackathonEligibility | undefined;
    eligibilityLabel?: string | null | undefined;
    eligibilityNote?: string | null | undefined;
    allowedColleges?: string[] | null | undefined;
    allowedDepartments?: string[] | null | undefined;
    rubric?:
      | Array<{ key: string; label: string; maxScore: number; weight: number }>
      | undefined;
    requiresPayment?: boolean | undefined;
    feeAmount?: number | null | undefined;
    upiId?: string | null | undefined;
    bankingName?: string | null | undefined;
    paymentInstructions?: string | null | undefined;
    tracks?: string[] | undefined;
    trackDescriptions?: Record<string, string> | null | undefined;
    schedule?: HackathonScheduleSlotDto[] | undefined;
    problemStatements?:
      | Array<
          Omit<HackathonProblemStatementDto, "description"> & {
            description?: string | undefined;
          }
        >
      | undefined;
    problemStatementsReleaseMode?: ProblemStatementsReleaseMode | undefined;
    problemStatementsReleaseAt?: Date | null | undefined;
    faqs?: HackathonFaqDto[] | undefined;
    prizes?: string | HackathonPrizeItemDto[] | null | undefined;
    rulesUrl?: string | null | undefined;
    contactInfo?:
      | {
          name?: string | undefined;
          phone?: string | undefined;
          email?: string | undefined;
          socialHandle?: string | undefined;
        }
      | null
      | undefined;
    confirmationLink?: string | null | undefined;
    confirmationLinkLabel?: string | null | undefined;
    postRegistrationMessage?: string | null | undefined;
    submissionRequirements?: EventSubmissionRequirementsDto | null | undefined;
    submissionOpenHoursBefore?: number | null | undefined;
    allowSubmissions?: boolean | undefined;
  },
  meta: RequestMeta,
): Promise<HackathonDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can update hackathons");
  }

  await syncDueHackathonPhases();

  const hackathon = await HackathonModel.findById(hackathonId);
  if (!hackathon) {
    throw notFound("Hackathon not found");
  }

  if (hackathon.status === "cancelled" || hackathon.status === "archived") {
    throw conflict(`Cannot edit a hackathon in ${hackathon.status} status`);
  }

  const nextStartsAt = input.startsAt ?? hackathon.startsAt;
  const nextEndsAt = input.endsAt ?? hackathon.endsAt;
  const nextRegistrationOpensAt =
    input.registrationOpensAt ?? hackathon.registrationOpensAt;
  const nextRegistrationClosesAt =
    input.registrationClosesAt ?? hackathon.registrationClosesAt;
  const nextSubmissionDeadline =
    input.submissionDeadline ?? hackathon.submissionDeadline;
  const nextMinTeamSize = input.minTeamSize ?? hackathon.minTeamSize;
  const nextMaxTeamSize = input.maxTeamSize ?? hackathon.maxTeamSize;

  if (nextRegistrationOpensAt >= nextRegistrationClosesAt) {
    throw validationError(
      "registrationOpensAt must be before registrationClosesAt",
    );
  }
  if (nextStartsAt >= nextEndsAt) {
    throw validationError("startsAt must be before endsAt");
  }
  if (nextRegistrationClosesAt > nextEndsAt) {
    throw validationError("registrationClosesAt cannot be after endsAt");
  }
  if (nextSubmissionDeadline > nextEndsAt) {
    throw validationError("submissionDeadline cannot be after endsAt");
  }
  if (nextRegistrationClosesAt > nextSubmissionDeadline) {
    throw validationError(
      "registrationClosesAt cannot be after submissionDeadline",
    );
  }
  if (nextMinTeamSize > nextMaxTeamSize) {
    throw validationError("minTeamSize cannot exceed maxTeamSize");
  }

  const before = {
    title: hackathon.title,
    slug: hackathon.slug,
    startsAt: hackathon.startsAt.toISOString(),
    endsAt: hackathon.endsAt.toISOString(),
    problemStatementsReleaseMode:
      hackathon.problemStatementsReleaseMode ?? "scheduled",
    problemStatementsReleaseAt: hackathon.problemStatementsReleaseAt
      ? hackathon.problemStatementsReleaseAt.toISOString()
      : null,
  };

  if (input.title !== undefined) hackathon.title = input.title;
  if (input.slug !== undefined && input.slug !== hackathon.slug) {
    const existingSlug = await HackathonModel.findOne({
      slug: input.slug,
      _id: { $ne: hackathon._id },
    }).lean();
    if (existingSlug) {
      throw conflict("Hackathon with this slug already exists");
    }
    hackathon.slug = input.slug;
  }
  if (input.description !== undefined)
    hackathon.description = input.description;
  if (input.eyebrowText !== undefined) {
    if (input.eyebrowText === null || !input.eyebrowText.trim()) {
      hackathon.set("eyebrowText", undefined);
    } else {
      hackathon.eyebrowText = input.eyebrowText.trim();
    }
  }
  if (input.venue !== undefined) {
    if (!input.venue.trim()) {
      throw validationError("Venue is required");
    }
    hackathon.venue = input.venue.trim();
  }
  hackathon.startsAt = nextStartsAt;
  hackathon.endsAt = nextEndsAt;
  if (input.registrationOpensAt !== undefined) {
    hackathon.registrationOpensAt = input.registrationOpensAt;
  }
  if (input.registrationClosesAt !== undefined) {
    hackathon.registrationClosesAt = input.registrationClosesAt;
  }
  if (input.submissionDeadline !== undefined) {
    hackathon.submissionDeadline = input.submissionDeadline;
  }
  if (input.minTeamSize !== undefined)
    hackathon.minTeamSize = input.minTeamSize;
  if (input.maxTeamSize !== undefined)
    hackathon.maxTeamSize = input.maxTeamSize;
  if (input.rubric !== undefined) hackathon.rubric = input.rubric;

  const nextRequiresPayment = input.requiresPayment ?? hackathon.requiresPayment;
  const nextFeeAmount =
    input.feeAmount === null ? undefined : (input.feeAmount ?? hackathon.feeAmount);
  const nextUpiId =
    input.upiId === null ? undefined : (input.upiId ?? hackathon.upiId);
  const nextBankingName =
    input.bankingName === null
      ? undefined
      : (input.bankingName ?? hackathon.bankingName);
  if (nextRequiresPayment) {
    if (nextFeeAmount == null || nextFeeAmount <= 0) {
      throw validationError(
        "Fee amount must be positive when payment is required",
      );
    }
    if (!nextUpiId || nextUpiId.trim().length < 3) {
      throw validationError("UPI ID is required when payment is required");
    }
    if (!nextBankingName || nextBankingName.trim().length < 2) {
      throw validationError(
        "Banking name is required when payment is required",
      );
    }
  }
  if (input.requiresPayment !== undefined) {
    hackathon.requiresPayment = input.requiresPayment;
  }
  if (input.feeAmount !== undefined) {
    if (input.feeAmount === null) hackathon.set("feeAmount", undefined);
    else hackathon.feeAmount = input.feeAmount;
  }
  if (input.upiId !== undefined) {
    if (input.upiId === null) hackathon.set("upiId", undefined);
    else hackathon.upiId = input.upiId.trim();
  }
  if (input.bankingName !== undefined) {
    if (input.bankingName === null) hackathon.set("bankingName", undefined);
    else hackathon.bankingName = input.bankingName.trim();
  }
  if (input.paymentInstructions !== undefined) {
    if (input.paymentInstructions === null)
      hackathon.set("paymentInstructions", undefined);
    else hackathon.paymentInstructions = input.paymentInstructions.trim();
  }
  if (input.tracks !== undefined) hackathon.tracks = input.tracks;
  if (input.trackDescriptions !== undefined) {
    if (
      input.trackDescriptions === null ||
      Object.keys(input.trackDescriptions).length === 0
    ) {
      hackathon.set("trackDescriptions", undefined);
    } else {
      hackathon.trackDescriptions = new Map(
        Object.entries(input.trackDescriptions),
      );
    }
  }
  if (input.schedule !== undefined) hackathon.schedule = input.schedule;
  if (input.problemStatements !== undefined) {
    hackathon.problemStatements = input.problemStatements.map((ps) => ({
      ...ps,
      description: (ps.description || ps.summary || "").trim(),
    }));
  }
  if (input.problemStatementsReleaseMode !== undefined) {
    hackathon.problemStatementsReleaseMode = input.problemStatementsReleaseMode;
  }
  if (input.problemStatementsReleaseAt !== undefined) {
    hackathon.problemStatementsReleaseAt = input.problemStatementsReleaseAt;
  }
  if (input.faqs !== undefined) {
    hackathon.faqs = input.faqs;
  }
  if (input.prizes !== undefined) {
    if (input.prizes === null) hackathon.set("prizes", undefined);
    else hackathon.prizes = input.prizes;
  }
  if (input.rulesUrl !== undefined) {
    if (input.rulesUrl === null) hackathon.set("rulesUrl", undefined);
    else hackathon.rulesUrl = input.rulesUrl;
  }
  if (input.contactInfo !== undefined) {
    const cleaned = cleanContactInfo(input.contactInfo);
    if (!cleaned) hackathon.set("contactInfo", undefined);
    else hackathon.contactInfo = cleaned;
  }
  if (input.confirmationLink !== undefined) {
    if (input.confirmationLink === null || !input.confirmationLink.trim()) {
      hackathon.set("confirmationLink", undefined);
    } else {
      hackathon.confirmationLink = input.confirmationLink.trim();
    }
  }
  if (input.confirmationLinkLabel !== undefined) {
    if (
      input.confirmationLinkLabel === null ||
      !input.confirmationLinkLabel.trim()
    ) {
      hackathon.set("confirmationLinkLabel", undefined);
    } else {
      hackathon.confirmationLinkLabel = input.confirmationLinkLabel.trim();
    }
  }
  if (input.postRegistrationMessage !== undefined) {
    if (
      input.postRegistrationMessage === null ||
      !input.postRegistrationMessage.trim()
    ) {
      hackathon.set("postRegistrationMessage", undefined);
    } else {
      hackathon.postRegistrationMessage = input.postRegistrationMessage.trim();
    }
  }
  if (input.submissionRequirements !== undefined) {
    if (input.submissionRequirements === null) {
      hackathon.set("submissionRequirements", undefined);
    } else {
      hackathon.submissionRequirements = input.submissionRequirements;
    }
  }
  if (input.submissionOpenHoursBefore !== undefined) {
    hackathon.submissionOpenHoursBefore = input.submissionOpenHoursBefore;
  }
  if (input.allowSubmissions !== undefined) {
    hackathon.allowSubmissions = input.allowSubmissions;
  }
  if (input.eligibility !== undefined) {
    if (
      input.eligibility === "college" &&
      (hackathon.eligibility ?? "open") !== "college"
    ) {
      const missingEnrollmentTeam = await HackathonTeamModel.findOne({
        hackathonId: hackathon._id,
        status: { $ne: "disqualified" },
        roster: {
          $elemMatch: {
            $or: [
              { enrollmentNumber: { $exists: false } },
              { enrollmentNumber: "" },
              { enrollmentNumber: null },
            ],
          },
        },
      })
        .select("_id")
        .lean();
      if (missingEnrollmentTeam) {
        throw badRequest(
          "Cannot switch eligibility to college while existing teams have members without enrollment numbers",
        );
      }
    }
    hackathon.eligibility = input.eligibility;
  }
  if (input.eligibilityLabel !== undefined) {
    if (input.eligibilityLabel === null || !input.eligibilityLabel.trim()) {
      hackathon.set("eligibilityLabel", undefined);
    } else {
      hackathon.eligibilityLabel = input.eligibilityLabel.trim();
    }
  }
  if (input.eligibilityNote !== undefined) {
    if (input.eligibilityNote === null || !input.eligibilityNote.trim()) {
      hackathon.set("eligibilityNote", undefined);
    } else {
      hackathon.eligibilityNote = input.eligibilityNote.trim();
    }
  }
  if (input.allowedColleges !== undefined) {
    hackathon.allowedColleges =
      input.allowedColleges === null ? [] : input.allowedColleges;
  }
  if (input.allowedDepartments !== undefined) {
    hackathon.allowedDepartments =
      input.allowedDepartments === null ? [] : input.allowedDepartments;
  }

  await hackathon.save();

  await recordAuditLog({
    actorId,
    actorRole,
    action: "HACKATHON_UPDATED",
    targetType: "Hackathon",
    targetId: hackathon._id.toString(),
    before,
    after: {
      title: hackathon.title,
      startsAt: hackathon.startsAt.toISOString(),
      endsAt: hackathon.endsAt.toISOString(),
      problemStatementsReleaseMode:
        hackathon.problemStatementsReleaseMode ?? "scheduled",
      problemStatementsReleaseAt: hackathon.problemStatementsReleaseAt
        ? hackathon.problemStatementsReleaseAt.toISOString()
        : null,
    },
    requestId: meta.requestId,
  });

  return toHackathonDto(hackathon, true, true);
}
