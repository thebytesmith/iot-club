import type { MemberDashboardDto } from "@iot-club/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AnnouncementModel } from "../src/db/models/communications.model.js";
import { EventModel } from "../src/db/models/event.model.js";
import { EventRegistrationModel } from "../src/db/models/event-registration.model.js";
import {
  HackathonModel,
  HackathonTeamModel,
} from "../src/db/models/hackathon.model.js";
import { PointTransactionModel } from "../src/db/models/point-transaction.model.js";
import { ProjectModel } from "../src/db/models/project.model.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("GET /api/v1/dashboard/member", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  beforeEach(async () => {
    await clearTestDatabase(ctx);
  });

  afterAll(async () => {
    await destroyTestContext(ctx);
  });

  it("enforces member role and aggregates KPIs, teams, upcoming events, announcements, and mini leaderboard", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin User",
      email: "admin-md@iot.test",
      enrollmentNumber: "24ADMIN01",
      role: "admin",
    });
    const participant = await createUserAndLogin(ctx.app, {
      fullName: "Pass User",
      email: "pass-md@iot.test",
      role: "participant",
    });
    const m1 = await createUserAndLogin(ctx.app, {
      fullName: "Rank One",
      email: "m1-md@iot.test",
      enrollmentNumber: "24MEM01",
      role: "member",
    });
    const m2 = await createUserAndLogin(ctx.app, {
      fullName: "Rank Two",
      email: "m2-md@iot.test",
      enrollmentNumber: "24MEM02",
      role: "member",
    });
    const m3 = await createUserAndLogin(ctx.app, {
      fullName: "Rank Three",
      email: "m3-md@iot.test",
      enrollmentNumber: "24MEM03",
      role: "member",
    });
    const me = await createUserAndLogin(ctx.app, {
      fullName: "Aarav Member",
      email: "me-md@iot.test",
      enrollmentNumber: "24MEM04",
      role: "member",
    });

    // Reject unauthenticated, participant, and admin
    const unauth = await request(ctx.app).get("/api/v1/dashboard/member");
    expect(unauth.status).toBe(401);

    const partRes = await request(ctx.app)
      .get("/api/v1/dashboard/member")
      .set("Authorization", `Bearer ${participant.accessToken}`);
    expect(partRes.status).toBe(403);

    const adminRes = await request(ctx.app)
      .get("/api/v1/dashboard/member")
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(adminRes.status).toBe(403);

    // Seed points so me is rank 4 (outside top 3)
    await PointTransactionModel.create([
      {
        userId: m1.userId,
        delta: 100,
        sourceType: "manual_adjustment",
        idempotencyKey: "k1",
        reason: "Top",
        awardedBy: admin.userId,
      },
      {
        userId: m2.userId,
        delta: 80,
        sourceType: "manual_adjustment",
        idempotencyKey: "k2",
        reason: "Second",
        awardedBy: admin.userId,
      },
      {
        userId: m3.userId,
        delta: 60,
        sourceType: "manual_adjustment",
        idempotencyKey: "k3",
        reason: "Third",
        awardedBy: admin.userId,
      },
      {
        userId: me.userId,
        delta: 40,
        sourceType: "manual_adjustment",
        idempotencyKey: "k4",
        reason: "Fourth",
        awardedBy: admin.userId,
      },
    ]);

    // Seed project
    await ProjectModel.create({
      title: "Smart Grid",
      slug: "smart-grid",
      summary: "IoT energy meter",
      description: "Detailed description",
      status: "active",
      createdBy: me.userId,
    });

    // Seed announcement
    await AnnouncementModel.create({
      title: "Lab Open Saturday",
      body: "Bring your kits to the lab.",
      targetRole: "member",
      isPinned: true,
      createdBy: admin.userId,
    });

    // Seed hackathons (one joined, one open)
    const now = Date.now();
    const hackJoined = await HackathonModel.create({
      title: "Hack Joined",
      slug: "hack-joined",
      description: "Desc",
      venue: "IoT Lab",
      status: "registration_open",
      startsAt: new Date(now + 5 * 86_400_000),
      endsAt: new Date(now + 6 * 86_400_000),
      registrationOpensAt: new Date(now - 86_400_000),
      registrationClosesAt: new Date(now + 3 * 86_400_000),
      submissionDeadline: new Date(now + 6 * 86_400_000),
      minTeamSize: 1,
      maxTeamSize: 4,
      eligibility: "open",
      tracks: ["IoT"],
      requiresPayment: false,
      createdBy: admin.userId,
    });
    const hackOpen = await HackathonModel.create({
      title: "Hack Open",
      slug: "hack-open",
      description: "Desc",
      venue: "Auditorium",
      status: "registration_open",
      startsAt: new Date(now + 10 * 86_400_000),
      endsAt: new Date(now + 11 * 86_400_000),
      registrationOpensAt: new Date(now - 86_400_000),
      registrationClosesAt: new Date(now + 8 * 86_400_000),
      submissionDeadline: new Date(now + 11 * 86_400_000),
      minTeamSize: 1,
      maxTeamSize: 4,
      eligibility: "open",
      tracks: ["AI"],
      requiresPayment: false,
      createdBy: admin.userId,
    });

    await HackathonTeamModel.create({
      hackathonId: hackJoined._id,
      name: "Volt Squad",
      track: "IoT",
      status: "forming",
      createdBy: me.userId,
      memberCount: 2,
      members: [
        { userId: me.userId, role: "leader", status: "active" },
      ],
    });

    // Seed events: 1 completed (must be excluded), 1 upcoming registered
    const pastEvent = await EventModel.create({
      title: "Past Workshop",
      slug: "past-workshop",
      description: "Done",
      type: "workshop",
      mode: "in_person",
      venue: "Lab",
      status: "completed",
      startsAt: new Date(now - 5 * 86_400_000),
      endsAt: new Date(now - 4 * 86_400_000),
      registrationOpensAt: new Date(now - 10 * 86_400_000),
      registrationClosesAt: new Date(now - 6 * 86_400_000),
      createdBy: admin.userId,
    });
    const upcomingEvent = await EventModel.create({
      title: "PCB Design Session",
      slug: "pcb-design-session",
      description: "Upcoming",
      type: "workshop",
      mode: "in_person",
      venue: "Room 101",
      status: "published",
      startsAt: new Date(now + 2 * 86_400_000),
      endsAt: new Date(now + 2 * 86_400_000 + 7200_000),
      registrationOpensAt: new Date(now - 86_400_000),
      registrationClosesAt: new Date(now + 86_400_000),
      createdBy: admin.userId,
    });

    await EventRegistrationModel.create([
      {
        eventId: pastEvent._id,
        userId: me.userId,
        status: "confirmed",
        paymentStatus: "not_required",
      },
      {
        eventId: upcomingEvent._id,
        userId: me.userId,
        status: "confirmed",
        paymentStatus: "not_required",
      },
    ]);

    const res = await request(ctx.app)
      .get("/api/v1/dashboard/member")
      .set("Authorization", `Bearer ${me.accessToken}`);

    expect(res.status).toBe(200);
    const { data } = res.body as { data: MemberDashboardDto };
    expect(data.kpis.points).toBe(40);
    expect(data.kpis.rank).toBe(4);
    expect(data.kpis.projectsCount).toBe(1);
    expect(data.hackathons.myTeams).toHaveLength(1);
    expect(data.hackathons.myTeams[0]?.teamName).toBe("Volt Squad");
    expect(data.hackathons.openHackathons).toHaveLength(1);
    expect(data.hackathons.openHackathons[0]?.id).toBe(hackOpen._id.toString());
    expect(data.upcomingEvents.registered).toHaveLength(1);
    expect(data.upcomingEvents.registered[0]?.title).toBe("PCB Design Session");
    expect(data.latestAnnouncements).toHaveLength(1);
    expect(data.latestAnnouncements[0]?.title).toBe("Lab Open Saturday");
    expect(data.miniLeaderboard.top3).toHaveLength(3);
    expect(data.miniLeaderboard.currentUserEntry?.rank).toBe(4);
    expect(data.miniLeaderboard.currentUserEntry?.isCurrentUser).toBe(true);
  });
});
