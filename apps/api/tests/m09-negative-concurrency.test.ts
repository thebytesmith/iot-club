import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PointTransactionModel } from "../src/db/models/point-transaction.model.js";
import { ProjectModel } from "../src/db/models/project.model.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

interface Envelope<T> {
  data: T;
}

describe("M-09 Negative & Concurrency Regression Tests", () => {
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

  it("rejects wrong-event QR check-in when Event A token is submitted to Event B", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Staff",
      email: "core-qr@iot.edu",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Member Attendee",
      email: "member-qr@iot.edu",
      role: "member",
    });

    const now = Date.now();
    const makeEventPayload = (title: string) => ({
      title,
      description: "Testing cross-event QR token rejection.",
      type: "workshop",
      mode: "in_person",
      venue: "Lab A",
      startsAt: new Date(now + 5 * 60 * 1000).toISOString(),
      endsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
      registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
      registrationClosesAt: new Date(now + 60 * 60 * 1000).toISOString(),
      capacity: 20,
      attendancePoints: 10,
    });

    const evA = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send(makeEventPayload("Event A"));
    const evB = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send(makeEventPayload("Event B"));
    const eventAId = (evA.body as Envelope<{ id: string }>).data.id;
    const eventBId = (evB.body as Envelope<{ id: string }>).data.id;

    await request(ctx.app)
      .post(`/api/v1/events/${eventAId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });
    await request(ctx.app)
      .post(`/api/v1/events/${eventBId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });

    const regRes = await request(ctx.app)
      .post(`/api/v1/events/${eventAId}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(regRes.status).toBe(201);

    const ticketRes = await request(ctx.app)
      .get(`/api/v1/events/${eventAId}/qr-ticket`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(ticketRes.status).toBe(200);
    const qrToken = (ticketRes.body as Envelope<{ qrToken: string }>).data
      .qrToken;

    const wrongEventScan = await request(ctx.app)
      .post(`/api/v1/events/${eventBId}/attendance/qr-checkin`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ qrToken });
    expect(wrongEventScan.status).toBe(400);
  });

  it("blocks explicit role escalation via PATCH /users/me and core promoting member", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core User",
      email: "core-esc@iot.edu",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Member User",
      email: "member-esc@iot.edu",
      role: "member",
    });

    const selfEsc = await request(ctx.app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ role: "admin" });
    expect(selfEsc.status).toBe(400);

    const corePromoteCore = await request(ctx.app)
      .patch(`/api/v1/users/${member.userId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ role: "core" });
    expect(corePromoteCore.status).toBe(403);

    const corePromoteAdmin = await request(ctx.app)
      .patch(`/api/v1/users/${member.userId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ role: "admin" });
    expect(corePromoteAdmin.status).toBe(403);
  });

  it("hides unauthorized draft and pending_approval status filters on projects and hackathons", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Staff",
      email: "core-filt@iot.edu",
      role: "core",
    });
    const author = await createUserAndLogin(ctx.app, {
      fullName: "Project Author",
      email: "author-filt@iot.edu",
      role: "member",
    });
    const otherMember = await createUserAndLogin(ctx.app, {
      fullName: "Other Member",
      email: "other-filt@iot.edu",
      role: "member",
    });

    await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${author.accessToken}`)
      .send({
        title: "Pending Sensor Array",
        summary: "Pending approval project",
        description: "Detailed sensor array pending approval.",
        tags: ["iot"],
        submitForApproval: true,
      });

    const now = Date.now();
    await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Hidden Draft Hackathon",
        description: "Should not appear to unauthenticated or member users.",
        startsAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(),
        submissionDeadline: new Date(now + 40 * 60 * 60 * 1000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 4,
        rubric: [{ key: "tech", label: "Tech", maxScore: 10, weight: 1 }],
      });

    const anonProjDraft = await request(ctx.app).get(
      "/api/v1/projects?status=draft",
    );
    expect(anonProjDraft.status).toBe(200);
    expect((anonProjDraft.body as Envelope<unknown[]>).data).toEqual([]);

    const anonProjPending = await request(ctx.app).get(
      "/api/v1/projects?status=pending_approval",
    );
    expect(anonProjPending.status).toBe(200);
    expect((anonProjPending.body as Envelope<unknown[]>).data).toEqual([]);

    const otherMemberPending = await request(ctx.app)
      .get("/api/v1/projects?status=pending_approval")
      .set("Authorization", `Bearer ${otherMember.accessToken}`);
    expect(otherMemberPending.status).toBe(200);
    expect((otherMemberPending.body as Envelope<unknown[]>).data).toEqual([]);

    const anonHackDraft = await request(ctx.app).get(
      "/api/v1/hackathons?status=draft",
    );
    expect(anonHackDraft.status).toBe(200);
    expect((anonHackDraft.body as Envelope<unknown[]>).data).toEqual([]);

    const memberHackDraft = await request(ctx.app)
      .get("/api/v1/hackathons?status=draft")
      .set("Authorization", `Bearer ${otherMember.accessToken}`);
    expect(memberHackDraft.status).toBe(200);
    expect((memberHackDraft.body as Envelope<unknown[]>).data).toEqual([]);
  });

  it("enforces atomic concurrency for attendance revocation, hackathon maxTeamSize, project 5-image cap, and /auth/refresh", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Staff",
      email: "core-race@iot.edu",
      role: "core",
    });
    const m1 = await createUserAndLogin(ctx.app, {
      fullName: "Member One",
      email: "m1-race@iot.edu",
      role: "member",
    });
    const m2 = await createUserAndLogin(ctx.app, {
      fullName: "Member Two",
      email: "m2-race@iot.edu",
      role: "member",
    });
    const m3 = await createUserAndLogin(ctx.app, {
      fullName: "Member Three",
      email: "m3-race@iot.edu",
      role: "member",
    });

    // 1. Concurrent attendance revocation -> exactly 1 reversal transaction
    const now = Date.now();
    const evRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Race Event",
        description: "Testing concurrent attendance revocation.",
        type: "workshop",
        mode: "in_person",
        venue: "Lab",
        startsAt: new Date(now + 5 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 60 * 60 * 1000).toISOString(),
        capacity: 10,
        attendancePoints: 15,
      });
    const eventId = (evRes.body as Envelope<{ id: string }>).data.id;
    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });
    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${m1.accessToken}`);
    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/mark`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: m1.userId });

    const revokeResults = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(ctx.app)
          .post(`/api/v1/events/${eventId}/attendance/revoke`)
          .set("Authorization", `Bearer ${core.accessToken}`)
          .send({ userId: m1.userId, reason: "Concurrent revoke test" }),
      ),
    );
    const revokeSuccesses = revokeResults.filter((r) => r.status === 200);
    expect(revokeSuccesses).toHaveLength(1);
    const reversalCount = await PointTransactionModel.countDocuments({
      userId: m1.userId,
      sourceType: "reversal",
    });
    expect(reversalCount).toBe(1);

    // 2. Concurrent hackathon team accept at maxTeamSize = 2
    const hackRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Race Hackathon",
        description: "Testing concurrent team accept at maxTeamSize.",
        venue: "IoT Lab",
        startsAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(),
        submissionDeadline: new Date(now + 40 * 60 * 60 * 1000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 2,
        rubric: [{ key: "tech", label: "Tech", maxScore: 10, weight: 1 }],
      });
    const hackId = (hackRes.body as Envelope<{ id: string }>).data.id;
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "registration_open" });

    const teamRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({ name: "Two Max Team", track: "IoT" });
    const teamId = (teamRes.body as Envelope<{ id: string }>).data.id;

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams/${teamId}/invite`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({ userId: m2.userId });
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams/${teamId}/invite`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({ userId: m3.userId });

    const acceptResults = await Promise.all([
      request(ctx.app)
        .post(`/api/v1/hackathons/${hackId}/teams/${teamId}/accept`)
        .set("Authorization", `Bearer ${m2.accessToken}`),
      request(ctx.app)
        .post(`/api/v1/hackathons/${hackId}/teams/${teamId}/accept`)
        .set("Authorization", `Bearer ${m3.accessToken}`),
    ]);
    const accept200s = acceptResults.filter((r) => r.status === 200);
    const accept409s = acceptResults.filter((r) => r.status === 409);
    expect(accept200s).toHaveLength(1);
    expect(accept409s).toHaveLength(1);

    // 3. Concurrent project image uploads at 5-image cap
    const projRes = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({
        title: "Gallery Cap Project",
        summary: "Testing concurrent 5-image gallery cap.",
        description: "Testing concurrent image upload cap.",
        tags: ["iot"],
      });
    const projId = (projRes.body as Envelope<{ id: string }>).data.id;

    const uploadResults = await Promise.all(
      Array.from({ length: 6 }, (_, idx) =>
        request(ctx.app)
          .post(`/api/v1/projects/${projId}/images`)
          .set("Authorization", `Bearer ${m1.accessToken}`)
          .attach("images", VALID_PNG, `img-${idx}.png`),
      ),
    );
    const upload200s = uploadResults.filter((r) => r.status === 200);
    expect(upload200s.length).toBeLessThanOrEqual(5);
    const projDoc = await ProjectModel.findById(projId).lean();
    expect(projDoc?.images.length).toBeLessThanOrEqual(5);

    // 4. Concurrent /auth/refresh calls with same refresh cookie
    const refreshResults = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(ctx.app)
          .post("/api/v1/auth/refresh")
          .set("Origin", "http://localhost:5173")
          .set("Cookie", m1.cookies),
      ),
    );
    const refresh200s = refreshResults.filter((r) => r.status === 200);
    const refresh401s = refreshResults.filter((r) => r.status === 401);
    expect(refresh200s.length).toBeLessThanOrEqual(1);
    expect(refresh401s.length).toBeGreaterThanOrEqual(4);
  });
});
