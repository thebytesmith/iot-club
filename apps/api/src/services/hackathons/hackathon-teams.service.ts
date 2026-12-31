import mongoose, { type ClientSession } from "mongoose";
import {
  formatDepartmentRestrictionError,
  hasSpecificEligibility,
  isEnrollmentRequired,
  resolveAllowedDepartment,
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
    if (
      keyPattern?.["memberEnrollmentNumbers"] ||
      msg.includes("memberEnrollmentNumbers")
    ) {
      throw conflict(
        "Enrollment number is already registered on another team in this hackathon",
      );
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
  branch?: string;
  year?: number;
  checkedIn: boolean;
  checkedInAt?: Date;
}

async function verifyAndBackfillLeaderProfile(params: {
  session: ClientSession;
  leaderUser: LeaderProfileRecord;
  leaderInput: HackathonLeaderInput;
  requireEnrollment: boolean;
}): Promise<{
  email: string;
  fullName: string;
  enrollmentNumber?: string;
  phone: string;
  college?: string;
  branch?: string;
  year?: number;
}> {
  const { session, leaderUser, leaderInput, requireEnrollment } = params;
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

  if (requireEnrollment && !submittedEnrollment) {
    throw badRequest(
      "Enrollment number is required for college-level hackathons.",
    );
  }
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
  if (!leaderUser.department && leaderInput.branch?.trim()) {
    backfill["department"] = leaderInput.branch.trim();
  }
  if (
    leaderUser.yearOfStudy == null &&
    leaderInput.year != null &&
    leaderInput.year >= 1 &&
    leaderInput.year <= 5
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
    branch?: string;
    year?: number;
  };
  rawTeammates: HackathonTeammateInput[];
  enforceMinSize: boolean;
  excludeTeamId?: mongoose.Types.ObjectId | undefined;
  existingCheckedInByEmail?: Map<string, { checkedIn: boolean; checkedInAt?: Date }> | undefined;
}): Promise<{
  roster: NormalizedRosterEntry[];
  memberEmails: string[];
  memberEnrollmentNumbers: string[];
  memberCount: number;
}> {
  const {
    session,
    hackathon,
    leaderDetails,
    rawTeammates,
    enforceMinSize,
    excludeTeamId,
    existingCheckedInByEmail,
  } = params;

  const isCollege = isEnrollmentRequired(hackathon.eligibility);
  let resolvedLeaderBranch = leaderDetails.branch;
  if (hackathon.allowedDepartments.length > 0) {
    const normalizedLeaderBranch = resolveAllowedDepartment(
      leaderDetails.branch,
      hackathon.allowedDepartments,
    );
    if (!normalizedLeaderBranch) {
      throw badRequest(
        formatDepartmentRestrictionError(
          hackathon.allowedDepartments,
          "Team Leader",
        ),
      );
    }
    resolvedLeaderBranch = normalizedLeaderBranch;
  }
  const totalMembers = 1 + rawTeammates.length;
  if (totalMembers > hackathon.maxTeamSize) {
    throw conflict(`Team cannot exceed maxTeamSize (${hackathon.maxTeamSize})`);
  }
  if (enforceMinSize && totalMembers < hackathon.minTeamSize) {
    throw conflict(`Team requires at least ${hackathon.minTeamSize} members`);
  }

  const leaderEmail = leaderDetails.email.trim().toLowerCase();
  const leaderEnrollment = leaderDetails.enrollmentNumber?.trim().toUpperCase();
  if (isCollege && !leaderEnrollment) {
    throw badRequest(
      "Enrollment number is required for college-level hackathons.",
    );
  }
  const seenEmails = new Set<string>();
  const seenEnrollments = new Set<string>();

  const leaderPrevCheckIn = existingCheckedInByEmail?.get(leaderEmail);
  const leaderEntry: NormalizedRosterEntry = {
    role: "leader",
    fullName: leaderDetails.fullName,
    ...(leaderEnrollment ? { enrollmentNumber: leaderEnrollment } : {}),
    email: leaderEmail,
    phone: leaderDetails.phone,
    ...(leaderDetails.college ? { college: leaderDetails.college } : {}),
    ...(resolvedLeaderBranch ? { branch: resolvedLeaderBranch } : {}),
    ...(leaderDetails.year != null ? { year: leaderDetails.year } : {}),
    checkedIn: leaderPrevCheckIn?.checkedIn ?? false,
    ...(leaderPrevCheckIn?.checkedInAt
      ? { checkedInAt: leaderPrevCheckIn.checkedInAt }
      : {}),
  };

  const teammateEntries: NormalizedRosterEntry[] = [];
  for (const [idx, item] of rawTeammates.entries()) {
    let resolvedTeammateBranch = item.branch?.trim();
    if (hackathon.allowedDepartments.length > 0) {
      const normalizedBranch = resolveAllowedDepartment(
        item.branch,
        hackathon.allowedDepartments,
      );
      if (!normalizedBranch) {
        throw badRequest(
          formatDepartmentRestrictionError(
            hackathon.allowedDepartments,
            `Teammate #${idx + 1}`,
          ),
        );
      }
      resolvedTeammateBranch = normalizedBranch;
    }
    const email = item.email.trim().toLowerCase();
    const enrollmentNumber = item.enrollmentNumber?.trim().toUpperCase();
    if (isCollege && !enrollmentNumber) {
      throw badRequest(
        "Enrollment number is required for all teammates in college-level hackathons.",
      );
    }

    if (email === leaderEmail) {
      throw conflict(`Leader email (${email}) cannot be added as a teammate`);
    }
    if (seenEmails.has(email)) {
      throw conflict(`Duplicate email in team roster: ${email}`);
    }
    seenEmails.add(email);

    if (enrollmentNumber) {
      if (leaderEnrollment && enrollmentNumber === leaderEnrollment) {
        throw conflict(
          `Leader enrollment number (${enrollmentNumber}) cannot be repeated in teammate roster`,
        );
      }
      if (seenEnrollments.has(enrollmentNumber)) {
        throw conflict(
          `Duplicate enrollment number in team roster: ${enrollmentNumber}`,
        );
      }
      seenEnrollments.add(enrollmentNumber);
    }

    const prevCheckIn = existingCheckedInByEmail?.get(email);
    teammateEntries.push({
      role: "member",
      fullName: item.fullName.trim(),
      ...(enrollmentNumber ? { enrollmentNumber } : {}),
      email,
      phone: item.phone,
      ...(item.college?.trim() ? { college: item.college.trim() } : {}),
      ...(resolvedTeammateBranch ? { branch: resolvedTeammateBranch } : {}),
      ...(item.year != null ? { year: item.year } : {}),
      checkedIn: prevCheckIn?.checkedIn ?? false,
      ...(prevCheckIn?.checkedInAt
        ? { checkedInAt: prevCheckIn.checkedInAt }
        : {}),
    });
  }

  const allTeamEmails = [leaderEmail, ...Array.from(seenEmails)];
  const allEnrollments = [
    ...(leaderEnrollment ? [leaderEnrollment] : []),
    ...Array.from(seenEnrollments),
  ];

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

  const conflictingEmailTeam = await HackathonTeamModel.findOne({
    hackathonId: hackathon._id,
    status: { $ne: "disqualified" },
    ...(excludeTeamId ? { _id: { $ne: excludeTeamId } } : {}),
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
      `Email ${dupEmail} is already registered on another team in this hackathon`,
    );
  }

  const conflictingEnrollmentTeam =
    allEnrollments.length > 0
      ? await HackathonTeamModel.findOne({
          hackathonId: hackathon._id,
          status: { $ne: "disqualified" },
          ...(excludeTeamId ? { _id: { $ne: excludeTeamId } } : {}),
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
      `Enrollment number ${dupEnrollment} is already registered on another team in this hackathon`,
    );
  }

  const unifiedRoster = [leaderEntry, ...teammateEntries];
  return {
    roster: unifiedRoster,
    memberEmails: allTeamEmails,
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
    if (hackathon.eligibility === "members_only" && actorRole !== "member") {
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
      status: { $ne: "disqualified" },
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
      requireEnrollment: isEnrollmentRequired(hackathon.eligibility),
    });

    const { roster, memberEmails, memberEnrollmentNumbers, memberCount } =
      await buildAndValidateUnifiedRoster({
        session,
        hackathon,
        leaderDetails,
        rawTeammates: input.roster ?? [],
        enforceMinSize: false,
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
    if (hackathon.eligibility === "members_only" && actorRole !== "member") {
      throw forbidden("Only IoT Club members can register for this event.");
    }
    if (team.createdBy.toString() !== actorId) {
      throw forbidden("Only the team leader can edit team details");
    }
    if (team.status === "disqualified") {
      throw forbidden("Disqualified teams cannot be edited");
    }
    if (team.paymentStatus === "confirmed") {
      throw forbidden("Team details cannot be edited after payment is confirmed.");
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
          ...(r.branch ? { branch: r.branch } : {}),
          ...(r.year != null ? { year: r.year } : {}),
        }));

      const leaderDetails = input.leader
        ? await verifyAndBackfillLeaderProfile({
            session,
            leaderUser,
            leaderInput: input.leader,
            requireEnrollment: isEnrollmentRequired(hackathon.eligibility),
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
        memberEnrollmentNumbers,
        memberCount,
      } = await buildAndValidateUnifiedRoster({
        session,
        hackathon,
        leaderDetails,
        rawTeammates: input.roster ?? existingTeammates,
        enforceMinSize: team.status === "registered",
        excludeTeamId: team._id,
        existingCheckedInByEmail: existingCheckIns,
      });
      team.set("roster", roster);
      team.memberEmails = memberEmails;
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
  if (hackathon.eligibility === "members_only" && actorRole !== "member") {
    throw forbidden("Only IoT Club members can register for this event.");
  }
  if (hackathon.allowedDepartments.length > 0) {
    let teammateIndex = 0;
    for (const member of team.roster) {
      const label =
        member.role === "leader"
          ? "Team Leader"
          : `Teammate #${++teammateIndex}`;
      if (
        !resolveAllowedDepartment(member.branch, hackathon.allowedDepartments)
      ) {
        throw badRequest(
          formatDepartmentRestrictionError(hackathon.allowedDepartments, label),
        );
      }
    }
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
