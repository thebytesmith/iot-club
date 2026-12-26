import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("P1.1-P1.3 Points Ledger, Projects, Skills & Analytics", () => {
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

  it("awards points on attendance, reverses on revocation, enforces core ±100 cap, and excludes suspended users from leaderboard", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin",
      email: "admin@iot.edu",
      role: "admin",
    });
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core",
      email: "core@iot.edu",
      role: "core",
    });
    const m1 = await createUserAndLogin(ctx.app, {
      fullName: "Member One",
      email: "m1@iot.edu",
      department: "ECE",
    });
    const m2 = await createUserAndLogin(ctx.app, {
      fullName: "Member Two",
      email: "m2@iot.edu",
      department: "CSE",
    });

    const now = Date.now();
    const evRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "LoRaWAN Gateway Lab",
        description: "Configure LoRaWAN concentrator packets.",
        type: "workshop",
        mode: "in_person",
        venue: "IoT Lab",
        startsAt: new Date(now + 10 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 60 * 60 * 1000).toISOString(),
        attendancePoints: 25,
      });
    const eventId = (evRes.body as { data: { id: string } }).data.id;

    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });

    // Walk-in mark m1 present -> +25 pts
    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/walk-in`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: m1.userId });

    const m1PtsBefore = await request(ctx.app)
      .get("/api/v1/points/me")
      .set("Authorization", `Bearer ${m1.accessToken}`);
    expect(
      (
        m1PtsBefore.body as {
          data: { totalPoints: number; eventsAttended: number };
        }
      ).data.totalPoints,
    ).toBe(25);

    // Revoke m1 attendance -> compensating reversal to 0 pts
    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/revoke`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: m1.userId, reason: "Checked in wrong user" });

    const m1PtsAfter = await request(ctx.app)
      .get("/api/v1/points/me")
      .set("Authorization", `Bearer ${m1.accessToken}`);
    expect(
      (
        m1PtsAfter.body as {
          data: { totalPoints: number };
        }
      ).data.totalPoints,
    ).toBe(0);

    // No self-awarding & core ±100 cap
    const selfAward = await request(ctx.app)
      .post("/api/v1/points/adjust")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        userId: core.userId,
        delta: 10,
        reason: "Self test",
      });
    expect(selfAward.status).toBe(403);

    const coreOverCap = await request(ctx.app)
      .post("/api/v1/points/adjust")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        userId: m2.userId,
        delta: 150,
        reason: "Too high for core",
      });
    expect(coreOverCap.status).toBe(403);

    const adminAward = await request(ctx.app)
      .post("/api/v1/points/adjust")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        userId: m2.userId,
        delta: 150,
        reason: "Hardware hackathon prep",
      });
    expect(adminAward.status).toBe(201);

    const adminAwardM1 = await request(ctx.app)
      .post("/api/v1/points/adjust")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        userId: m1.userId,
        delta: 40,
        reason: "Workshop assistant",
      });
    expect(adminAwardM1.status).toBe(201);

    // Suspend m2 -> excluded from leaderboard
    await request(ctx.app)
      .patch(`/api/v1/users/${m2.userId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "suspended", suspensionReason: "Policy violation" });

    const lbRes = await request(ctx.app)
      .get("/api/v1/points/leaderboard?range=this_semester")
      .set("Authorization", `Bearer ${m1.accessToken}`);
    expect(lbRes.status).toBe(200);
    const lbData = (
      lbRes.body as {
        data: { range: string; entries: Array<{ userId: string; totalPoints: number }> };
      }
    ).data;
    expect(lbData.range).toBe("this_semester");
    expect(lbData.entries.some((e) => e.userId === m2.userId)).toBe(false);
    expect(lbData.entries.find((e) => e.userId === m1.userId)?.totalPoints).toBe(40);
  });

  it("enforces project no self-approval, sole leader leave guard, and leadership transfer", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core",
      email: "core@iot.edu",
      role: "core",
    });
    const m1 = await createUserAndLogin(ctx.app, {
      fullName: "Project Lead",
      email: "m1@iot.edu",
    });
    const m2 = await createUserAndLogin(ctx.app, {
      fullName: "Contributor",
      email: "m2@iot.edu",
    });

    // Core staff cannot propose projects (403)
    const coreProjRes = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Core Blocked Node",
        summary: "Automated irrigation with soil moisture telemetry.",
        description: "Solar-powered ESP32 sensor node reporting over MQTT.",
        tags: ["esp32", "mqtt"],
        repositoryUrl: "https://github.com/iot-club/greenhouse",
        submitForApproval: true,
      });
    expect(coreProjRes.status).toBe(403);

    const projRes = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({
        title: "Smart Greenhouse Node",
        summary: "Automated irrigation with soil moisture telemetry.",
        description: "Solar-powered ESP32 sensor node reporting over MQTT.",
        tags: ["esp32", "mqtt"],
        repositoryUrl: "https://github.com/iot-club/greenhouse",
        submitForApproval: true,
      });
    expect(projRes.status).toBe(201);
    const projectId = (projRes.body as { data: { id: string } }).data.id;

    // Member cannot approve own project -> 403
    const selfApprove = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/review`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({ status: "active" });
    expect(selfApprove.status).toBe(403);

    const coreApprove = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/review`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "active" });
    expect(coreApprove.status).toBe(200);

    // Invite m2 & accept
    await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/invite`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({ userId: m2.userId, role: "contributor" });
    await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/accept`)
      .set("Authorization", `Bearer ${m2.accessToken}`);

    // Sole leader cannot leave -> 409
    const soleLeave = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/leave`)
      .set("Authorization", `Bearer ${m1.accessToken}`);
    expect(soleLeave.status).toBe(409);

    // Transfer leadership to m2, then m1 can leave -> 200
    await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/transfer-leadership`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({ newLeaderUserId: m2.userId });

    const leaveAfter = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/leave`)
      .set("Authorization", `Bearer ${m1.accessToken}`);
    expect(leaveAfter.status).toBe(200);
  });


  it("awards a badge with bonus points inside a replica-set transaction without conflicting session operations", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Badge Issuer",
      email: "badge-core@iot.edu",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Badge Recipient",
      email: "badge-member@iot.edu",
      department: "ECE",
    });

    const createBadgeRes = await request(ctx.app)
      .post("/api/v1/badges")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        slug: "lorawan-pioneer",
        name: "LoRaWAN Pioneer",
        description: "Built and deployed a working LoRaWAN sensor node.",
        bonusPoints: 15,
        criteriaSummary: "Deploy a LoRaWAN node on campus",
      });
    expect(createBadgeRes.status).toBe(201);
    const badgeId = (createBadgeRes.body as { data: { id: string } }).data.id;

    const awardRes = await request(ctx.app)
      .post("/api/v1/badges/award")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        userId: member.userId,
        badgeId,
        reason: "First campus LoRaWAN node",
      });
    expect(awardRes.status).toBe(201);

    const duplicateRes = await request(ctx.app)
      .post("/api/v1/badges/award")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        userId: member.userId,
        badgeId,
        reason: "Duplicate award",
      });
    expect(duplicateRes.status).toBe(409);

    const myBadgesRes = await request(ctx.app)
      .get("/api/v1/badges/me")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(myBadgesRes.status).toBe(200);
    expect(
      (myBadgesRes.body as { data: Array<{ badgeId: string }> }).data,
    ).toHaveLength(1);

    const myPointsRes = await request(ctx.app)
      .get("/api/v1/points/me")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(myPointsRes.status).toBe(200);
    expect(
      (myPointsRes.body as { data: { totalPoints: number } }).data.totalPoints,
    ).toBe(15);
  });
});
