import mongoose, { type ClientSession } from "mongoose";
import {
  hasSpecificEligibility,
  normalizeEligibilityScope,
  UPI_REFERENCE_ERROR,
  UPI_REFERENCE_REGEX,
  type HackathonLeaderInput,
  type HackathonProjectType,
  type HackathonTeamDto,
  type HackathonTeammateInput,
  type UserRole,
} from "@iot-club/shared";
import { withTransaction } from "../../db/connection.js";
import {
  HackathonJudgeModel,
  HackathonModel,
  HackathonTeamMemberModel,
  HackathonTeamModel,
  type IHackathon,
} from "../../db/models/hackathon.model.js";
import { UserModel } from "../../db/models/user.model.js";
import {
  mediaStorage,
  safeDeleteCloudinaryAsset,
} from "../../lib/cloudinary.js";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  validationError,
} from "../../lib/errors.js";
import { assertValidRasterImage } from "../../lib/image-validation.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import { syncDueHackathonPhases } from "./hackathon-crud.service.js";
import { buildHackathonTeamDtos } from "./hackathon-team-dto.helper.js";
import { notifyCoreTeamPaymentPending } from "../shared/core-payment-notification.service.js";
import { validateAndNormalizeMember } from "../shared/eligibility-validation.helper.js";

const REGISTRATION_CLOSED_EDIT_ERROR =
  "Registration is closed. Team details can no longer be edited.";

function assertHackathonRegistrationOpen(hackathon: {
  status: string;
  registrationOpensAt?: Date | null | undefined;
  registrationClosesAt: Date;
}): void {
  if (hackathon.status === "upcoming") {
    const opensAt =
      hackathon.registrationOpensAt instanceof Date &&
      !Number.isNaN(hackathon.registrationOpensAt.getTime())
        ? hackathon.registrationOpensAt.toISOString()
        : "TBA";
    throw forbidden(
      `Registration is not open yet. Registration opens at ${opensAt}`,
    );
  }
  const now = new Date();
  if (
    hackathon.status === "registration_open" &&
    hackathon.registrationOpensAt instanceof Date &&
    now < hackathon.registrationOpensAt
  ) {
    throw forbidden(
      `Hackathon registration has not opened yet. Registration opens at ${hackathon.registrationOpensAt.toISOString()}`,
    );
  }
  if (
    hackathon.status !== "registration_open" ||
    now > hackathon.registrationClosesAt
  ) {
    throw forbidden(REGISTRATION_CLOSED_EDIT_ERROR);
  }
}

function mapMongoDuplicateKeyError(err: unknown): never {
  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  ) {
    const keyPattern = (
      err as { keyPattern?: Record<string, unknown>; message?: string }
    ).keyPattern;
    const msg =
      (err as { message?: string }).message ?? "Duplicate key conflict";
    if (keyPattern?.["memberEmails"] || msg.includes("memberEmails")) {
      throw conflict(
        "Email is already registered on another team in this hackathon",
      );
    }
    if (keyPattern?.["memberPhones"] || msg.includes("memberPhones")) {
      throw conflict(
        "Phone number is already registered on another team in this hackathon",
      );
    }
    if (
      keyPattern?.["memberEnrollmentNumbers"] ||
      msg.includes("memberEnrollmentNumbers")
    ) {
      throw conflict(
        "Enrollment number is already registered on another team in this hackathon",
      );
    }
    if (keyPattern?.["utrNumber"] || msg.includes("utrNumber")) {
      throw conflict("This UPI Reference Number has already been used.");
    }
    if (keyPattern?.["name"] || msg.includes("name")) {
      throw conflict("A team with this name already exists in this hackathon");
    }
    throw conflict("Duplicate team registration conflict");
  }
  throw err;
}

interface LeaderProfileRecord {
  _id: mongoose.Types.ObjectId;
  fullName: string;
  email: string;
  enrollmentNumber?: string | undefined;
  department?: string | undefined;
  yearOfStudy?: number | undefined;
}

interface NormalizedRosterEntry {
  role: "leader" | "member";
  fullName: string;
  enrollmentNumber?: string;
  email: string;
  phone: string;
  college?: string;
  department?: string;
  branch?: string;
  year?: number;
  checkedIn: boolean;
  checkedInAt?: Date;
}

async function verifyAndBackfillLeaderProfile(params: {
  session: ClientSession;
  leaderUser: LeaderProfileRecord;
  leaderInput: HackathonLeaderInput;
}): Promise<{
  email: string;
  fullName: string;
  enrollmentNumber?: string;
  phone: string;
  college?: string;
  department?: string;
  branch?: string;
  year?: number;
}> {
  const { session, leaderUser, leaderInput } = params;
  const accountEmail = leaderUser.email.trim().toLowerCase();
  if (leaderInput.email && leaderInput.email.trim().toLowerCase() !== accountEmail) {
    throw badRequest("Leader email must match your account profile.");
  }

  const submittedName = leaderInput.fullName.trim();
  if (
    leaderUser.fullName.trim().length > 0 &&
    submittedName.toLowerCase() !== leaderUser.fullName.trim().toLowerCase()
  ) {
    throw badRequest("Leader fullName must match your account profile.");
  }

  const submittedEnrollment = leaderInput.enrollmentNumber?.trim().toUpperCase();
  const resolvedEnrollment =
    submittedEnrollment && submittedEnrollment.length > 0
      ? submittedEnrollment
      : leaderUser.enrollmentNumber?.trim().toUpperCase();

  if (
    leaderUser.enrollmentNumber &&
    leaderUser.enrollmentNumber.trim().length > 0 &&
    submittedEnrollment &&
    submittedEnrollment !== leaderUser.enrollmentNumber.trim().toUpperCase()
  ) {
    throw badRequest("Leader enrollmentNumber must match your account profile.");
  }

  const backfill: Record<string, unknown> = {};
  if (!leaderUser.fullName.trim()) {
    backfill["fullName"] = submittedName;
  }
  if (
    (!leaderUser.enrollmentNumber || !leaderUser.enrollmentNumber.trim()) &&
    submittedEnrollment
  ) {
    backfill["enrollmentNumber"] = submittedEnrollment;
  }
  const backfillDept =
    leaderInput.department?.trim() || leaderInput.branch?.trim();
  if (!leaderUser.department && backfillDept) {
    backfill["department"] = backfillDept;
  }
  if (
    leaderUser.yearOfStudy == null &&
    leaderInput.year != null &&
    leaderInput.year >= 1 &&
    leaderInput.year <= 6
  ) {
    backfill["yearOfStudy"] = leaderInput.year;
  }

  if (Object.keys(backfill).length > 0) {
    try {
      await UserModel.updateOne(
        { _id: leaderUser._id },
        { $set: backfill },
        { session },
      );
    } catch (err) {
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: unknown }).code === 11000
      ) {
        throw conflict(
          "This enrollment number is already linked to another user account",
        );
      }
      throw err;
    }
  }

  return {
    email: accountEmail,
    fullName: leaderUser.fullName.trim() || submittedName,
    ...(resolvedEnrollment ? { enrollmentNumber: resolvedEnrollment } : {}),
    phone: leaderInput.phone,
    ...(leaderInput.college?.trim()
      ? { college: leaderInput.college.trim() }
      : {}),
    ...(leaderInput.department?.trim()
      ? { department: leaderInput.department.trim() }
      : {}),
    ...(leaderInput.branch?.trim()
      ? { branch: leaderInput.branch.trim() }
      : {}),
    ...(leaderInput.year != null ? { year: leaderInput.year } : {}),
  };
}

async function buildAndValidateUnifiedRoster(params: {
  session: ClientSession;
  hackathon: IHackathon;
  leaderDetails: {
    email: string;
    fullName: string;
    enrollmentNumber?: string;
    phone: string;
    college?: string;
    department?: string;
    branch?: string;
    year?: number;
  };
  rawTeammates: HackathonTeammateInput[];
  enforceMinSize: boolean;
  strictEligibility: boolean;
  excludeTeamId?: mongoose.Types.ObjectId | undefined;
  existingCheckedInByEmail?: Map<string, { checkedIn: boolean; checkedInAt?: Date }> | undefined;
}): Promise<{
  roster: NormalizedRosterEntry[];
  memberEmails: string[];
  memberPhones: string[];
  memberEnrollmentNumbers: string[];
  memberCount: number;
}> {
  const {
    session,
    hackathon,
    leaderDetails,
    rawTeammates,
    enforceMinSize,
    strictEligibility,
    excludeTeamId,
    existingCheckedInByEmail,
  } = params;

  const totalMembers = 1 + rawTeammates.length;
  if (totalMembers > hackathon.maxTeamSize) {
    throw conflict(`Team cannot exceed maxTeamSize (${hackathon.maxTeamSize})`);
  }
  if (enforceMinSize && totalMembers < hackathon.minTeamSize) {
    throw conflict(`Team requires at least ${hackathon.minTeamSize} members`);
  }

  const eligibilityConfig = {
    eligibility: hackathon.eligibility,
    allowedColleges: hackathon.allowedColleges,
    allowedDepartments: hackathon.allowedDepartments,
  };

  const normalizedLeader = validateAndNormalizeMember({
    config: eligibilityConfig,
    member: leaderDetails,
    memberLabel: "Team Leader",
    strict: strictEligibility,
  });

  const leaderEmail = normalizedLeader.email ?? leaderDetails.email.trim().toLowerCase();
  const leaderPhone = normalizedLeader.phone ?? leaderDetails.phone;
  const leaderEnrollment = normalizedLeader.enrollmentNumber;

  const seenEmails = new Set<string>([leaderEmail]);
  const seenPhones = new Set<string>([leaderPhone]);
  const seenEnrollments = new Set<string>(
    leaderEnrollment ? [leaderEnrollment] : [],
  );

  const leaderPrevCheckIn = existingCheckedInByEmail?.get(leaderEmail);
  const leaderEntry: NormalizedRosterEntry = {
    role: "leader",
    fullName: normalizedLeader.fullName ?? leaderDetails.fullName.toLowerCase(),
    ...(leaderEnrollment ? { enrollmentNumber: leaderEnrollment } : {}),
    email: leaderEmail,
    phone: leaderPhone,
    ...(normalizedLeader.college ? { college: normalizedLeader.college } : {}),
    ...(normalizedLeader.department
      ? { department: normalizedLeader.department }
      : {}),
    ...(normalizedLeader.branch ? { branch: normalizedLeader.branch } : {}),
    ...(normalizedLeader.year != null ? { year: normalizedLeader.year } : {}),
    checkedIn: leaderPrevCheckIn?.checkedIn ?? false,
    ...(leaderPrevCheckIn?.checkedInAt
      ? { checkedInAt: leaderPrevCheckIn.checkedInAt }
      : {}),
  };

  const teammateEntries: NormalizedRosterEntry[] = [];
  for (const [idx, item] of rawTeammates.entries()) {
    const memberLabel = `Teammate #${idx + 1} (${item.fullName.trim()})`;
    const normalizedMember = validateAndNormalizeMember({
      config: eligibilityConfig,
      member: item,
      memberLabel,
      strict: strictEligibility,
    });

    const email = normalizedMember.email ?? item.email.trim().toLowerCase();
    const phone = normalizedMember.phone ?? item.phone;
    const enrollmentNumber = normalizedMember.enrollmentNumber;

    if (seenEmails.has(email)) {
      throw conflict(`${memberLabel}: Duplicate email (${email}) in team roster.`);
    }
    seenEmails.add(email);

    if (seenPhones.has(phone)) {
      throw conflict(`${memberLabel}: Duplicate mobile number (${phone}) in team roster.`);
    }
    seenPhones.add(phone);

    if (enrollmentNumber) {
      if (seenEnrollments.has(enrollmentNumber)) {
        throw conflict(
          `${memberLabel}: Duplicate enrollment number (${enrollmentNumber}) in team roster.`,
        );
      }
      seenEnrollments.add(enrollmentNumber);
    }

    const prevCheckIn = existingCheckedInByEmail?.get(email);
    teammateEntries.push({
      role: "member",
      fullName: normalizedMember.fullName ?? item.fullName.trim().toLowerCase(),
      ...(enrollmentNumber ? { enrollmentNumber } : {}),
      email,
      phone,
      ...(normalizedMember.college ? { college: normalizedMember.college } : {}),
      ...(normalizedMember.department
        ? { department: normalizedMember.department }
        : {}),
      ...(normalizedMember.branch ? { branch: normalizedMember.branch } : {}),
      ...(normalizedMember.year != null ? { year: normalizedMember.year } : {}),
      checkedIn: prevCheckIn?.checkedIn ?? false,
      ...(prevCheckIn?.checkedInAt
        ? { checkedInAt: prevCheckIn.checkedInAt }
        : {}),
    });
  }

  const allTeamEmails = Array.from(seenEmails);
  const allTeamPhones = Array.from(seenPhones);
  const allEnrollments = Array.from(seenEnrollments);

  const staffUsers = await UserModel.find({
    email: { $in: allTeamEmails },
    role: { $in: ["core", "admin"] },
  })
    .select("email")
    .session(session)
    .lean();
  if (staffUsers.length > 0) {
    throw forbidden(
      `Admin and core staff emails cannot be added to hackathon rosters (${staffUsers.map((u) => u.email).join(", ")})`,
    );
  }

  const judges = await HackathonJudgeModel.find({
    hackathonId: hackathon._id,
  })
    .select("userId")
    .session(session)
    .lean();
  if (judges.length > 0) {
    const judgeUsers = await UserModel.find({
      _id: { $in: judges.map((j) => j.userId) },
      email: { $in: allTeamEmails },
    })
      .select("email")
      .session(session)
      .lean();
    if (judgeUsers.length > 0) {
      throw forbidden(
        `Assigned hackathon judges cannot be added to team rosters (${judgeUsers.map((u) => u.email).join(", ")})`,
      );
    }
  }

  const activeFilter = {
    hackathonId: hackathon._id,
    status: { $in: ["forming", "registered"] as const },
    ...(excludeTeamId ? { _id: { $ne: excludeTeamId } } : {}),
  };

  const conflictingEmailTeam = await HackathonTeamModel.findOne({
    ...activeFilter,
    memberEmails: { $in: allTeamEmails },
  })
    .select("memberEmails")
    .session(session)
    .lean();
  if (conflictingEmailTeam) {
    const dupEmail =
      allTeamEmails.find((e) =>
        conflictingEmailTeam.memberEmails.includes(e),
      ) ?? allTeamEmails[0];
    throw conflict(
      `Email ${dupEmail} is already registered on another team in this hackathon.`,
    );
  }

  const conflictingPhoneTeam = await HackathonTeamModel.findOne({
    ...activeFilter,
    $or: [
      { memberPhones: { $in: allTeamPhones } },
      { "roster.phone": { $in: allTeamPhones } },
    ],
  })
    .select("memberPhones roster.phone")
    .session(session)
    .lean();
  if (conflictingPhoneTeam) {
    const existingPhoneSet = new Set([
      ...conflictingPhoneTeam.memberPhones,
      ...conflictingPhoneTeam.roster.map((r) => r.phone).filter(Boolean),
    ]);
    const dupPhone =
      allTeamPhones.find((p) => existingPhoneSet.has(p)) ?? allTeamPhones[0];
    throw conflict(
      `Mobile number ${dupPhone} is already registered on another team in this hackathon.`,
    );
  }

  const conflictingEnrollmentTeam =
    allEnrollments.length > 0
      ? await HackathonTeamModel.findOne({
          ...activeFilter,
          $or: [
            { memberEnrollmentNumbers: { $in: allEnrollments } },
            { "roster.enrollmentNumber": { $in: allEnrollments } },
          ],
        })
          .select("memberEnrollmentNumbers roster.enrollmentNumber")
          .session(session)
          .lean()
      : null;
  if (conflictingEnrollmentTeam) {
    const existingSet = new Set([
      ...conflictingEnrollmentTeam.memberEnrollmentNumbers,
      ...conflictingEnrollmentTeam.roster
        .map((r) => r.enrollmentNumber)
        .filter((e): e is string => Boolean(e)),
    ]);
    const dupEnrollment =
      allEnrollments.find((e) => existingSet.has(e)) ?? allEnrollments[0];
    throw conflict(
      `Enrollment number ${dupEnrollment} is already registered on another team in this hackathon.`,
    );
  }

  const unifiedRoster = [leaderEntry, ...teammateEntries];
  return {
    roster: unifiedRoster,
    memberEmails: allTeamEmails,
    memberPhones: allTeamPhones,
    memberEnrollmentNumbers: allEnrollments,
    memberCount: unifiedRoster.length,
  };
}

export async function createHackathonTeam(
  userId: string,
  actorRole: UserRole,
  hackathonId: string,
  input: {
    name: string;
    track: string;
    projectType?: HackathonProjectType | undefined;
    needsPowerSocket: boolean;
    leader: HackathonLeaderInput;
    roster?: HackathonTeammateInput[] | undefined;
  },
): Promise<HackathonTeamDto> {
  if (actorRole === "admin" || actorRole === "core") {
    throw forbidden(
      "Admin and core staff cannot create or join hackathon teams",
    );
  }
  await syncDueHackathonPhases();
  const createdTeam = await withTransaction(async (session) => {
    const hackathon =
      await HackathonModel.findById(hackathonId).session(session);
    if (!hackathon) {
      throw notFound("Hackathon not found");
    }
    if (normalizeEligibilityScope(hackathon.eligibility) === "members_only" && actorRole !== "member") {
      throw forbidden("Only IoT Club members can register for this event.");
    }
    assertHackathonRegistrationOpen(hackathon);
    if (
      hackathon.tracks.length > 0 &&
      !hackathon.tracks.includes(input.track)
    ) {
      throw validationError("Selected track is not valid for this hackathon");
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);
    const leaderUser = await UserModel.findById(userObjectId)
      .select("_id fullName email enrollmentNumber department yearOfStudy")
      .session(session)
      .lean();
    const judgeRecord = await HackathonJudgeModel.findOne({
      hackathonId: hackathon._id,
      userId: userObjectId,
    }).session(session);
    const existingTeam = await HackathonTeamModel.findOne({
      hackathonId: hackathon._id,
      createdBy: userObjectId,
      status: { $in: ["forming", "registered"] },
    }).session(session);

    if (!leaderUser) {
      throw notFound("User account not found");
    }
    if (judgeRecord) {
      throw conflict(
        "Assigned judges cannot join or create teams in this hackathon",
      );
    }
    if (existingTeam) {
      throw conflict("You have already created a team in this hackathon");
    }

    const leaderDetails = await verifyAndBackfillLeaderProfile({
      session,
      leaderUser,
      leaderInput: input.leader,
    });

    const {
      roster,
      memberEmails,
      memberPhones,
      memberEnrollmentNumbers,
      memberCount,
    } = await buildAndValidateUnifiedRoster({
      session,
      hackathon,
      leaderDetails,
      rawTeammates: input.roster ?? [],
      enforceMinSize: false,
      strictEligibility: false,
    });

    try {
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
            memberCount,
            roster,
            memberEmails,
            memberPhones,
            memberEnrollmentNumbers,
          },
        ],
        { session },
      );
      const team = createdTeams[0];
      if (!team) throw new Error("Failed to create hackathon team");
      return team;
    } catch (err) {
      mapMongoDuplicateKeyError(err);
    }
  });

  const [dto] = await buildHackathonTeamDtos([createdTeam], {
    actor: { userId, role: actorRole },
  });
  if (!dto) throw new Error("Failed to map created hackathon team");
  return dto;
}

export async function updateHackathonTeam(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  input: {
    name?: string | undefined;
    track?: string | undefined;
    projectType?: HackathonProjectType | null | undefined;
    needsPowerSocket?: boolean | undefined;
    leader?: HackathonLeaderInput | undefined;
    roster?: HackathonTeammateInput[] | undefined;
  },
): Promise<HackathonTeamDto> {
  if (actorRole === "admin" || actorRole === "core") {
    throw forbidden(
      "Admin and core staff cannot edit participant hackathon teams",
    );
  }
  await syncDueHackathonPhases();
  const updatedTeam = await withTransaction(async (session) => {
    const hackathon =
      await HackathonModel.findById(hackathonId).session(session);
    const team = await HackathonTeamModel.findOne({
      _id: new mongoose.Types.ObjectId(teamId),
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
    }).session(session);
    const leaderUser = await UserModel.findById(actorId)
      .select("_id fullName email enrollmentNumber department yearOfStudy")
      .session(session)
      .lean();

    if (!hackathon || !team) {
      throw notFound("Hackathon or team not found");
    }
    if (normalizeEligibilityScope(hackathon.eligibility) === "members_only" && actorRole !== "member") {
      throw forbidden("Only IoT Club members can register for this event.");
    }
    if (team.createdBy.toString() !== actorId) {
      throw forbidden("Only the team leader can edit team details");
    }
    if (team.status === "disqualified" || team.status === "cancelled") {
      throw forbidden("Disqualified or cancelled teams cannot be edited");
    }
    if (
      team.paymentStatus === "confirmed" ||
      (team.status === "registered" &&
        team.paymentStatus !== "rejected" &&
        team.paymentStatus !== "flagged_hold")
    ) {
      throw forbidden(
        "Team details are locked after finalization. Edits are only re-enabled if payment is rejected or placed on hold.",
      );
    }
    assertHackathonRegistrationOpen(hackathon);
    if (!leaderUser) {
      throw notFound("User account not found");
    }

    if (input.track !== undefined) {
      if (
        hackathon.tracks.length > 0 &&
        !hackathon.tracks.includes(input.track)
      ) {
        throw validationError("Selected track is not valid for this hackathon");
      }
      team.track = input.track;
    }
    if (input.name !== undefined) {
      team.name = input.name;
    }
    if (input.projectType === null) {
      team.set("projectType", undefined);
    } else if (input.projectType !== undefined) {
      team.projectType = input.projectType;
    }
    if (input.needsPowerSocket !== undefined) {
      team.needsPowerSocket = input.needsPowerSocket;
    }

    if (input.leader !== undefined || input.roster !== undefined) {
      const existingLeader = team.roster.find((r) => r.role === "leader");
      const existingTeammates: HackathonTeammateInput[] = team.roster
        .filter((r) => r.role !== "leader")
        .map((r) => ({
          fullName: r.fullName,
          ...(r.enrollmentNumber
            ? { enrollmentNumber: r.enrollmentNumber }
            : {}),
          email: r.email,
          phone: r.phone,
          ...(r.college ? { college: r.college } : {}),
          ...(r.department ? { department: r.department } : {}),
          ...(r.branch ? { branch: r.branch } : {}),
          ...(r.year != null ? { year: r.year } : {}),
        }));

      const leaderDetails = input.leader
        ? await verifyAndBackfillLeaderProfile({
            session,
            leaderUser,
            leaderInput: input.leader,
          })
        : {
            email: leaderUser.email.trim().toLowerCase(),
            fullName: existingLeader?.fullName ?? leaderUser.fullName.trim(),
            ...(existingLeader?.enrollmentNumber ?? leaderUser.enrollmentNumber
              ? {
                  enrollmentNumber: (
                    existingLeader?.enrollmentNumber ??
                    leaderUser.enrollmentNumber ??
                    ""
                  )
                    .trim()
                    .toUpperCase(),
                }
              : {}),
            phone: existingLeader?.phone ?? "0000000000",
            ...(existingLeader?.college
              ? { college: existingLeader.college }
              : {}),
            ...(existingLeader?.department
              ? { department: existingLeader.department }
              : {}),
            ...(existingLeader?.branch ? { branch: existingLeader.branch } : {}),
            ...(existingLeader?.year != null
              ? { year: existingLeader.year }
              : {}),
          };

      const existingCheckIns = new Map<
        string,
        { checkedIn: boolean; checkedInAt?: Date }
      >();
      for (const r of team.roster) {
        existingCheckIns.set(r.email.toLowerCase(), {
          checkedIn: r.checkedIn,
          ...(r.checkedInAt ? { checkedInAt: r.checkedInAt } : {}),
        });
      }

      const {
        roster,
        memberEmails,
        memberPhones,
        memberEnrollmentNumbers,
        memberCount,
      } = await buildAndValidateUnifiedRoster({
        session,
        hackathon,
        leaderDetails,
        rawTeammates: input.roster ?? existingTeammates,
        enforceMinSize: team.status === "registered",
        strictEligibility: team.status === "registered",
        excludeTeamId: team._id,
        existingCheckedInByEmail: existingCheckIns,
      });
      team.set("roster", roster);
      team.memberEmails = memberEmails;
      team.memberPhones = memberPhones;
      team.memberEnrollmentNumbers = memberEnrollmentNumbers;
      team.memberCount = memberCount;
    }

    try {
      await team.save({ session });
    } catch (err) {
      mapMongoDuplicateKeyError(err);
    }
    return team;
  });

  const [dto] = await buildHackathonTeamDtos([updatedTeam], {
    actor: { userId: actorId, role: actorRole },
  });
  if (!dto) throw new Error("Failed to map updated hackathon team");
  return dto;
}

export async function finalizeTeamRegistration(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  paymentInput?: {
    utrNumber?: string | undefined;
    nonRefundableAccepted?: boolean | undefined;
    eligibilityConfirmed?: boolean | undefined;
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
  const [hackathon, team] = await Promise.all([
    HackathonModel.findById(hackathonId),
    HackathonTeamModel.findOne({
      _id: new mongoose.Types.ObjectId(teamId),
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
    }),
  ]);

  if (!hackathon || !team) throw notFound("Hackathon or team not found");
  if (normalizeEligibilityScope(hackathon.eligibility) === "members_only" && actorRole !== "member") {
    throw forbidden("Only IoT Club members can register for this event.");
  }
  if (team.status === "disqualified" || team.status === "cancelled") {
    throw forbidden("Disqualified or cancelled teams cannot be finalized");
  }
  if (
    hasSpecificEligibility(hackathon) &&
    paymentInput?.eligibilityConfirmed !== true
  ) {
    throw badRequest("Please tick the confirmation box before registering.");
  }
  if (team.createdBy.toString() !== actorId) {
    throw forbidden("Only the team leader can finalize team registration");
  }
  assertHackathonRegistrationOpen(hackathon);

  const effectiveCount = Math.max(team.memberCount, team.roster.length);
  if (effectiveCount < hackathon.minTeamSize) {
    throw conflict(
      `Team requires at least ${hackathon.minTeamSize} members to register`,
    );
  }
  if (effectiveCount > hackathon.maxTeamSize) {
    throw conflict(`Team cannot exceed maxTeamSize (${hackathon.maxTeamSize})`);
  }

  // Stage 2: strict eligibility + required fields + uniqueness validation across all members
  const eligibilityConfig = {
    eligibility: hackathon.eligibility,
    allowedColleges: hackathon.allowedColleges,
    allowedDepartments: hackathon.allowedDepartments,
  };
  const leaderMember = team.roster.find((r) => r.role === "leader");
  const teammateMembers = team.roster.filter((r) => r.role !== "leader");
  if (!leaderMember) {
    throw badRequest("Team Leader details are required before finalizing.");
  }

  const seenEmails = new Set<string>();
  const seenPhones = new Set<string>();
  const seenEnrollments = new Set<string>();
  const normalizedRoster: NormalizedRosterEntry[] = [];

  for (const [idx, member] of [leaderMember, ...teammateMembers].entries()) {
    const label =
      member.role === "leader"
        ? "Team Leader"
        : `Teammate #${idx} (${member.fullName})`;
    const normalized = validateAndNormalizeMember({
      config: eligibilityConfig,
      member: {
        fullName: member.fullName,
        email: member.email,
        phone: member.phone,
        enrollmentNumber: member.enrollmentNumber,
        college: member.college,
        department: member.department,
        branch: member.branch,
        year: member.year,
      },
      memberLabel: label,
      strict: true,
    });
    const email = normalized.email ?? member.email.trim().toLowerCase();
    const phone = normalized.phone ?? member.phone;
    const enrollmentNumber = normalized.enrollmentNumber;

    if (seenEmails.has(email)) {
      throw conflict(`${label}: Duplicate email (${email}) in team roster.`);
    }
    seenEmails.add(email);

    if (seenPhones.has(phone)) {
      throw conflict(`${label}: Duplicate mobile number (${phone}) in team roster.`);
    }
    seenPhones.add(phone);

    if (enrollmentNumber) {
      if (seenEnrollments.has(enrollmentNumber)) {
        throw conflict(
          `${label}: Duplicate enrollment number (${enrollmentNumber}) in team roster.`,
        );
      }
      seenEnrollments.add(enrollmentNumber);
    }

    normalizedRoster.push({
      role: member.role,
      fullName: normalized.fullName ?? member.fullName.toLowerCase(),
      ...(enrollmentNumber ? { enrollmentNumber } : {}),
      email,
      phone,
      ...(normalized.college ? { college: normalized.college } : {}),
      ...(normalized.department ? { department: normalized.department } : {}),
      ...(normalized.branch ? { branch: normalized.branch } : {}),
      ...(normalized.year != null ? { year: normalized.year } : {}),
      checkedIn: member.checkedIn,
      ...(member.checkedInAt ? { checkedInAt: member.checkedInAt } : {}),
    });
  }

  const allEmails = Array.from(seenEmails);
  const allPhones = Array.from(seenPhones);
  const allEnrollments = Array.from(seenEnrollments);

  const activeOtherFilter = {
    hackathonId: hackathon._id,
    _id: { $ne: team._id },
    status: { $in: ["forming", "registered"] as const },
  };
  const [dupEmailTeam, dupPhoneTeam, dupEnrollTeam] = await Promise.all([
    HackathonTeamModel.findOne({
      ...activeOtherFilter,
      memberEmails: { $in: allEmails },
    })
      .select("memberEmails")
      .lean(),
    HackathonTeamModel.findOne({
      ...activeOtherFilter,
      $or: [
        { memberPhones: { $in: allPhones } },
        { "roster.phone": { $in: allPhones } },
      ],
    })
      .select("memberPhones roster.phone")
      .lean(),
    allEnrollments.length > 0
      ? HackathonTeamModel.findOne({
          ...activeOtherFilter,
          $or: [
            { memberEnrollmentNumbers: { $in: allEnrollments } },
            { "roster.enrollmentNumber": { $in: allEnrollments } },
          ],
        })
          .select("memberEnrollmentNumbers roster.enrollmentNumber")
          .lean()
      : null,
  ]);
  if (dupEmailTeam) {
    throw conflict("A team member's email is already registered on another team.");
  }
  if (dupPhoneTeam) {
    throw conflict("A team member's mobile number is already registered on another team.");
  }
  if (dupEnrollTeam) {
    throw conflict(
      "A team member's enrollment number is already registered on another team.",
    );
  }

  team.set("roster", normalizedRoster);
  team.memberEmails = allEmails;
  team.memberPhones = allPhones;
  team.memberEnrollmentNumbers = allEnrollments;
  team.memberCount = normalizedRoster.length;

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
      status: { $in: ["forming", "registered"] },
      utrNumber: trimmedUtr,
      paymentStatus: {
        $in: ["awaiting_screenshot", "pending_verification", "confirmed"],
      },
    })
      .select("_id")
      .lean();
    if (duplicateUtr) {
      throw conflict("This UPI Transaction ID has already been used.");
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

  if (hackathon.requiresPayment && team.paymentStatus === "pending_verification") {
    const leader = await UserModel.findById(team.createdBy)
      .select("fullName email")
      .lean();
    await notifyCoreTeamPaymentPending({
      entityType: "hackathon",
      entityId: hackathon._id.toString(),
      recordId: team._id.toString(),
      title: hackathon.title,
      teamName: team.name,
      track: team.track,
      participantName: leader?.fullName ?? "Team Leader",
      participantEmail: leader?.email ?? "",
      utrNumber: team.utrNumber,
      feeAmount: hackathon.feeAmount,
      requestId: paymentInput?.requestId ?? "hackathon-finalize",
    });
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
  const team = await HackathonTeamModel.findOne({
    _id: new mongoose.Types.ObjectId(teamId),
    hackathonId: new mongoose.Types.ObjectId(hackathonId),
  });
  if (!team) {
    throw notFound("Hackathon team not found");
  }

  const now = new Date();
  let resolvedId = memberId;
  let resolvedAt: Date | undefined = checkedIn ? now : undefined;

  const rosterEntry = team.roster.id(memberId);
  if (rosterEntry) {
    rosterEntry.checkedIn = checkedIn;
    if (checkedIn) {
      rosterEntry.checkedInAt = now;
    } else {
      rosterEntry.set("checkedInAt", undefined);
    }
    if (rosterEntry.role === "leader") {
      team.leaderCheckedIn = checkedIn;
      if (checkedIn) {
        team.leaderCheckedInAt = now;
      } else {
        team.set("leaderCheckedInAt", undefined);
      }
    }
    await team.save();
    resolvedId = rosterEntry._id.toString();
  } else if (memberId === team.createdBy.toString()) {
    team.leaderCheckedIn = checkedIn;
    if (checkedIn) {
      team.leaderCheckedInAt = now;
    } else {
      team.set("leaderCheckedInAt", undefined);
    }
    await team.save();
  } else {
    const legacyMember = await HackathonTeamMemberModel.findOne({
      _id: new mongoose.Types.ObjectId(memberId),
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
      teamId: new mongoose.Types.ObjectId(teamId),
      status: "active",
    });
    if (!legacyMember) {
      throw notFound("Active team member not found");
    }
    legacyMember.checkedIn = checkedIn;
    if (checkedIn) {
      legacyMember.checkedInAt = now;
    } else {
      legacyMember.set("checkedInAt", undefined);
    }
    await legacyMember.save();
    if (legacyMember.role === "leader") {
      team.leaderCheckedIn = checkedIn;
      if (checkedIn) {
        team.leaderCheckedInAt = now;
      } else {
        team.set("leaderCheckedInAt", undefined);
      }
      await team.save();
    }
    resolvedId = legacyMember._id.toString();
    resolvedAt = legacyMember.checkedInAt;
  }

  await recordAuditLog({
    actorId,
    actorRole,
    action: "HACKATHON_MEMBER_CHECKED_IN",
    targetType: "HackathonTeamMember",
    targetId: resolvedId,
    after: { checkedIn, teamId: team._id.toString() },
    requestId: meta.requestId,
  });

  return {
    id: resolvedId,
    checkedIn,
    ...(resolvedAt ? { checkedInAt: resolvedAt.toISOString() } : {}),
  };
}

export async function adminUpdateHackathonTeam(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  input: {
    name?: string | undefined;
    track?: string | undefined;
    projectType?: HackathonProjectType | null | undefined;
    needsPowerSocket?: boolean | undefined;
    leader?: HackathonLeaderInput | undefined;
    roster?: HackathonTeammateInput[] | undefined;
  },
  meta: RequestMeta,
): Promise<HackathonTeamDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can perform admin team edits");
  }
  const updatedTeam = await withTransaction(async (session) => {
    const hackathon =
      await HackathonModel.findById(hackathonId).session(session);
    const team = await HackathonTeamModel.findOne({
      _id: new mongoose.Types.ObjectId(teamId),
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
    }).session(session);

    if (!hackathon || !team) {
      throw notFound("Hackathon or team not found");
    }
    if (team.status === "cancelled") {
      throw conflict("Cancelled teams cannot be edited");
    }

    const leaderUser = await UserModel.findById(team.createdBy)
      .select("_id fullName email enrollmentNumber department yearOfStudy")
      .session(session)
      .lean();
    if (!leaderUser) {
      throw notFound("Team leader user account not found");
    }

    if (input.track !== undefined) {
      if (
        hackathon.tracks.length > 0 &&
        !hackathon.tracks.includes(input.track)
      ) {
        throw validationError("Selected track is not valid for this hackathon");
      }
      team.track = input.track;
    }
    if (input.name !== undefined) {
      team.name = input.name;
    }
    if (input.projectType === null) {
      team.set("projectType", undefined);
    } else if (input.projectType !== undefined) {
      team.projectType = input.projectType;
    }
    if (input.needsPowerSocket !== undefined) {
      team.needsPowerSocket = input.needsPowerSocket;
    }

    if (input.leader !== undefined || input.roster !== undefined) {
      const existingLeader = team.roster.find((r) => r.role === "leader");
      const existingTeammates: HackathonTeammateInput[] = team.roster
        .filter((r) => r.role !== "leader")
        .map((r) => ({
          fullName: r.fullName,
          ...(r.enrollmentNumber
            ? { enrollmentNumber: r.enrollmentNumber }
            : {}),
          email: r.email,
          phone: r.phone,
          ...(r.college ? { college: r.college } : {}),
          ...(r.department ? { department: r.department } : {}),
          ...(r.branch ? { branch: r.branch } : {}),
          ...(r.year != null ? { year: r.year } : {}),
        }));

      const leaderDetails = input.leader
        ? {
            email:
              input.leader.email?.trim().toLowerCase() ??
              existingLeader?.email ??
              leaderUser.email.trim().toLowerCase(),
            fullName: input.leader.fullName.trim(),
            ...(input.leader.enrollmentNumber?.trim()
              ? {
                  enrollmentNumber: input.leader.enrollmentNumber
                    .trim()
                    .toUpperCase(),
                }
              : existingLeader?.enrollmentNumber
                ? { enrollmentNumber: existingLeader.enrollmentNumber }
                : {}),
            phone: input.leader.phone,
            ...(input.leader.college?.trim()
              ? { college: input.leader.college.trim() }
              : {}),
            ...(input.leader.department?.trim()
              ? { department: input.leader.department.trim() }
              : {}),
            ...(input.leader.branch?.trim()
              ? { branch: input.leader.branch.trim() }
              : {}),
            ...(input.leader.year != null ? { year: input.leader.year } : {}),
          }
        : {
            email: existingLeader?.email ?? leaderUser.email.trim().toLowerCase(),
            fullName: existingLeader?.fullName ?? leaderUser.fullName.trim(),
            ...(existingLeader?.enrollmentNumber
              ? { enrollmentNumber: existingLeader.enrollmentNumber }
              : {}),
            phone: existingLeader?.phone ?? "0000000000",
            ...(existingLeader?.college
              ? { college: existingLeader.college }
              : {}),
            ...(existingLeader?.department
              ? { department: existingLeader.department }
              : {}),
            ...(existingLeader?.branch
              ? { branch: existingLeader.branch }
              : {}),
            ...(existingLeader?.year != null
              ? { year: existingLeader.year }
              : {}),
          };

      const existingCheckIns = new Map<
        string,
        { checkedIn: boolean; checkedInAt?: Date }
      >();
      for (const r of team.roster) {
        existingCheckIns.set(r.email.toLowerCase(), {
          checkedIn: r.checkedIn,
          ...(r.checkedInAt ? { checkedInAt: r.checkedInAt } : {}),
        });
      }

      const {
        roster,
        memberEmails,
        memberPhones,
        memberEnrollmentNumbers,
        memberCount,
      } = await buildAndValidateUnifiedRoster({
        session,
        hackathon,
        leaderDetails,
        rawTeammates: input.roster ?? existingTeammates,
        enforceMinSize: team.status === "registered",
        strictEligibility: team.status === "registered",
        excludeTeamId: team._id,
        existingCheckedInByEmail: existingCheckIns,
      });
      team.set("roster", roster);
      team.memberEmails = memberEmails;
      team.memberPhones = memberPhones;
      team.memberEnrollmentNumbers = memberEnrollmentNumbers;
      team.memberCount = memberCount;
    }

    try {
      await team.save({ session });
    } catch (err) {
      mapMongoDuplicateKeyError(err);
    }

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "HACKATHON_TEAM_ADMIN_UPDATED",
        targetType: "HackathonTeam",
        targetId: team._id.toString(),
        after: { name: team.name, track: team.track, memberCount: team.memberCount },
        requestId: meta.requestId,
      },
      session,
    );

    return team;
  });

  const [dto] = await buildHackathonTeamDtos([updatedTeam], {
    actor: { userId: actorId, role: actorRole },
  });
  if (!dto) throw new Error("Failed to map admin-updated hackathon team");
  return dto;
}

function hasAssociatedPaymentRecord(team: {
  utrNumber?: string | undefined;
  paymentScreenshot?: { url?: string | undefined } | undefined;
  paymentStatus?: string | undefined;
}): boolean {
  return Boolean(
    team.utrNumber?.trim() ||
      team.paymentScreenshot?.url ||
      (team.paymentStatus && team.paymentStatus !== "not_required"),
  );
}

export async function cancelHackathonTeam(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  meta: RequestMeta,
): Promise<HackathonTeamDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can cancel hackathon teams");
  }
  const team = await HackathonTeamModel.findOne({
    _id: new mongoose.Types.ObjectId(teamId),
    hackathonId: new mongoose.Types.ObjectId(hackathonId),
  });
  if (!team) {
    throw notFound("Hackathon team not found");
  }
  if (team.status === "cancelled") {
    throw conflict("Team is already cancelled");
  }

  team.status = "cancelled";
  await team.save();

  await recordAuditLog({
    actorId,
    actorRole,
    action: "HACKATHON_TEAM_CANCELLED",
    targetType: "HackathonTeam",
    targetId: team._id.toString(),
    after: { status: "cancelled" },
    requestId: meta.requestId,
  });

  const [dto] = await buildHackathonTeamDtos([team], {
    actor: { userId: actorId, role: actorRole },
  });
  if (!dto) throw new Error("Failed to map cancelled hackathon team");
  return dto;
}

export async function deleteHackathonTeam(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  meta: RequestMeta,
): Promise<void> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can delete hackathon teams");
  }
  const team = await HackathonTeamModel.findOne({
    _id: new mongoose.Types.ObjectId(teamId),
    hackathonId: new mongoose.Types.ObjectId(hackathonId),
  });
  if (!team) {
    throw notFound("Hackathon team not found");
  }
  if (hasAssociatedPaymentRecord(team)) {
    throw conflict(
      "Cannot hard-delete a team with an associated payment record. Cancel the team instead so payment history and references remain safe.",
    );
  }

  await withTransaction(async (session) => {
    await HackathonTeamMemberModel.deleteMany({ teamId: team._id }).session(
      session,
    );
    await HackathonTeamModel.deleteOne({ _id: team._id }).session(session);
    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "HACKATHON_TEAM_DELETED",
        targetType: "HackathonTeam",
        targetId: team._id.toString(),
        after: { name: team.name },
        requestId: meta.requestId,
      },
      session,
    );
  });
}
