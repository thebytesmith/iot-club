import mongoose from "mongoose";
import {
  formatDisplayText,
  type HackathonTeamDto,
  type HackathonTeamRosterEntryDto,
  type UserRole,
} from "@iot-club/shared";
import {
  HackathonSubmissionModel,
  HackathonTeamMemberModel,
  type IHackathon,
  type IHackathonTeam,
} from "../../db/models/hackathon.model.js";
import { UserModel } from "../../db/models/user.model.js";

/**
 * Maps HackathonTeam documents into HackathonTeamDto objects, supporting both
 * embedded leader-only `roster` entries and legacy `HackathonTeamMember` docs.
 */
export async function buildHackathonTeamDtos(
  teams: IHackathonTeam[],
  options?: {
    actor?: { userId: string; role: UserRole } | undefined;
    includePrivateForAll?: boolean | undefined;
    hackathonMap?: Map<string, IHackathon> | undefined;
  },
): Promise<HackathonTeamDto[]> {
  if (teams.length === 0) return [];

  const teamIds = teams.map((t) => t._id);
  const [legacyMembers, finalSubmissions] = await Promise.all([
    HackathonTeamMemberModel.find({
      teamId: { $in: teamIds },
    }),
    HackathonSubmissionModel.find({
      teamId: { $in: teamIds },
      isDraft: false,
    })
      .select("teamId")
      .lean(),
  ]);
  const submittedTeamIds = new Set(
    finalSubmissions.map((s) => s.teamId.toString()),
  );

  const userIdSet = new Set<string>();
  for (const t of teams) {
    userIdSet.add(t.createdBy.toString());
  }
  for (const m of legacyMembers) {
    userIdSet.add(m.userId.toString());
  }
  const userIds = Array.from(userIdSet).map(
    (id) => new mongoose.Types.ObjectId(id),
  );
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select("_id fullName email enrollmentNumber department yearOfStudy")
    .lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  const legacyByTeam = new Map<string, HackathonTeamDto["members"]>();
  for (const m of legacyMembers) {
    const tid = m.teamId.toString();
    const list = legacyByTeam.get(tid) ?? [];
    const u = userMap.get(m.userId.toString());
    list.push({
      id: m._id.toString(),
      userId: m.userId.toString(),
      role: m.role,
      status: m.status,
      checkedIn: m.checkedIn,
      ...(m.checkedInAt ? { checkedInAt: m.checkedInAt.toISOString() } : {}),
      ...(u
        ? {
            user: {
              id: u._id.toString(),
              fullName: u.fullName,
              email: u.email,
            },
          }
        : {}),
    });
    legacyByTeam.set(tid, list);
  }

  const isStaff =
    options?.actor?.role === "core" || options?.actor?.role === "admin";

  return teams.map((t) => {
    const tid = t._id.toString();
    const members = legacyByTeam.get(tid) ?? [];
    const isTeamMember = Boolean(
      options?.actor &&
        (t.createdBy.toString() === options.actor.userId ||
          members.some(
            (m) => m.userId === options.actor?.userId && m.status === "active",
          )),
    );
    const includePrivate =
      (options?.includePrivateForAll ?? false) || isStaff || isTeamMember;

    const leaderUser = userMap.get(t.createdBy.toString());
    const legacyLeader = members.find(
      (m) => m.role === "leader" && m.status === "active",
    );
    const leaderCheckedIn = t.leaderCheckedIn ?? legacyLeader?.checkedIn ?? false;
    const leaderCheckedInAt = t.leaderCheckedInAt
      ? t.leaderCheckedInAt.toISOString()
      : legacyLeader?.checkedInAt;

    const hasUnifiedLeader =
      Array.isArray(t.roster) && t.roster.some((r) => r.role === "leader");

    const roster: HackathonTeamRosterEntryDto[] = [];

    const hack = options?.hackathonMap?.get(t.hackathonId.toString());
    const allowedColleges = hack?.allowedColleges;
    const allowedDepartments = hack?.allowedDepartments;

    if (!hasUnifiedLeader) {
      roster.push({
        id: legacyLeader?.id ?? t.createdBy.toString(),
        role: "leader",
        fullName: formatDisplayText(leaderUser?.fullName ?? "Team Leader"),
        ...(includePrivate && leaderUser?.enrollmentNumber
          ? { enrollmentNumber: leaderUser.enrollmentNumber }
          : {}),
        ...(includePrivate && leaderUser?.email
          ? { email: leaderUser.email }
          : {}),
        ...(includePrivate && leaderUser?.department
          ? {
              department: formatDisplayText(
                leaderUser.department,
                allowedDepartments,
              ),
            }
          : {}),
        ...(includePrivate && leaderUser?.yearOfStudy != null
          ? { year: leaderUser.yearOfStudy }
          : {}),
        checkedIn: leaderCheckedIn,
        ...(leaderCheckedInAt ? { checkedInAt: leaderCheckedInAt } : {}),
      });
    }

    if (Array.isArray(t.roster) && t.roster.length > 0) {
      for (const r of t.roster) {
        roster.push({
          id: r._id.toString(),
          role: r.role,
          fullName: formatDisplayText(r.fullName),
          ...(includePrivate && r.enrollmentNumber
            ? { enrollmentNumber: r.enrollmentNumber }
            : {}),
          ...(includePrivate ? { email: r.email } : {}),
          ...(includePrivate ? { phone: r.phone } : {}),
          ...(includePrivate && r.college
            ? { college: formatDisplayText(r.college, allowedColleges) }
            : {}),
          ...(includePrivate && r.department
            ? { department: formatDisplayText(r.department, allowedDepartments) }
            : {}),
          ...(includePrivate && r.branch
            ? { branch: formatDisplayText(r.branch) }
            : {}),
          ...(includePrivate && r.year != null ? { year: r.year } : {}),
          checkedIn: r.checkedIn,
          ...(r.checkedInAt ? { checkedInAt: r.checkedInAt.toISOString() } : {}),
        });
      }
    } else {
      for (const m of members) {
        if (m.role === "leader" || m.status !== "active") continue;
        const u = userMap.get(m.userId);
        roster.push({
          id: m.id,
          role: "member",
          fullName: formatDisplayText(u?.fullName ?? m.userId),
          ...(includePrivate && u?.enrollmentNumber
            ? { enrollmentNumber: u.enrollmentNumber }
            : {}),
          ...(includePrivate && u?.email ? { email: u.email } : {}),
          ...(includePrivate && u?.department
            ? { department: formatDisplayText(u.department, allowedDepartments) }
            : {}),
          ...(includePrivate && u?.yearOfStudy != null
            ? { year: u.yearOfStudy }
            : {}),
          checkedIn: Boolean(m.checkedIn),
          ...(m.checkedInAt ? { checkedInAt: m.checkedInAt } : {}),
          isLegacyAccountMember: true,
        });
      }
    }

    const sanitizedMembers = includePrivate
      ? members
      : members.map((m) => ({
          ...m,
          ...(m.user ? { user: { ...m.user, email: "" } } : {}),
        }));

    return {
      id: tid,
      hackathonId: t.hackathonId.toString(),
      ...(hack
        ? {
            hackathonTitle: hack.title,
            hackathonSlug: hack.slug,
            hackathonStatus: hack.status,
            registrationClosesAt: hack.registrationClosesAt.toISOString(),
            submissionDeadline: hack.submissionDeadline.toISOString(),
            hasSubmitted: submittedTeamIds.has(tid),
            requiresPayment: hack.requiresPayment,
            ...(hack.feeAmount != null ? { feeAmount: hack.feeAmount } : {}),
          }
        : {}),
      name: t.name,
      track: t.track,
      ...(t.projectType ? { projectType: t.projectType } : {}),
      needsPowerSocket: includePrivate ? t.needsPowerSocket : false,
      status: t.status,
      createdBy: t.createdBy.toString(),
      ...(leaderUser
        ? {
            leader: {
              id: leaderUser._id.toString(),
              fullName: leaderUser.fullName,
              ...(includePrivate ? { email: leaderUser.email } : {}),
              ...(includePrivate && leaderUser.enrollmentNumber
                ? { enrollmentNumber: leaderUser.enrollmentNumber }
                : {}),
            },
          }
        : {}),
      memberCount: Math.max(t.memberCount, roster.length),
      ...(includePrivate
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
      roster,
      members: sanitizedMembers,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    };
  });
}
