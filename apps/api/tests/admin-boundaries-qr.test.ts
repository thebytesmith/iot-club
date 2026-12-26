import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PointTransactionModel } from "../src/db/models/point-transaction.model.js";
import { UserModel } from "../src/db/models/user.model.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Admin Role Boundaries & Event QR Check-In RBAC", () => {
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

  it("blocks core and admin from personal event activity and participation", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      role: "admin",
      email: "admin-boundary@iot.edu",
      fullName: "Club Admin",
    });
    const core = await createUserAndLogin(ctx.app, {
      role: "core",
      email: "core-boundary@iot.edu",
      fullName: "Core Staff",
    });

    const now = Date.now();
    const evRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        title: "Admin Boundary Workshop",
        description: "Testing admin restrictions on member participation.",
        type: "workshop",
        mode: "in_person",
        venue: "IoT Lab",
        startsAt: new Date(now + 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 3 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 30 * 60 * 1000).toISOString(),
      });
    expect(evRes.status).toBe(201);
    const eventId = (evRes.body as { data: { id: string } }).data.id;

    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "published" });

    // Admin cannot register for an event or request a QR ticket
    const regRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(regRes.status).toBe(403);
    const coreRegRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreRegRes.status).toBe(403);

    const participateRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/participate`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({});
    expect(participateRes.status).toBe(403);
    const coreParticipateRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/participate`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({});
    expect(coreParticipateRes.status).toBe(403);

    const ticketRes = await request(ctx.app)
      .get(`/api/v1/events/${eventId}/qr-ticket`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(ticketRes.status).toBe(403);

    const cancelRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/cancel`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({});
    expect(cancelRes.status).toBe(403);

    const myRegsRes = await request(ctx.app)
      .get("/api/v1/registrations/me")
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(myRegsRes.status).toBe(403);

    const myAttRes = await request(ctx.app)
      .get("/api/v1/attendance/me")
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(myAttRes.status).toBe(403);
    const coreMyRegsRes = await request(ctx.app)
      .get("/api/v1/registrations/me")
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreMyRegsRes.status).toBe(403);
    const coreMyAttRes = await request(ctx.app)
      .get("/api/v1/attendance/me")
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreMyAttRes.status).toBe(403);

    const myPtsRes = await request(ctx.app)
      .get("/api/v1/points/me")
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(myPtsRes.status).toBe(403);

    const myBadgesRes = await request(ctx.app)
      .get("/api/v1/badges/me")
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(myBadgesRes.status).toBe(403);

    // Admin cannot create a hackathon team
    const hackRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        title: "IoT Buildathon",
        description: "Annual hardware and embedded systems hackathon.",
        venue: "IoT Lab",
        minTeamSize: 1,
        maxTeamSize: 4,
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        submissionDeadline: new Date(now + 40 * 60 * 60 * 1000).toISOString(),
        startsAt: new Date(now + 25 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
        rubric: [{ key: "impact", label: "Impact", maxScore: 10, weight: 1 }],
      });
    expect(hackRes.status).toBe(201);
    const hackathonId = (hackRes.body as { data: { id: string } }).data.id;

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathonId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "registration_open" });

    const teamRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathonId}/teams`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ name: "Admin Team" });
    expect(teamRes.status).toBe(403);
    const coreTeamRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathonId}/teams`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ name: "Core Team" });
    expect(coreTeamRes.status).toBe(403);
  });

  it("excludes admin from leaderboard and blocks awarding personal points/badges to admin", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      role: "admin",
      email: "admin-lb@iot.edu",
      fullName: "Admin User",
    });
    const core = await createUserAndLogin(ctx.app, {
      role: "core",
      email: "core-lb@iot.edu",
      fullName: "Core User",
    });
    const member = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "member-lb@iot.edu",
      fullName: "Member User",
    });

    // Core cannot award points to admin
    const adjustAdminRes = await request(ctx.app)
      .post("/api/v1/points/adjust")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        userId: admin.userId,
        delta: 25,
        reason: "Should be blocked",
      });
    expect(adjustAdminRes.status).toBe(403);

    // Even if a historical PointTransaction exists for admin, leaderboard excludes admin
    await PointTransactionModel.create({
      userId: new mongoose.Types.ObjectId(admin.userId),
      delta: 100,
      sourceType: "manual_adjustment",
      idempotencyKey: `test-admin-${Date.now()}`,
      reason: "Legacy test entry",
    });

    await request(ctx.app)
      .post("/api/v1/points/adjust")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        userId: member.userId,
        delta: 40,
        reason: "Active member contribution",
      });

    const lbRes = await request(ctx.app)
      .get("/api/v1/points/leaderboard?range=all_time")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(lbRes.status).toBe(200);
    const entries = (
      lbRes.body as { data: { entries: Array<{ userId: string }> } }
    ).data.entries;
    expect(entries.some((e) => e.userId === admin.userId)).toBe(false);
    expect(entries.some((e) => e.userId === member.userId)).toBe(true);
  });

  it("allows admin, core, and assigned coOrganizer to scan QR check-in, while blocking unassigned member and participant", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      role: "admin",
      email: "admin-qr@iot.edu",
      fullName: "Admin QR",
    });
    const core = await createUserAndLogin(ctx.app, {
      role: "core",
      email: "core-qr@iot.edu",
      fullName: "Core QR",
    });
    const coOrganizer = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "coorg-qr@iot.edu",
      fullName: "CoOrg QR",
    });
    const unassignedMember = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "unassigned-qr@iot.edu",
      fullName: "Unassigned Member",
    });
    const participant = await createUserAndLogin(ctx.app, {
      role: "participant",
      email: "part-qr@iot.edu",
      fullName: "Participant QR",
    });
    const attendee1 = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "att1-qr@iot.edu",
      fullName: "Attendee One",
    });
    const attendee2 = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "att2-qr@iot.edu",
      fullName: "Attendee Two",
    });
    const attendee3 = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "att3-qr@iot.edu",
      fullName: "Attendee Three",
    });

    const now = Date.now();
    const evRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        title: "QR RBAC Event",
        description: "Verify QR scanner role authorization.",
        type: "workshop",
        mode: "in_person",
        venue: "Main Hall",
        startsAt: new Date(now + 5 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 60 * 60 * 1000).toISOString(),
        coOrganizers: [coOrganizer.userId],
      });
    expect(evRes.status).toBe(201);
    const eventId = (evRes.body as { data: { id: string } }).data.id;

    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "published" });

    const issueTicket = async (token: string): Promise<string> => {
      await request(ctx.app)
        .post(`/api/v1/events/${eventId}/register`)
        .set("Authorization", `Bearer ${token}`);
      const tRes = await request(ctx.app)
        .get(`/api/v1/events/${eventId}/qr-ticket`)
        .set("Authorization", `Bearer ${token}`);
      expect(tRes.status).toBe(200);
      return (tRes.body as { data: { qrToken: string } }).data.qrToken;
    };

    const ticket1 = await issueTicket(attendee1.accessToken);
    const ticket2 = await issueTicket(attendee2.accessToken);
    const ticket3 = await issueTicket(attendee3.accessToken);

    // Unassigned member and participant are blocked (403)
    const memberScan = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/qr-checkin`)
      .set("Authorization", `Bearer ${unassignedMember.accessToken}`)
      .send({ qrToken: ticket1 });
    expect(memberScan.status).toBe(403);

    const participantScan = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/qr-checkin`)
      .set("Authorization", `Bearer ${participant.accessToken}`)
      .send({ qrToken: ticket1 });
    expect(participantScan.status).toBe(403);

    // Assigned coOrganizer, core, and admin succeed (201)
    const coOrgScan = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/qr-checkin`)
      .set("Authorization", `Bearer ${coOrganizer.accessToken}`)
      .send({ qrToken: ticket1 });
    expect(coOrgScan.status).toBe(201);

    const coreScan = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/qr-checkin`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ qrToken: ticket2 });
    expect(coreScan.status).toBe(201);

    const adminScan = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/qr-checkin`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ qrToken: ticket3 });
    expect(adminScan.status).toBe(201);
  });

  it("enforces the project role split and excludes participant/admin from member/judge lookups", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      role: "admin",
      email: "admin-proj@iot.edu",
      fullName: "Admin User",
    });
    const core = await createUserAndLogin(ctx.app, {
      role: "core",
      email: "core-proj@iot.edu",
      fullName: "Core User",
    });
    const member = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "member-proj@iot.edu",
      fullName: "Member User",
    });
    const participant = await createUserAndLogin(ctx.app, {
      role: "participant",
      email: "part-proj@iot.edu",
      fullName: "Participant User",
    });

    // 1. Admin gets 403 on project proposal
    const adminCreate = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        title: "Admin Proposed Project",
        summary: "Admin should not be able to propose club projects.",
        description: "Detailed technical description for admin project proposal.",
        tags: ["iot"],
        submitForApproval: true,
      });
    expect(adminCreate.status).toBe(403);

    const coreCreate = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Core Proposed Project",
        summary: "Core staff cannot propose projects.",
        description: "Detailed technical description for core project proposal.",
        tags: ["iot"],
        submitForApproval: true,
      });
    expect(coreCreate.status).toBe(403);

    // Member proposes a draft project and a pending project
    const draftProjRes = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({
        title: "Member Draft Project",
        summary: "A draft project created by a club member.",
        description: "Detailed technical description for member draft project.",
        tags: ["esp32"],
        submitForApproval: false,
      });
    expect(draftProjRes.status).toBe(201);
    const draftProjId = (draftProjRes.body as { data: { id: string } }).data.id;

    const pendingProjRes = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({
        title: "Member Pending Project",
        summary: "A pending project created by a club member.",
        description: "Detailed technical description for member pending project.",
        tags: ["lora"],
        submitForApproval: true,
      });
    expect(pendingProjRes.status).toBe(201);
    const pendingProjId = (pendingProjRes.body as { data: { id: string } }).data.id;

    // Admin can edit project details but cannot review project status.
    const adminPatch = await request(ctx.app)
      .patch(`/api/v1/projects/${pendingProjId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ summary: "Updated summary by admin moderator." });
    expect(adminPatch.status).toBe(200);

    const adminApprove = await request(ctx.app)
      .post(`/api/v1/projects/${pendingProjId}/review`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "active" });
    expect(adminApprove.status).toBe(403);

    const corePatch = await request(ctx.app)
      .patch(`/api/v1/projects/${pendingProjId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ summary: "Core cannot edit project details." });
    expect(corePatch.status).toBe(403);

    const coreApprove = await request(ctx.app)
      .post(`/api/v1/projects/${pendingProjId}/review`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "active" });
    expect(coreApprove.status).toBe(200);

    const adminArchive = await request(ctx.app)
      .post(`/api/v1/projects/${pendingProjId}/review`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "archived" });
    expect(adminArchive.status).toBe(403);

    const coreDeleteDraft = await request(ctx.app)
      .delete(`/api/v1/projects/${draftProjId}`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreDeleteDraft.status).toBe(403);

    const memberDeleteDraft = await request(ctx.app)
      .delete(`/api/v1/projects/${draftProjId}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberDeleteDraft.status).toBe(403);

    const adminDeleteDraft = await request(ctx.app)
      .delete(`/api/v1/projects/${draftProjId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(adminDeleteDraft.status).toBe(200);

    // 2. Lookup queries exclude participant and admin by default (scope=members)
    const memberLookup = await request(ctx.app)
      .get("/api/v1/users/lookup")
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(memberLookup.status).toBe(200);
    const memberLookupIds = (
      memberLookup.body as { data: Array<{ id: string }> }
    ).data.map((u) => u.id);
    expect(memberLookupIds).toContain(core.userId);
    expect(memberLookupIds).toContain(member.userId);
    expect(memberLookupIds).not.toContain(participant.userId);
    expect(memberLookupIds).not.toContain(admin.userId);

    // hackathon_team lookup includes participant but excludes admin
    const teamLookup = await request(ctx.app)
      .get("/api/v1/users/lookup?scope=hackathon_team")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(teamLookup.status).toBe(200);
    const teamLookupIds = (
      teamLookup.body as { data: Array<{ id: string }> }
    ).data.map((u) => u.id);
    expect(teamLookupIds).toContain(participant.userId);
    expect(teamLookupIds).toContain(member.userId);
    expect(teamLookupIds).not.toContain(admin.userId);

    // Assigning participant or admin as hackathon judge is blocked (403)
    const now = Date.now();
    const hackRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Judge Boundary Hackathon",
        description: "Ensure only members/core can be assigned as judges.",
        venue: "IoT Lab",
        startsAt: new Date(now + 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 30 * 60 * 1000).toISOString(),
        submissionDeadline: new Date(now + 20 * 60 * 60 * 1000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 4,
        rubric: [{ key: "tech", label: "Tech", maxScore: 10, weight: 1 }],
      });
    expect(hackRes.status).toBe(201);
    const hackId = (hackRes.body as { data: { id: string } }).data.id;

    const partJudgeRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/judges`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: participant.userId });
    expect(partJudgeRes.status).toBe(403);

    const adminJudgeRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/judges`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: admin.userId });
    expect(adminJudgeRes.status).toBe(403);

    const memberJudgeRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/judges`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: member.userId });
    expect(memberJudgeRes.status).toBe(201);

    // 3. Regular members & participants cannot query draft/archived items they lack permission to see
    const memberArchivedProjects = await request(ctx.app)
      .get("/api/v1/projects?status=archived")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberArchivedProjects.status).toBe(200);
    expect(
      (memberArchivedProjects.body as { data: unknown[] }).data,
    ).toHaveLength(0);

    const participantArchivedProjects = await request(ctx.app)
      .get("/api/v1/projects?status=archived")
      .set("Authorization", `Bearer ${participant.accessToken}`);
    expect(participantArchivedProjects.status).toBe(200);
    expect(
      (participantArchivedProjects.body as { data: unknown[] }).data,
    ).toHaveLength(0);

    // Create a draft event and verify member/participant cannot list or view it
    const draftEvRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Hidden Draft Event",
        description: "Draft event should not be visible to regular members.",
        type: "workshop",
        mode: "in_person",
        venue: "Lab",
        startsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 4 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 60 * 60 * 1000).toISOString(),
      });
    expect(draftEvRes.status).toBe(201);
    const draftEvId = (draftEvRes.body as { data: { id: string } }).data.id;

    const memberDraftEvents = await request(ctx.app)
      .get("/api/v1/events?status=draft")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberDraftEvents.status).toBe(200);
    expect((memberDraftEvents.body as { data: unknown[] }).data).toHaveLength(
      0,
    );

    const memberDraftEventDetail = await request(ctx.app)
      .get(`/api/v1/events/${draftEvId}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberDraftEventDetail.status).toBe(404);

    // Member cannot see draft hackathon in list or detail
    const memberHacks = await request(ctx.app)
      .get("/api/v1/hackathons")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberHacks.status).toBe(200);
    expect((memberHacks.body as { data: unknown[] }).data).toHaveLength(0);

    const memberHackDetail = await request(ctx.app)
      .get(`/api/v1/hackathons/${hackId}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberHackDetail.status).toBe(404);
  });

  it("requires out-of-window reason on attendance/mark and filters walk-in directory query to member/core", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      role: "admin",
      email: "admin-walkin@iot.edu",
      fullName: "WalkIn Admin",
    });
    const coreUser = await UserModel.create({
      role: "core",
      email: "core-walkin@iot.edu",
      fullName: "WalkIn Core",
      passwordHash: "hash-placeholder",
      status: "active",
      tokenVersion: 0,
    });
    const member = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "member-walkin@iot.edu",
      fullName: "WalkIn Member",
    });
    const participantUser = await UserModel.create({
      role: "participant",
      email: "part-walkin@iot.edu",
      fullName: "WalkIn Participant",
      passwordHash: "hash-placeholder",
      status: "active",
      tokenVersion: 0,
    });

    // Walk-in directory query with roles=member,core excludes admin and participant
    const dirRes = await request(ctx.app)
      .get("/api/v1/users?limit=100&status=active&roles=member,core")
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(dirRes.status).toBe(200);
    const dirIds = (dirRes.body as { data: Array<{ id: string }> }).data.map(
      (u) => u.id,
    );
    expect(dirIds).toContain(coreUser._id.toString());
    expect(dirIds).toContain(member.userId);
    expect(dirIds).not.toContain(admin.userId);
    expect(dirIds).not.toContain(participantUser._id.toString());

    // Create an out-of-window future event (starts in 4 hours)
    const now = Date.now();
    const futureEvRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        title: "Future Out-of-Window Event",
        description: "Testing out-of-window manual mark present.",
        type: "workshop",
        mode: "in_person",
        venue: "IoT Lab",
        startsAt: new Date(now + 4 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 6 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 3 * 60 * 60 * 1000).toISOString(),
      });
    expect(futureEvRes.status).toBe(201);
    const futureEventId = (futureEvRes.body as { data: { id: string } }).data.id;

    await request(ctx.app)
      .post(`/api/v1/events/${futureEventId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "published" });

    await request(ctx.app)
      .post(`/api/v1/events/${futureEventId}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`);

    // Out-of-window mark without reason returns 400
    const markNoReason = await request(ctx.app)
      .post(`/api/v1/events/${futureEventId}/attendance/mark`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ userId: member.userId });
    expect(markNoReason.status).toBe(400);

    // Out-of-window mark with reason succeeds (201)
    const markWithReason = await request(ctx.app)
      .post(`/api/v1/events/${futureEventId}/attendance/mark`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        userId: member.userId,
        reason: "Early check-in approved by admin",
      });
    expect(markWithReason.status).toBe(201);

    // Walk-in for admin is blocked (403)
    const walkInAdmin = await request(ctx.app)
      .post(`/api/v1/events/${futureEventId}/attendance/walk-in`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ userId: admin.userId, reason: "Testing admin walk-in block" });
    expect(walkInAdmin.status).toBe(403);
  });
});
