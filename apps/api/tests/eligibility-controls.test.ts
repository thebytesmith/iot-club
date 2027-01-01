import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { EventDto, HackathonDto } from "@iot-club/shared";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Modular Event & Hackathon Eligibility Controls", () => {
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

  it("enforces department_only, allowedDepartments, and eligibilityConfirmed on hackathon team registration", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Organizer",
      email: "core.elig@iotclub.test",
      role: "core",
    });
    const leader = await createUserAndLogin(ctx.app, {
      fullName: "SOI Leader",
      email: "leader.elig@iotclub.test",
      role: "participant",
    });

    const now = Date.now();
    const createRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Hack The Things SOI",
        description: "Hardware build sprint for SOI students.",
        venue: "SOI Seminar Hall",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 172_800_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 80_000_000).toISOString(),
        submissionDeadline: new Date(now + 160_000_000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 4,
        eligibility: "department_only",
        eligibilityLabel: "SOI Students Only",
        eligibilityNote: "Open to School of Instrumentation students only.",
        allowedColleges: ["DAVV"],
        allowedDepartments: ["School of Instrumentation (SOI)"],
        rubric: [
          { key: "innovation", label: "Innovation", maxScore: 10, weight: 1 },
        ],
        tracks: ["IoT"],
      });

    expect(createRes.status).toBe(201);
    const hackathon = (createRes.body as { data: HackathonDto }).data;
    expect(hackathon.eligibility).toBe("department_only");
    expect(hackathon.eligibilityLabel).toBe("SOI Students Only");
    expect(hackathon.allowedDepartments).toEqual([
      "School of Instrumentation (SOI)",
    ]);

    const publishRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "registration_open" });
    expect(publishRes.status).toBe(200);

    // Reject non-matching department on leader with actionable error
    const badDeptRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({
        name: "Wrong Dept Team",
        track: "IoT",
        needsPowerSocket: false,
        leader: {
          fullName: "SOI Leader",
          phone: "9876543210",
          department: "Computer Science",
        },
        roster: [],
      });
    expect(badDeptRes.status).toBe(400);
    expect((badDeptRes.body as { error: { message: string } }).error.message).toContain(
      "School of Instrumentation (SOI)",
    );
    expect((badDeptRes.body as { error: { message: string } }).error.message).toContain(
      "Team Leader",
    );

    // Reject non-matching department on Teammate #1 with actionable error
    const badTeammateRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({
        name: "Bad Teammate Team",
        track: "IoT",
        needsPowerSocket: false,
        leader: {
          fullName: "SOI Leader",
          phone: "9876543210",
          department: "School of Instrumentation (SOI)",
        },
        roster: [
          {
            fullName: "Teammate One",
            email: "t1@iotclub.test",
            phone: "9876543211",
            department: "Mechanical",
          },
        ],
      });
    expect(badTeammateRes.status).toBe(400);
    expect(
      (badTeammateRes.body as { error: { message: string } }).error.message,
    ).toContain("Teammate #1");

    // Create 3-member team with case-insensitive + omitted department (auto-applied)
    const goodTeamRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({
        name: "SOI Builders",
        track: "IoT",
        needsPowerSocket: false,
        leader: {
          fullName: "SOI Leader",
          enrollmentNumber: "23BTSOI001",
          phone: "9876543210",
          department: "school of instrumentation (soi)",
          year: 2,
        },
        roster: [
          {
            fullName: "Teammate One",
            enrollmentNumber: "23BTSOI002",
            email: "mate1@iotclub.test",
            phone: "9876543211",
            year: 2,
          },
          {
            fullName: "Teammate Two",
            enrollmentNumber: "23BTSOI003",
            email: "mate2@iotclub.test",
            phone: "9876543212",
            department: "SCHOOL OF INSTRUMENTATION (SOI)",
            year: 3,
          },
        ],
      });
    expect(goodTeamRes.status).toBe(201);
    const createdTeam = (
      goodTeamRes.body as {
        data: { id: string; roster: Array<{ college?: string; department?: string }> };
      }
    ).data;
    expect(
      createdTeam.roster.every(
        (m) =>
          m.college === "DAVV" &&
          m.department === "School of Instrumentation (SOI)",
      ),
    ).toBe(true);
    const teamId = createdTeam.id;

    // Reject missing eligibilityConfirmed
    const missingConfirmRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams/${teamId}/register`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({});
    expect(missingConfirmRes.status).toBe(400);

    // Succeed with eligibilityConfirmed: true
    const confirmRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackathon.id}/teams/${teamId}/register`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ eligibilityConfirmed: true });
    expect(confirmRes.status).toBe(200);
  });

  it("enforces members_only, allowedDepartments, and backwards-compatible open events", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Organizer",
      email: "core.ev@iotclub.test",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Club Member",
      email: "member.ev@iotclub.test",
      role: "member",
    });
    const participant = await createUserAndLogin(ctx.app, {
      fullName: "External Participant",
      email: "part.ev@iotclub.test",
      role: "participant",
    });

    const now = Date.now();
    const baseWindow = {
      description: "Hands-on IoT lab workshop for students.",
      type: "workshop",
      mode: "in_person",
      venue: "IoT Lab",
      startsAt: new Date(now + 86_400_000).toISOString(),
      endsAt: new Date(now + 90_000_000).toISOString(),
      registrationOpensAt: new Date(now - 3_600_000).toISOString(),
      registrationClosesAt: new Date(now + 80_000_000).toISOString(),
    };

    // 1. members_only event
    const membersOnlyRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        ...baseWindow,
        title: "Members Only Lab",
        eligibility: "members_only",
      });
    expect(membersOnlyRes.status).toBe(201);
    const membersOnlyEvent = (membersOnlyRes.body as { data: EventDto }).data;

    await request(ctx.app)
      .post(`/api/v1/events/${membersOnlyEvent.id}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });

    // Unauthenticated visitor rejected with 403
    const unauthRes = await request(ctx.app)
      .post(`/api/v1/events/${membersOnlyEvent.id}/participate`)
      .send({
        fullName: "Visitor",
        email: "visitor@iotclub.test",
        password: "StrongPassword123",
        eligibilityConfirmed: true,
      });
    expect(unauthRes.status).toBe(403);

    // Participant role rejected with 403
    const partRes = await request(ctx.app)
      .post(`/api/v1/events/${membersOnlyEvent.id}/register`)
      .set("Authorization", `Bearer ${participant.accessToken}`)
      .send({ eligibilityConfirmed: true });
    expect(partRes.status).toBe(403);

    // Approved member succeeds with required members_only fields
    const memRes = await request(ctx.app)
      .post(`/api/v1/events/${membersOnlyEvent.id}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({
        eligibilityConfirmed: true,
        enrollmentNumber: "23BTIOT01",
        college: "DAVV",
        department: "SOI",
        branch: "IoT",
        year: 2,
        phone: "9876543210",
      });
    expect(memRes.status).toBe(201);

    // 2. Open event without new fields still registers without eligibilityConfirmed
    const openRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        ...baseWindow,
        title: "Open Workshop",
      });
    expect(openRes.status).toBe(201);
    const openEvent = (openRes.body as { data: EventDto }).data;

    await request(ctx.app)
      .post(`/api/v1/events/${openEvent.id}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });

    const openRegRes = await request(ctx.app)
      .post(`/api/v1/events/${openEvent.id}/register`)
      .set("Authorization", `Bearer ${participant.accessToken}`)
      .send({});
    expect(openRegRes.status).toBe(201);
  });
});
