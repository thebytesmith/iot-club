import mongoose from "mongoose";
import {
  formatDateTime,
  type HackathonPaymentsQueueDto,
  type HackathonTeamDto,
  type UserRole,
} from "@iot-club/shared";
import {
  HackathonModel,
  HackathonTeamMemberModel,
  HackathonTeamModel,
  type IHackathonTeam,
} from "../../db/models/hackathon.model.js";
import { UserModel } from "../../db/models/user.model.js";
import { buildCsv } from "../../lib/csv.js";
import { forbidden, notFound } from "../../lib/errors.js";

export async function buildHackathonTeamDtos(
  teams: IHackathonTeam[],
): Promise<HackathonTeamDto[]> {
  if (teams.length === 0) return [];
  const teamIds = teams.map((t) => t._id);
  const members = await HackathonTeamMemberModel.find({
    teamId: { $in: teamIds },
  });

  const userIds = Array.from(
    new Set(members.map((m) => m.userId.toString())),
  ).map((id) => new mongoose.Types.ObjectId(id));
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select("_id fullName email")
    .lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  const membersByTeam = new Map<string, HackathonTeamDto["members"]>();
  for (const m of members) {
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
        ? {
            user: {
              id: u._id.toString(),
              fullName: u.fullName,
              email: u.email,
            },
          }
        : {}),
    });
    membersByTeam.set(tid, list);
  }

  return teams.map((t) => ({
    id: t._id.toString(),
    hackathonId: t.hackathonId.toString(),
    name: t.name,
    track: t.track,
    ...(t.projectType ? { projectType: t.projectType } : {}),
    needsPowerSocket: t.needsPowerSocket,
    status: t.status,
    createdBy: t.createdBy.toString(),
    memberCount: t.memberCount,
    ...(t.utrNumber ? { utrNumber: t.utrNumber } : {}),
    ...(t.paymentScreenshot?.url
      ? { paymentScreenshotUrl: t.paymentScreenshot.url }
      : {}),
    paymentStatus: t.paymentStatus,
    ...(t.rejectionReason ? { rejectionReason: t.rejectionReason } : {}),
    ...(t.adminNote ? { adminNote: t.adminNote } : {}),
    ...(t.verifiedAt ? { verifiedAt: t.verifiedAt.toISOString() } : {}),
    ...(t.verifiedBy ? { verifiedBy: t.verifiedBy.toString() } : {}),
    statusEmailsSent: t.statusEmailsSent,
    ...(t.confirmationEmailSentAt
      ? { confirmationEmailSentAt: t.confirmationEmailSentAt.toISOString() }
      : {}),
    members: membersByTeam.get(t._id.toString()) ?? [],
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  }));
}

async function getFilteredHackathonPaymentTeams(
  hackathonId: string,
  filters: {
    status?:
      | "all"
      | "awaiting_screenshot"
      | "pending_verification"
      | "confirmed"
      | "rejected"
      | "flagged_hold"
      | undefined;
    q?: string | undefined;
  },
): Promise<{ items: HackathonTeamDto[]; duplicateUtrs: string[] }> {
  const paidTeams = await HackathonTeamModel.find({
    hackathonId: new mongoose.Types.ObjectId(hackathonId),
    paymentStatus: { $ne: "not_required" },
  }).sort({ createdAt: 1 });

  const utrCounts = new Map<string, number>();
  for (const team of paidTeams) {
    if (team.utrNumber) {
      utrCounts.set(team.utrNumber, (utrCounts.get(team.utrNumber) ?? 0) + 1);
    }
  }
  const duplicateUtrs = Array.from(utrCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([utr]) => utr);

  const dtos = await buildHackathonTeamDtos(paidTeams);
  const statusFilter = filters.status ?? "all";
  const q = filters.q?.trim().toLowerCase() ?? "";

  const filtered = dtos.filter((team) => {
    if (statusFilter !== "all" && team.paymentStatus !== statusFilter) {
      return false;
    }
    if (!q) return true;
    const leader =
      team.members.find((m) => m.role === "leader") ?? team.members[0];
    return (
      team.name.toLowerCase().includes(q) ||
      (team.utrNumber ?? "").toLowerCase().includes(q) ||
      (leader?.user?.fullName ?? "").toLowerCase().includes(q) ||
      (leader?.user?.email ?? "").toLowerCase().includes(q)
    );
  });

  filtered.sort((a, b) => {
    if (
      a.paymentStatus === "pending_verification" &&
      b.paymentStatus !== "pending_verification"
    ) {
      return -1;
    }
    if (
      a.paymentStatus !== "pending_verification" &&
      b.paymentStatus === "pending_verification"
    ) {
      return 1;
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  return { items: filtered, duplicateUtrs };
}

export async function listHackathonPaymentQueue(
  actorRole: UserRole,
  hackathonId: string,
  query: {
    status?:
      | "all"
      | "awaiting_screenshot"
      | "pending_verification"
      | "confirmed"
      | "rejected"
      | "flagged_hold"
      | undefined;
    q?: string | undefined;
    page?: number | undefined;
    limit?: number | undefined;
  },
): Promise<HackathonPaymentsQueueDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can view hackathon payments");
  }
  const hackathonExists = await HackathonModel.exists({ _id: hackathonId });
  if (!hackathonExists) {
    throw notFound("Hackathon not found");
  }

  const { items, duplicateUtrs } = await getFilteredHackathonPaymentTeams(
    hackathonId,
    query,
  );
  const limit = Math.min(25, Math.max(1, query.limit ?? 20));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(1, query.page ?? 1), totalPages);
  const paged = items.slice((page - 1) * limit, page * limit);

  return {
    items: paged,
    total,
    page,
    limit,
    totalPages,
    duplicateUtrs,
  };
}

export async function exportHackathonPaymentsCsv(
  actorRole: UserRole,
  hackathonId: string,
  filters: {
    status?:
      | "all"
      | "awaiting_screenshot"
      | "pending_verification"
      | "confirmed"
      | "rejected"
      | "flagged_hold"
      | undefined;
    q?: string | undefined;
  },
): Promise<string> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can export hackathon payments");
  }
  const hackathonExists = await HackathonModel.exists({ _id: hackathonId });
  if (!hackathonExists) {
    throw notFound("Hackathon not found");
  }

  const { items } = await getFilteredHackathonPaymentTeams(hackathonId, filters);
  const headers = [
    "Team Name",
    "Track",
    "Leader Name",
    "Leader Email",
    "Member Count",
    "UPI Reference Number",
    "Payment Status",
    "Rejection Reason",
    "Admin Note",
    "Verified At",
    "Submitted At",
  ] as const;

  const rows = items.map((team) => {
    const leader =
      team.members.find((m) => m.role === "leader") ?? team.members[0];
    return [
      team.name,
      team.track,
      leader?.user?.fullName ?? "",
      leader?.user?.email ?? "",
      team.memberCount,
      team.utrNumber ?? "",
      team.paymentStatus ?? "",
      team.rejectionReason ?? "",
      team.adminNote ?? "",
      team.verifiedAt
        ? formatDateTime(team.verifiedAt, { timeZone: "Asia/Kolkata" })
        : "",
      formatDateTime(team.createdAt, { timeZone: "Asia/Kolkata" }),
    ];
  });

  return buildCsv(headers, rows);
}
