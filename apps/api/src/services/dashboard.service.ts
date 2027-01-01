import mongoose from "mongoose";
import type {
  MemberDashboardAnnouncementDto,
  MemberDashboardDto,
  MemberDashboardEventItemDto,
  MemberDashboardLeaderboardRowDto,
  MemberDashboardOpenHackathonDto,
  MemberDashboardTeamSummaryDto,
} from "@iot-club/shared";
import {
  AnnouncementModel,
  NotificationModel,
} from "../db/models/communications.model.js";
import { EventRegistrationModel } from "../db/models/event-registration.model.js";
import { EventModel } from "../db/models/event.model.js";
import {
  HackathonModel,
  HackathonTeamModel,
} from "../db/models/hackathon.model.js";
import {
  ProjectMembershipModel,
  ProjectModel,
} from "../db/models/project.model.js";
import { getMyAttendanceSummary } from "./attendance.service.js";
import { getLeaderboard, getMyPoints } from "./points.service.js";

function toPreviewSnippet(body: string, maxLen = 110): string {
  const normalized = body.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export async function getMemberDashboard(
  userId: string,
): Promise<MemberDashboardDto> {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const now = new Date();

  const [
    leaderboard,
    myPoints,
    attendanceSummary,
    createdProjectIds,
    memberProjectIds,
    unreadAnnouncementsCount,
    recentAnnouncements,
    myTeamsRaw,
    activeHackathonsRaw,
    myRegistrationsRaw,
    upcomingOpenEventsRaw,
  ] = await Promise.all([
    getLeaderboard({ range: "all_time", limit: 500 }),
    getMyPoints(userId),
    getMyAttendanceSummary(userId),
    ProjectModel.find({
      createdBy: userObjectId,
      status: { $ne: "archived" },
    }).distinct("_id"),
    ProjectMembershipModel.find({
      userId: userObjectId,
      status: "active",
    }).distinct("projectId"),
    NotificationModel.countDocuments({
      userId: userObjectId,
      type: "announcement",
      $or: [{ readAt: { $exists: false } }, { readAt: null }],
    }),
    AnnouncementModel.find({
      publishAt: { $lte: now },
      $or: [
        { expiresAt: { $exists: false } },
        { expiresAt: null },
        { expiresAt: { $gt: now } },
      ],
      targetRole: { $in: ["all", "member"] },
    })
      .sort({ isPinned: -1, publishAt: -1 })
      .limit(3)
      .select("_id title body isPinned publishAt createdAt")
      .lean(),
    HackathonTeamModel.find({
      $or: [
        { createdBy: userObjectId },
        { members: { $elemMatch: { userId: userObjectId, status: "active" } } },
      ],
      status: { $ne: "cancelled" },
    })
      .select(
        "_id hackathonId name status paymentStatus track projectType memberCount createdAt",
      )
      .sort({ createdAt: -1 })
      .lean(),
    HackathonModel.find({
      status: {
        $in: ["upcoming", "registration_open", "in_progress", "judging"],
      },
    })
      .select(
        "_id title slug status minTeamSize maxTeamSize registrationClosesAt submissionDeadline requiresPayment feeAmount",
      )
      .sort({ startsAt: 1 })
      .lean(),
    EventRegistrationModel.find({
      userId: userObjectId,
      status: { $in: ["confirmed", "waitlisted"] },
    })
      .select("_id eventId status paymentStatus")
      .lean(),
    EventModel.find({
      status: "published",
      endsAt: { $gt: now },
    })
      .select("_id title slug startsAt endsAt mode venue")
      .sort({ startsAt: 1 })
      .limit(10)
      .lean(),
  ]);

  // Deduplicate projects owned or joined
  const projectIdSet = new Set<string>([
    ...createdProjectIds.map((id) => id.toString()),
    ...memberProjectIds.map((id) => id.toString()),
  ]);

  // Leaderboard & rank
  const userLeaderboardEntry = leaderboard.entries.find(
    (e) => e.userId === userId,
  );
  const points = userLeaderboardEntry
    ? userLeaderboardEntry.totalPoints
    : myPoints.totalPoints;
  const rank = userLeaderboardEntry ? userLeaderboardEntry.rank : null;

  const top3: MemberDashboardLeaderboardRowDto[] = leaderboard.entries
    .slice(0, 3)
    .map((e) => ({
      rank: e.rank,
      userId: e.userId,
      fullName: e.fullName,
      totalPoints: e.totalPoints,
      isCurrentUser: e.userId === userId,
    }));

  const currentUserEntry: MemberDashboardLeaderboardRowDto | null =
    userLeaderboardEntry && userLeaderboardEntry.rank > 3
      ? {
          rank: userLeaderboardEntry.rank,
          userId: userLeaderboardEntry.userId,
          fullName: userLeaderboardEntry.fullName,
          totalPoints: userLeaderboardEntry.totalPoints,
          isCurrentUser: true,
        }
      : null;

  // Map announcement read states
  const annKeys = recentAnnouncements.map(
    (a) => `ann:${a._id.toString()}:${userId}`,
  );
  const annNotifications =
    annKeys.length === 0
      ? []
      : await NotificationModel.find({
          userId: userObjectId,
          idempotencyKey: { $in: annKeys },
        })
          .select("idempotencyKey readAt")
          .lean();
  const annReadMap = new Map(
    annNotifications.map((n) => [n.idempotencyKey, Boolean(n.readAt)]),
  );

  const latestAnnouncements: MemberDashboardAnnouncementDto[] =
    recentAnnouncements.map((a) => {
      const key = `ann:${a._id.toString()}:${userId}`;
      const hasNotification = annReadMap.has(key);
      return {
        id: a._id.toString(),
        title: a.title,
        preview: toPreviewSnippet(a.body),
        createdAt: a.publishAt.toISOString(),
        isPinned: a.isPinned,
        isRead: hasNotification ? Boolean(annReadMap.get(key)) : true,
      };
    });

  // Hackathons & teams
  const hackathonMap = new Map(
    activeHackathonsRaw.map((h) => [h._id.toString(), h]),
  );

  // Fetch any hackathons referenced by myTeams that weren't in activeHackathonsRaw
  const missingHackIds = myTeamsRaw
    .map((t) => t.hackathonId.toString())
    .filter((hid) => !hackathonMap.has(hid));
  if (missingHackIds.length > 0) {
    const extraHacks = await HackathonModel.find({
      _id: {
        $in: missingHackIds.map((hid) => new mongoose.Types.ObjectId(hid)),
      },
    })
      .select(
        "_id title slug status minTeamSize maxTeamSize registrationClosesAt submissionDeadline requiresPayment feeAmount",
      )
      .lean();
    for (const h of extraHacks) {
      hackathonMap.set(h._id.toString(), h);
    }
  }

  const myTeams: MemberDashboardTeamSummaryDto[] = [];
  const myTeamHackathonIds = new Set<string>();
  for (const t of myTeamsRaw) {
    const hid = t.hackathonId.toString();
    const hack = hackathonMap.get(hid);
    if (!hack || hack.status === "cancelled" || hack.status === "archived") {
      continue;
    }
    myTeamHackathonIds.add(hid);
    myTeams.push({
      teamId: t._id.toString(),
      hackathonId: hid,
      hackathonTitle: hack.title,
      hackathonSlug: hack.slug,
      hackathonStatus: hack.status,
      teamName: t.name,
      status: t.status,
      paymentStatus: t.paymentStatus,
      requiresPayment: hack.requiresPayment,
      track: t.track,
      ...(t.projectType ? { projectType: t.projectType } : {}),
      memberCount: t.memberCount,
      registrationClosesAt: hack.registrationClosesAt.toISOString(),
      submissionDeadline: hack.submissionDeadline.toISOString(),
    });
  }

  const openHackathons: MemberDashboardOpenHackathonDto[] = activeHackathonsRaw
    .filter(
      (h) =>
        h.status === "registration_open" &&
        !myTeamHackathonIds.has(h._id.toString()) &&
        h.registrationClosesAt.getTime() > now.getTime(),
    )
    .map((h) => ({
      id: h._id.toString(),
      title: h.title,
      slug: h.slug,
      status: h.status,
      minTeamSize: h.minTeamSize,
      maxTeamSize: h.maxTeamSize,
      registrationClosesAt: h.registrationClosesAt.toISOString(),
      submissionDeadline: h.submissionDeadline.toISOString(),
      requiresPayment: h.requiresPayment,
      ...(h.feeAmount != null ? { feeAmount: h.feeAmount } : {}),
    }));

  // Upcoming events (registered + open suggestions)
  const upcomingEventMap = new Map(
    upcomingOpenEventsRaw.map((e) => [e._id.toString(), e]),
  );
  const missingRegEventIds = myRegistrationsRaw
    .map((r) => r.eventId.toString())
    .filter((eid) => !upcomingEventMap.has(eid));
  if (missingRegEventIds.length > 0) {
    const extraEvents = await EventModel.find({
      _id: {
        $in: missingRegEventIds.map((eid) => new mongoose.Types.ObjectId(eid)),
      },
      status: "published",
      endsAt: { $gt: now },
    })
      .select("_id title slug startsAt endsAt mode venue")
      .lean();
    for (const ev of extraEvents) {
      upcomingEventMap.set(ev._id.toString(), ev);
    }
  }

  const registeredEventIds = new Set<string>();
  const registered: MemberDashboardEventItemDto[] = [];
  for (const reg of myRegistrationsRaw) {
    const eid = reg.eventId.toString();
    const ev = upcomingEventMap.get(eid);
    if (!ev) continue;
    registeredEventIds.add(eid);
    registered.push({
      id: eid,
      title: ev.title,
      slug: ev.slug,
      startsAt: ev.startsAt.toISOString(),
      endsAt: ev.endsAt.toISOString(),
      venueOrMode: ev.venue || ev.mode,
      registrationId: reg._id.toString(),
      registrationStatus: reg.status as "confirmed" | "waitlisted",
      paymentStatus: reg.paymentStatus,
    });
  }
  registered.sort(
    (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
  );

  const openSuggestions: MemberDashboardEventItemDto[] =
    registered.length === 0
      ? upcomingOpenEventsRaw
          .filter(
            (e) =>
              !registeredEventIds.has(e._id.toString()) &&
              e.startsAt.getTime() > now.getTime(),
          )
          .slice(0, 3)
          .map((e) => ({
            id: e._id.toString(),
            title: e.title,
            slug: e.slug,
            startsAt: e.startsAt.toISOString(),
            endsAt: e.endsAt.toISOString(),
            venueOrMode: e.venue || e.mode,
          }))
      : [];

  return {
    kpis: {
      points,
      rank,
      attendance: {
        attendedCount: attendanceSummary.presentCount,
        totalSessions: attendanceSummary.completedRegistrationsCount,
        percentage: attendanceSummary.attendancePercentage,
      },
      projectsCount: projectIdSet.size,
      unreadAnnouncementsCount,
    },
    hackathons: {
      myTeams,
      openHackathons,
    },
    upcomingEvents: {
      registered,
      openSuggestions,
    },
    latestAnnouncements,
    miniLeaderboard: {
      top3,
      currentUserEntry,
    },
  };
}
