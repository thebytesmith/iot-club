import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { HackathonDto, HackathonTeamDto } from "@iot-club/shared";
import { HackathonTeamModel } from "../src/db/models/hackathon.model.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

describe("Eligibility Overhaul, 2-Stage Flow & Payment Guardrails", () => {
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

  it("supports Stage 1 draft, blocks Stage 2 until valid, normalizes lowercase storage & acronym display, and enforces per-event uniqueness", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Admin",
      email: "core.overhaul@iot.edu",
      role: "core",
    });
    const lead1 = await createUserAndLogin(ctx.app, {
      fullName: "Nakul Sharma",
      email: "nakul.overhaul@iot.edu",
      role: "participant",
    });
    const lead2 = await createUserAndLogin(ctx.app, {
      fullName: "Rohan Verma",
      email: "rohan.overhaul@iot.edu",
      role: "participant",
    });

    const now = Date.now();
    const createRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Hack The Things",
        description: "Department-only IoT hackathon.",
        venue: "SOI Lab",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 172_800_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 80_000_000).toISOString(),
        submissionDeadline: new Date(now + 160_000_000).toISOString(),
        minTeamSize: 2,
        maxTeamSize: 4,
        eligibility: "department_only",
        allowedColleges: ["DAVV"],
        allowedDepartments: ["School of Instrumentation (SOI)"],
        requiresPayment: true,
        feeAmount: 250,
        upiId: "iotclub@upi",
        bankingName: "IoT Club DAVV",
        rubric: [{ key: "tech", label: "Tech", maxScore: 10, weight: 1 }],
        tracks: ["IoT"],
      })
      .expect(201);

    const hackathon = (createRes.body as { data: HackathonDto }).data;
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "registration_open" })
      .expect(200);

    // Stage 1: Draft saves with fewer than minTeamSize and missing enrollmentNumber/year
    const draftRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams`)
      .set("Authorization", `Bearer ${lead1.accessToken}`)
      .send({
        name: "Team Alpha",
        track: "IoT",
        needsPowerSocket: false,
        leader: {
          fullName: "Nakul Sharma",
          phone: "+91 98765 43210",
        },
        roster: [],
      })
      .expect(201);

    const team = (draftRes.body as { data: HackathonTeamDto }).data;
    expect(team.status).toBe("forming");
    expect(team.roster[0]?.college).toBe("DAVV");
    expect(team.roster[0]?.department).toBe("School of Instrumentation (SOI)");

    // Verify lowercase storage in MongoDB
    const rawDoc = await HackathonTeamModel.findById(team.id).lean();
    expect(rawDoc?.roster[0]?.fullName).toBe("nakul sharma");
    expect(rawDoc?.roster[0]?.college).toBe("davv");
    expect(rawDoc?.roster[0]?.department).toBe("school of instrumentation (soi)");
    expect(rawDoc?.roster[0]?.phone).toBe("9876543210");

    // Stage 2: Finalize blocked when < minTeamSize
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams/${team.id}/register`)
      .set("Authorization", `Bearer ${lead1.accessToken}`)
      .send({ eligibilityConfirmed: true })
      .expect(409);

    // Add teammate with missing enrollmentNumber in draft, Stage 2 still blocks missing enrollmentNumber
    await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackathon.id}/teams/${team.id}`)
      .set("Authorization", `Bearer ${lead1.accessToken}`)
      .send({
        leader: {
          fullName: "Nakul Sharma",
          enrollmentNumber: "23BTSOI001",
          phone: "9876543210",
          year: 2,
        },
        roster: [
          {
            fullName: "Nitesh Kumar",
            email: "nitesh@iot.edu",
            phone: "9876543211",
            year: 2,
          },
        ],
      })
      .expect(200);

    const missingEnrollFinalize = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams/${team.id}/register`)
      .set("Authorization", `Bearer ${lead1.accessToken}`)
      .field(
        "payload",
        JSON.stringify({
          eligibilityConfirmed: true,
          nonRefundableAccepted: true,
          utrNumber: "123456789012",
        }),
      )
      .attach("screenshot", TINY_PNG, "pay.png");
    expect(missingEnrollFinalize.status).toBe(400);
    expect(
      (missingEnrollFinalize.body as { error: { message: string } }).error
        .message,
    ).toContain("Teammate #1 (nitesh kumar): Enrollment Number is required.");

    // Complete teammate enrollmentNumber and finalize with payment screenshot
    await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackathon.id}/teams/${team.id}`)
      .set("Authorization", `Bearer ${lead1.accessToken}`)
      .send({
        roster: [
          {
            fullName: "Nitesh Kumar",
            enrollmentNumber: "23BTSOI002",
            email: "nitesh@iot.edu",
            phone: "9876543211",
            year: 2,
          },
        ],
      })
      .expect(200);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams/${team.id}/register`)
      .set("Authorization", `Bearer ${lead1.accessToken}`)
      .field(
        "payload",
        JSON.stringify({
          eligibilityConfirmed: true,
          nonRefundableAccepted: true,
          utrNumber: "123456789012",
        }),
      )
      .attach("screenshot", TINY_PNG, "pay.png")
      .expect(200);

    // Post-payment lock: participant cannot edit once finalized & pending_verification
    await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackathon.id}/teams/${team.id}`)
      .set("Authorization", `Bearer ${lead1.accessToken}`)
      .send({ name: "Team Alpha Edited" })
      .expect(403);

    // Per-event uniqueness: another team cannot reuse phone 9876543211
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams`)
      .set("Authorization", `Bearer ${lead2.accessToken}`)
      .send({
        name: "Team Beta",
        track: "IoT",
        needsPowerSocket: false,
        leader: {
          fullName: "Rohan Verma",
          phone: "9876543211",
        },
        roster: [],
      })
      .expect(409);

    // Hard-delete blocked when payment exists (409)
    await request(ctx.app)
      .delete(`/api/v1/hackathons/${hackathon.id}/teams/${team.id}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .expect(409);

    // Admin inline edit works
    const adminEditRes = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackathon.id}/teams/${team.id}/admin`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ name: "Team Alpha Fixed" })
      .expect(200);
    expect((adminEditRes.body as { data: HackathonTeamDto }).data.name).toBe(
      "Team Alpha Fixed",
    );

    // Soft-cancel frees phone, email, enrollmentNumber, and UTR
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams/${team.id}/cancel`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .expect(200);

    // Now lead2 can use phone 9876543211!
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams`)
      .set("Authorization", `Bearer ${lead2.accessToken}`)
      .send({
        name: "Team Beta",
        track: "IoT",
        needsPowerSocket: false,
        leader: {
          fullName: "Rohan Verma",
          phone: "9876543211",
        },
        roster: [],
      })
      .expect(201);
  });
});
