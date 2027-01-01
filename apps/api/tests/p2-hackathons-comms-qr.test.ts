import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("P2.1-P2.2 Hackathons, Announcements, Notifications & QR Check-In", () => {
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

  it("enforces hackathon min/max team sizes, judge COI, weighted scores, and lock on results_published", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin",
      email: "admin@iot.edu",
      role: "admin",
    });
    const m1 = await createUserAndLogin(ctx.app, {
      fullName: "Leader",
      email: "m1@iot.edu",
    });
    const judge = await createUserAndLogin(ctx.app, {
      fullName: "Judge User",
      email: "judge@iot.edu",
      role: "core",
    });

    const now = Date.now();
    const hackRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        title: "IoT Edge Sprint 2026",
        description: "48-hour embedded hardware and cloud telemetry hackathon.",
        venue: "IoT Lab",
        startsAt: new Date(now + 1000).toISOString(),
        endsAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(),
        submissionDeadline: new Date(now + 40 * 60 * 60 * 1000).toISOString(),
        minTeamSize: 2,
        maxTeamSize: 2,
        rubric: [
          { key: "hardware", label: "Hardware Design", maxScore: 10, weight: 2 },
          { key: "impact", label: "Real-world Impact", maxScore: 10, weight: 1 },
        ],
      });
    expect(hackRes.status).toBe(201);
    const hackId = (hackRes.body as { data: { id: string } }).data.id;

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "registration_open" });

    // Create team (size 1)
    const teamRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({
        name: "Silicon Squad",
        track: "Hardware",
        leader: {
          fullName: "Leader",
          enrollmentNumber: "23BTP2L1",
          phone: "9876543210",
        },
      });
    expect(teamRes.status).toBe(201);
    const teamId = (teamRes.body as { data: { id: string } }).data.id;

    // Under minTeamSize (1 < 2) -> 409
    const earlyReg = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams/${teamId}/register`)
      .set("Authorization", `Bearer ${m1.accessToken}`);
    expect(earlyReg.status).toBe(409);

    // Judge COI check: cannot assign team member m1 as judge -> 409
    const coiAssign = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/judges`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ userId: m1.userId });
    expect(coiAssign.status).toBe(409);

    // Updating roster above maxTeamSize (2) -> 409
    const overMaxRes = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackId}/teams/${teamId}`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({
        roster: [
          {
            fullName: "Teammate Two",
            enrollmentNumber: "23BTCSE202",
            email: "m2-roster@iot.edu",
            phone: "9876543210",
          },
          {
            fullName: "Teammate Three",
            enrollmentNumber: "23BTCSE203",
            email: "m3-roster@iot.edu",
            phone: "9876543211",
          },
        ],
      });
    expect(overMaxRes.status).toBe(409);

    // Updating roster within min..max (size = 2) -> 200
    const validRosterRes = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackId}/teams/${teamId}`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({
        roster: [
          {
            fullName: "Teammate Two",
            enrollmentNumber: "23BTCSE202",
            email: "m2-roster@iot.edu",
            phone: "9876543211",
          },
        ],
      });
    expect(validRosterRes.status).toBe(200);

    // Register team -> 200
    const finalReg = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams/${teamId}/register`)
      .set("Authorization", `Bearer ${m1.accessToken}`);
    expect(finalReg.status).toBe(200);

    // Transition to in_progress & submit
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "in_progress" });

    const subRes = await request(ctx.app)
      .put(`/api/v1/hackathons/${hackId}/teams/${teamId}/submission`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({
        projectTitle: "LoRa Mesh Beacon",
        summary: "Off-grid emergency responder telemetry mesh.",
        repositoryUrl: "https://github.com/iot-club/lora-mesh",
        submitFinal: true,
      });
    expect(subRes.status).toBe(200);
    const subId = (subRes.body as { data: { id: string } }).data.id;

    // Assign judge, move to judging, submit evaluation
    const assignJudge = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/judges`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ userId: judge.userId });
    expect(assignJudge.status).toBe(201);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "judging" });

    const evalRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/submissions/${subId}/evaluate`)
      .set("Authorization", `Bearer ${judge.accessToken}`)
      .send({
        scores: { hardware: 9, impact: 6 },
        feedback: "Strong RF link budget.",
        isFinal: true,
      });
    expect(evalRes.status).toBe(200);
    // Weighted: ((9/10)*2 + (6/10)*1) / 3 * 100 = 2.4 / 3 * 100 = 80
    expect(
      (evalRes.body as { data: { weightedTotal: number } }).data.weightedTotal,
    ).toBe(80);

    // Publish results -> evaluations locked (409)
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "results_published" });

    const lockedEval = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/submissions/${subId}/evaluate`)
      .set("Authorization", `Bearer ${judge.accessToken}`)
      .send({
        scores: { hardware: 10, impact: 10 },
        isFinal: true,
      });
    expect(lockedEval.status).toBe(409);

    const detailRes = await request(ctx.app).get(`/api/v1/hackathons/${hackId}`);
    expect(detailRes.status).toBe(200);
    expect(
      (detailRes.body as { data: { submissions: Array<{ averageScore: number }> } })
        .data.submissions[0]?.averageScore,
    ).toBe(80);
    expect(JSON.stringify(detailRes.body)).not.toContain("m1@iot.edu");
  });

  it("fans out notifications asynchronously for announcements and enforces single-use QR check-in", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin",
      email: "admin@iot.edu",
      role: "admin",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Member",
      email: "member@iot.edu",
    });

    // Announcement with async fan-out
    const annRes = await request(ctx.app)
      .post("/api/v1/announcements")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        title: "Lab Safety Orientation",
        body: "All hardware members must complete ESD safety check before Friday.",
        targetRole: "all",
        isPinned: true,
        sendNotification: true,
      });
    expect(annRes.status).toBe(201);

    // Wait briefly for setImmediate fan-out
    await new Promise((resolve) => setTimeout(resolve, 150));

    const notifRes = await request(ctx.app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(notifRes.status).toBe(200);
    const notifs = (notifRes.body as { data: Array<{ id: string; title: string }> })
      .data;
    expect(notifs.some((n) => n.title === "Lab Safety Orientation")).toBe(true);

    // QR Check-In
    const now = Date.now();
    const evRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        title: "PCB Reflow Workshop",
        description: "Stencil paste and hot-air rework demo.",
        type: "workshop",
        mode: "in_person",
        venue: "Fab Lab",
        startsAt: new Date(now + 5 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 60 * 60 * 1000).toISOString(),
        attendancePoints: 15,
      });
    const eventId = (evRes.body as { data: { id: string } }).data.id;

    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "published" });

    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`);

    const ticketRes = await request(ctx.app)
      .get(`/api/v1/events/${eventId}/qr-ticket`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(ticketRes.status).toBe(200);
    const qrToken = (ticketRes.body as { data: { qrToken: string } }).data.qrToken;

    const scan1 = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/qr-checkin`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ qrToken });
    expect(scan1.status).toBe(201);

    // Single-use replay -> 409
    const scan2 = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/qr-checkin`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ qrToken });
    expect(scan2.status).toBe(409);

    // Points awarded via attendance hook
    const ptsRes = await request(ctx.app)
      .get("/api/v1/points/me")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(
      (
        ptsRes.body as {
          data: { totalPoints: number };
        }
      ).data.totalPoints,
    ).toBe(15);
  });
});
