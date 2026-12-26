import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type {
  HackathonDto,
  HackathonPaymentsQueueDto,
  HackathonTeamDto,
} from "@iot-club/shared";
import { AuditLogModel } from "../src/db/models/audit-log.model.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

const PNG_1X1_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

describe("Hackathon Payments, Verification Queue & CSV Export", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await destroyTestContext(ctx);
  });

  beforeEach(async () => {
    await clearTestDatabase(ctx);
  });

  async function createPaidHackathon(accessToken: string): Promise<HackathonDto> {
    const now = Date.now();
    const res = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        title: "Paid Hardware Sprint",
        description: "Build connected hardware prototypes with payment verification.",
        venue: "IoT Lab, Block A",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 172_800_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 72_000_000).toISOString(),
        submissionDeadline: new Date(now + 150_000_000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 3,
        rubric: [
          { key: "tech", label: "Technical Execution", maxScore: 50, weight: 1 },
        ],
        requiresPayment: true,
        feeAmount: 350,
        upiId: "iotclub@upi",
        bankingName: "IoT Club",
        paymentInstructions: "Include team name in UPI remarks.",
        postRegistrationMessage: "Join the hardware sprint Discord after confirmation.",
        tracks: ["Embedded"],
      })
      .expect(201);

    const hackathon = (res.body as { data: HackathonDto }).data;

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/status`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ status: "registration_open" })
      .expect(200);

    return hackathon;
  }

  it("blocks core and admin from creating or registering hackathon teams (403)", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin User",
      email: "admin.hp@iotclub.test",
      role: "admin",
    });
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core User",
      email: "core.hp@iotclub.test",
      role: "core",
    });

    const hack = await createPaidHackathon(admin.accessToken);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ name: "Core Team", track: "Embedded" })
      .expect(403);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ name: "Admin Team", track: "Embedded" })
      .expect(403);
  });

  it("enforces screenshot + duplicate UTR 409 and verifies status transitions + audit logs + CSV export", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Reviewer",
      email: "core.rev@iotclub.test",
      role: "core",
    });
    const m1 = await createUserAndLogin(ctx.app, {
      fullName: "Leader One",
      email: "leader1@iotclub.test",
      role: "member",
    });
    const m2 = await createUserAndLogin(ctx.app, {
      fullName: "Leader Two",
      email: "leader2@iotclub.test",
      role: "member",
    });

    const hack = await createPaidHackathon(core.accessToken);

    const t1Res = await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({ name: "=FormulaTeam", track: "Embedded" })
      .expect(201);
    const team1 = (t1Res.body as { data: HackathonTeamDto }).data;

    const t2Res = await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams`)
      .set("Authorization", `Bearer ${m2.accessToken}`)
      .send({ name: "Alpha Squad", track: "Embedded" })
      .expect(201);
    const team2 = (t2Res.body as { data: HackathonTeamDto }).data;

    // Missing screenshot -> 400
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${team1.id}/register`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({ utrNumber: "123456789012", nonRefundableAccepted: true })
      .expect(400);

    // Valid registration with screenshot -> 200
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${team1.id}/register`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .field(
        "payload",
        JSON.stringify({
          utrNumber: "123456789012",
          nonRefundableAccepted: true,
        }),
      )
      .attach("screenshot", PNG_1X1_BUFFER, "proof1.png")
      .expect(200);

    // Duplicate UTR on team2 -> 409 Conflict
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${team2.id}/register`)
      .set("Authorization", `Bearer ${m2.accessToken}`)
      .field(
        "payload",
        JSON.stringify({
          utrNumber: "123456789012",
          nonRefundableAccepted: true,
        }),
      )
      .attach("screenshot", PNG_1X1_BUFFER, "proof2.png")
      .expect(409);

    // Paginated queue endpoint (core/admin only)
    await request(ctx.app)
      .get(`/api/v1/hackathons/${hack.id}/payments`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .expect(403);

    const queueRes = await request(ctx.app)
      .get(`/api/v1/hackathons/${hack.id}/payments?status=pending_verification&limit=20&page=1`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .expect(200);
    const queue = (queueRes.body as { data: HackathonPaymentsQueueDto }).data;
    expect(queue.total).toBe(1);
    expect(queue.items[0]?.id).toBe(team1.id);

    // Flag hold -> Reject -> Resubmit -> Confirm + AuditLog assertions
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${team1.id}/payment/verify`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "flag_hold", adminNote: "Checking batch" })
      .expect(200);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${team1.id}/payment/verify`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "reject", rejectionReason: "Blurry UTR image" })
      .expect(200);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${team1.id}/payment-screenshot`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .field("payload", JSON.stringify({ utrNumber: "123456789013" }))
      .attach("screenshot", PNG_1X1_BUFFER, "proof1-clear.png")
      .expect(200);

    const confirmRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${team1.id}/payment/verify`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "confirm" })
      .expect(200);
    expect((confirmRes.body as { data: HackathonTeamDto }).data.paymentStatus).toBe(
      "confirmed",
    );

    const audits = await AuditLogModel.find({
      targetType: "HackathonTeam",
      targetId: team1.id,
    })
      .sort({ createdAt: 1 })
      .lean();
    expect(audits.map((a) => a.action)).toEqual([
      "HACKATHON_PAYMENT_FLAGGED_HOLD",
      "HACKATHON_PAYMENT_REJECTED",
      "HACKATHON_PAYMENT_CONFIRMED",
    ]);

    // Filter-aware, formula-safe CSV export
    const csvRes = await request(ctx.app)
      .get(`/api/v1/hackathons/${hack.id}/payments/export?status=confirmed`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .expect(200);
    expect(csvRes.text).toContain("'=FormulaTeam");
    expect(csvRes.text).toContain("123456789013");
  });

  it("validates registrationOpensAt < registrationClosesAt (400) and blocks team registration before registrationOpensAt (403)", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Organizer",
      email: "core.opens@iotclub.test",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Member One",
      email: "member.opens@iotclub.test",
      role: "member",
    });

    const now = Date.now();
    // Invalid: registrationOpensAt >= registrationClosesAt -> 400
    await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Invalid Opens Window",
        description: "Testing registrationOpensAt validation rules.",
        venue: "IoT Lab",
        startsAt: new Date(now + 172_800_000).toISOString(),
        endsAt: new Date(now + 259_200_000).toISOString(),
        registrationOpensAt: new Date(now + 100_000_000).toISOString(),
        registrationClosesAt: new Date(now + 90_000_000).toISOString(),
        submissionDeadline: new Date(now + 200_000_000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 3,
        rubric: [{ key: "tech", label: "Tech", maxScore: 50, weight: 1 }],
      })
      .expect(400);

    // Valid future registrationOpensAt -> team creation blocked with 403
    const createRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Scheduled Opens Sprint",
        description: "Registration opens in the future.",
        venue: "IoT Lab",
        startsAt: new Date(now + 172_800_000).toISOString(),
        endsAt: new Date(now + 259_200_000).toISOString(),
        registrationOpensAt: new Date(now + 36_000_000).toISOString(),
        registrationClosesAt: new Date(now + 90_000_000).toISOString(),
        submissionDeadline: new Date(now + 200_000_000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 3,
        rubric: [{ key: "tech", label: "Tech", maxScore: 50, weight: 1 }],
        tracks: ["Embedded"],
      })
      .expect(201);
    const hack = (createRes.body as { data: HackathonDto }).data;
    expect(hack.registrationOpensAt).toBeDefined();

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "registration_open" })
      .expect(200);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ name: "Early Birds", track: "Embedded" })
      .expect(403);
  });
});
