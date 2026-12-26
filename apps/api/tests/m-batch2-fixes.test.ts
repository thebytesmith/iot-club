import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { HackathonModel } from "../src/db/models/hackathon.model.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Batch 2 Fixes (M-01 & M-08)", () => {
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

  it("M-01: rejects out-of-bounds hackathon deadline updates and syncs due phases on team mutations", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Organizer",
      email: "core-m01@iot.edu",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Member Builder",
      email: "member-m01@iot.edu",
      role: "member",
    });

    const now = Date.now();
    const createRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Embedded Sprint",
        description: "Weekend embedded systems sprint.",
        venue: "IoT Lab",
        startsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 12 * 60 * 60 * 1000).toISOString(),
        submissionDeadline: new Date(now + 40 * 60 * 60 * 1000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 4,
        rubric: [{ key: "tech", label: "Tech", maxScore: 10, weight: 1 }],
      });
    expect(createRes.status).toBe(201);
    const hackId = (createRes.body as { data: { id: string } }).data.id;

    // submissionDeadline > endsAt -> 400
    const badSubmissionRes = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        submissionDeadline: new Date(now + 72 * 60 * 60 * 1000).toISOString(),
      });
    expect(badSubmissionRes.status).toBe(400);

    // registrationClosesAt > submissionDeadline -> 400
    const badRegCloseRes = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        registrationClosesAt: new Date(now + 42 * 60 * 60 * 1000).toISOString(),
      });
    expect(badRegCloseRes.status).toBe(400);

    // Open registration, then move submissionDeadline into the past in DB
    const openRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "registration_open" });
    expect(openRes.status).toBe(200);

    await HackathonModel.updateOne(
      { _id: hackId },
      { $set: { submissionDeadline: new Date(now - 60_000) } },
    );

    // Mutation entrypoint must sync due phase to judging and reject team creation
    const lateTeamRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ name: "Late Team", track: "IoT" });
    expect(lateTeamRes.status).toBe(409);
  });

  it("M-08: brand logo upload returns accurate 2MB limit error when oversized", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin User",
      email: "admin-m08@iot.edu",
      role: "admin",
    });

    const oversizedLogo = Buffer.alloc(2 * 1024 * 1024 + 128, 0x00);
    const res = await request(ctx.app)
      .post("/api/v1/home-config/logo")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .attach("image", oversizedLogo, "logo.png");

    expect(res.status).toBe(400);
    const body = res.body as { error: { message: string } };
    expect(body.error.message).toBe("Uploaded file exceeds 2MB limit");
  });
});
