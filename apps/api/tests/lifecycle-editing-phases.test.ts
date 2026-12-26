import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EventModel } from "../src/db/models/event.model.js";
import { HackathonModel } from "../src/db/models/hackathon.model.js";
import {
  backfillRequiredEventFields,
  computeTargetEventStatus,
  syncDueEventPhases,
} from "../src/services/event.service.js";
import {
  computeTargetHackathonStatus,
  syncDueHackathonPhases,
} from "../src/services/hackathon.service.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Lifecycle Editing & Time-Based Phase Transitions", () => {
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

  it("allows editing all fields in draft for events, hackathons, and projects, and editing times on published events", async () => {
    const core = await createUserAndLogin(ctx.app, {
      role: "core",
      email: "core-life@iot.edu",
      fullName: "Core Organizer",
    });
    const member = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "member-life@iot.edu",
      fullName: "Member Proposer",
    });

    const now = Date.now();

    // 1. Draft Event: edit all creation fields
    const evRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Initial Draft Event",
        description: "Initial draft event description text.",
        type: "workshop",
        mode: "in_person",
        venue: "Room 101",
        startsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 4 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 60 * 60 * 1000).toISOString(),
        capacity: 30,
        attendancePoints: 10,
      });
    expect(evRes.status).toBe(201);
    const eventId = (evRes.body as { data: { id: string } }).data.id;

    const evPatchDraft = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Updated Draft Event",
        description: "Updated draft event description text.",
        type: "seminar",
        mode: "hybrid",
        venue: "Auditorium A",
        meetingUrl: "https://meet.example.com/iot-room",
        startsAt: new Date(now + 3 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 5 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 30 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        capacity: 50,
        waitlistEnabled: true,
        waitlistCapacity: 15,
        attendancePoints: 25,
        isPublic: false,
      });
    expect(evPatchDraft.status).toBe(200);
    const patchedDraft = (
      evPatchDraft.body as { data: { title: string; type: string; mode: string; capacity: number; attendancePoints: number } }
    ).data;
    expect(patchedDraft.title).toBe("Updated Draft Event");
    expect(patchedDraft.type).toBe("seminar");
    expect(patchedDraft.mode).toBe("hybrid");
    expect(patchedDraft.capacity).toBe(50);
    expect(patchedDraft.attendancePoints).toBe(25);

    // Publish event, then edit times on published event
    const pubRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });
    expect(pubRes.status).toBe(200);

    const newStart = new Date(now + 6 * 60 * 60 * 1000).toISOString();
    const newEnd = new Date(now + 8 * 60 * 60 * 1000).toISOString();
    const newRegClose = new Date(now + 5 * 60 * 60 * 1000).toISOString();
    const evPatchPubTime = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        startsAt: newStart,
        endsAt: newEnd,
        registrationClosesAt: newRegClose,
      });
    expect(evPatchPubTime.status).toBe(200);
    expect(
      (evPatchPubTime.body as { data: { startsAt: string } }).data.startsAt,
    ).toBe(newStart);

    // Invalid time range on published event fails with 400
    const badTime = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        startsAt: newEnd,
        endsAt: newStart,
      });
    expect(badTime.status).toBe(400);

    // 2. Draft Hackathon: edit all creation fields
    const hackRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Draft Hackathon",
        description: "Initial draft hackathon description.",
        venue: "IoT Lab",
        startsAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 20 * 60 * 60 * 1000).toISOString(),
        submissionDeadline: new Date(now + 44 * 60 * 60 * 1000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 4,
        rubric: [{ key: "tech", label: "Tech", maxScore: 10, weight: 1 }],
      });
    expect(hackRes.status).toBe(201);
    const hackId = (hackRes.body as { data: { id: string } }).data.id;

    const hackPatch = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Updated Draft Hackathon",
        description: "Updated draft hackathon description.",
        minTeamSize: 2,
        maxTeamSize: 5,
        rubric: [
          { key: "hardware", label: "Hardware", maxScore: 20, weight: 2 },
        ],
      });
    expect(hackPatch.status).toBe(200);
    expect(
      (hackPatch.body as { data: { minTeamSize: number; maxTeamSize: number } })
        .data.minTeamSize,
    ).toBe(2);

    // 3. Draft Project: edit all creation fields
    const projRes = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({
        title: "Draft Sensor Node",
        summary: "Initial summary for draft sensor node.",
        description: "Detailed technical description for draft sensor node.",
        tags: ["esp32"],
        submitForApproval: false,
      });
    expect(projRes.status).toBe(201);
    const projId = (projRes.body as { data: { id: string } }).data.id;

    const projPatch = await request(ctx.app)
      .patch(`/api/v1/projects/${projId}`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({
        title: "Updated Sensor Node",
        tags: ["esp32", "lorawan"],
        repositoryUrl: "https://github.com/iot-club/sensor-node",
        demoUrl: "https://demo.iot-club.org/sensor",
      });
    expect(projPatch.status).toBe(200);
    expect(
      (projPatch.body as { data: { tags: string[] } }).data.tags,
    ).toEqual(["esp32", "lorawan"]);
  });

  it("computes and syncs time-based phase transitions across boundary timestamps", async () => {
    const core = await createUserAndLogin(ctx.app, {
      role: "core",
      email: "core-phase@iot.edu",
      fullName: "Phase Core",
    });

    const t0 = new Date("2026-06-01T10:00:00.000Z");
    const tStart = new Date("2026-06-02T10:00:00.000Z");
    const tRegClose = new Date("2026-06-02T10:00:00.000Z");
    const tSubDeadline = new Date("2026-06-03T10:00:00.000Z");
    const tEnd = new Date("2026-06-03T12:00:00.000Z");

    // Unit boundary checks for Event
    expect(computeTargetEventStatus("draft", tEnd, new Date("2026-06-04T00:00:00.000Z"))).toBe("draft");
    expect(computeTargetEventStatus("published", tEnd, new Date("2026-06-03T11:59:59.000Z"))).toBe("published");
    expect(computeTargetEventStatus("published", tEnd, tEnd)).toBe("completed");

    // Unit boundary checks for Hackathon
    expect(
      computeTargetHackathonStatus(
        "draft",
        { startsAt: tStart, registrationClosesAt: tRegClose, submissionDeadline: tSubDeadline },
        new Date("2026-06-04T00:00:00.000Z"),
      ),
    ).toBe("draft");
    expect(
      computeTargetHackathonStatus(
        "registration_open",
        { startsAt: tStart, registrationClosesAt: tRegClose, submissionDeadline: tSubDeadline },
        t0,
      ),
    ).toBe("registration_open");
    expect(
      computeTargetHackathonStatus(
        "registration_open",
        { startsAt: tStart, registrationClosesAt: tRegClose, submissionDeadline: tSubDeadline },
        tStart,
      ),
    ).toBe("in_progress");
    expect(
      computeTargetHackathonStatus(
        "in_progress",
        { startsAt: tStart, registrationClosesAt: tRegClose, submissionDeadline: tSubDeadline },
        tSubDeadline,
      ),
    ).toBe("judging");

    // Integration: past-end published event auto-syncs to completed on read
    const pastEvent = await EventModel.create({
      title: "Past Published Event",
      slug: "past-published-event",
      description: "Should auto-transition to completed.",
      type: "workshop",
      mode: "online",
      venue: "Online",
      startsAt: t0,
      endsAt: tStart,
      registrationOpensAt: new Date("2026-05-31T10:00:00.000Z"),
      registrationClosesAt: t0,
      status: "published",
      isPublic: true,
      createdBy: core.userId,
    });

    await syncDueEventPhases(new Date("2026-06-02T11:00:00.000Z"));
    const evDetail = await request(ctx.app)
      .get(`/api/v1/events/${pastEvent._id.toString()}`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(evDetail.status).toBe(200);
    expect((evDetail.body as { data: { status: string } }).data.status).toBe(
      "completed",
    );

    // Integration: past-submissionDeadline registration_open hackathon auto-syncs to judging
    const pastHack = await HackathonModel.create({
      title: "Past Open Hackathon",
      slug: "past-open-hackathon",
      description: "Should auto-transition to judging.",
      venue: "IoT Lab",
      status: "registration_open",
      startsAt: tStart,
      endsAt: tEnd,
      registrationOpensAt: t0,
      registrationClosesAt: tRegClose,
      submissionDeadline: tSubDeadline,
      minTeamSize: 1,
      maxTeamSize: 4,
      rubric: [{ key: "tech", label: "Tech", maxScore: 10, weight: 1 }],
      createdBy: core.userId,
    });

    await syncDueHackathonPhases(new Date("2026-06-03T11:00:00.000Z"));
    const hackDetail = await request(ctx.app)
      .get(`/api/v1/hackathons/${pastHack._id.toString()}`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(hackDetail.status).toBe(200);
    expect(
      (hackDetail.body as { data: { hackathon: { status: string } } }).data
        .hackathon.status,
    ).toBe("judging");
  });

  it("allows core to manage events and hackathons while limiting content deletion to admins", async () => {
    const core = await createUserAndLogin(ctx.app, {
      role: "core",
      email: "core-rbac@iot.edu",
      fullName: "Core RBAC",
    });
    const admin = await createUserAndLogin(ctx.app, {
      role: "admin",
      email: "admin-rbac@iot.edu",
      fullName: "Admin RBAC",
    });
    const member = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "member-rbac@iot.edu",
      fullName: "Member RBAC",
    });
    const now = Date.now();
    const eventPayload = {
      title: "Core Managed Event",
      description: "Core staff manage this event.",
      type: "workshop",
      mode: "in_person",
      venue: "IoT Lab",
      startsAt: new Date(now + 3_600_000).toISOString(),
      endsAt: new Date(now + 7_200_000).toISOString(),
      registrationOpensAt: new Date(now - 3_600_000).toISOString(),
      registrationClosesAt: new Date(now + 1_800_000).toISOString(),
    };
    const eventRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send(eventPayload);
    expect(eventRes.status).toBe(201);
    const eventId = (eventRes.body as { data: { id: string } }).data.id;
    const eventPatch = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ title: "Updated Core Event" });
    expect(eventPatch.status).toBe(200);
    expect(
      (
        await request(ctx.app)
          .post("/api/v1/events")
          .set("Authorization", `Bearer ${member.accessToken}`)
          .send({ ...eventPayload, title: "Member Event" })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(ctx.app)
          .patch(`/api/v1/events/${eventId}`)
          .set("Authorization", `Bearer ${member.accessToken}`)
          .send({ title: "Unauthorized Event Edit" })
      ).status,
    ).toBe(403);

    const hackathonPayload = {
      title: "Core Managed Hackathon",
      description: "Core staff manage this hackathon.",
      venue: "IoT Innovation Lab, Block A",
      startsAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
      endsAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
      registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
      registrationClosesAt: new Date(now + 20 * 60 * 60 * 1000).toISOString(),
      submissionDeadline: new Date(now + 44 * 60 * 60 * 1000).toISOString(),
      minTeamSize: 1,
      maxTeamSize: 4,
      rubric: [{ key: "impact", label: "Impact", maxScore: 10, weight: 1 }],
    };
    const hackathonRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send(hackathonPayload);
    expect(hackathonRes.status).toBe(201);
    const hackathonData = (
      hackathonRes.body as { data: { id: string; venue?: string } }
    ).data;
    expect(hackathonData.venue).toBe(hackathonPayload.venue);
    const hackathonId = hackathonData.id;
    const hackathonPatch = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackathonId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Updated Core Hackathon",
        venue: "Engineering Hall 2",
      });
    expect(hackathonPatch.status).toBe(200);
    expect(
      (hackathonPatch.body as { data: { venue?: string } }).data.venue,
    ).toBe("Engineering Hall 2");
    expect(
      (
        await request(ctx.app)
          .post("/api/v1/hackathons")
          .set("Authorization", `Bearer ${member.accessToken}`)
          .send({ ...hackathonPayload, title: "Member Hackathon" })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(ctx.app)
          .patch(`/api/v1/hackathons/${hackathonId}`)
          .set("Authorization", `Bearer ${member.accessToken}`)
          .send({ title: "Unauthorized Hackathon Edit" })
      ).status,
    ).toBe(403);

    const coreEventDelete = await request(ctx.app)
      .delete(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreEventDelete.status).toBe(403);
    const memberEventDelete = await request(ctx.app)
      .delete(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberEventDelete.status).toBe(403);
    const adminEventDelete = await request(ctx.app)
      .delete(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(adminEventDelete.status).toBe(200);

    const coreHackathonDelete = await request(ctx.app)
      .delete(`/api/v1/hackathons/${hackathonId}`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreHackathonDelete.status).toBe(403);
    const memberHackathonDelete = await request(ctx.app)
      .delete(`/api/v1/hackathons/${hackathonId}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberHackathonDelete.status).toBe(403);
    const adminHackathonDelete = await request(ctx.app)
      .delete(`/api/v1/hackathons/${hackathonId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(adminHackathonDelete.status).toBe(200);
  });

  it("rejects events missing venue or registrationOpensAt and idempotently backfills legacy event docs", async () => {
    const core = await createUserAndLogin(ctx.app, {
      role: "core",
      email: "core-backfill@iot.edu",
      fullName: "Core Backfill",
    });

    const now = Date.now();
    const missingVenueRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Missing Venue Online Event",
        description: "Testing required venue even for online events.",
        type: "session",
        mode: "online",
        startsAt: new Date(now + 7_200_000).toISOString(),
        endsAt: new Date(now + 10_800_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 3_600_000).toISOString(),
      });
    expect(missingVenueRes.status).toBe(400);

    const missingOpensRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Missing Opens Event",
        description: "Testing required registrationOpensAt on events.",
        type: "workshop",
        mode: "in_person",
        venue: "IoT Lab",
        startsAt: new Date(now + 7_200_000).toISOString(),
        endsAt: new Date(now + 10_800_000).toISOString(),
        registrationClosesAt: new Date(now + 3_600_000).toISOString(),
      });
    expect(missingOpensRes.status).toBe(400);

    // Insert legacy documents bypassing Mongoose validation to verify idempotent backfill
    await EventModel.collection.insertMany([
      {
        title: "Legacy Online Event",
        slug: "legacy-online-event",
        description: "Legacy online event without venue or registrationOpensAt.",
        type: "session",
        mode: "online",
        startsAt: new Date(now + 7_200_000),
        endsAt: new Date(now + 10_800_000),
        registrationClosesAt: new Date(now + 3_600_000),
        capacity: null,
        registeredCount: 0,
        waitlistEnabled: false,
        waitlistCapacity: null,
        attendancePoints: 0,
        requiresPayment: false,
        status: "published",
        isPublic: true,
        createdBy: core.userId,
        coOrganizers: [],
        createdAt: new Date(now - 60_000),
        updatedAt: new Date(now - 60_000),
      },
      {
        title: "Legacy In-Person Event",
        slug: "legacy-in-person-event",
        description: "Legacy in-person event without venue or registrationOpensAt.",
        type: "workshop",
        mode: "in_person",
        startsAt: new Date(now + 7_200_000),
        endsAt: new Date(now + 10_800_000),
        registrationClosesAt: new Date(now + 3_600_000),
        capacity: null,
        registeredCount: 0,
        waitlistEnabled: false,
        waitlistCapacity: null,
        attendancePoints: 0,
        requiresPayment: false,
        status: "published",
        isPublic: true,
        createdBy: core.userId,
        coOrganizers: [],
        createdAt: new Date(now - 60_000),
        updatedAt: new Date(now - 60_000),
      },
    ]);

    const firstRun = await backfillRequiredEventFields();
    expect(firstRun.updatedCount).toBe(2);

    const secondRun = await backfillRequiredEventFields();
    expect(secondRun.updatedCount).toBe(0);

    const onlineDoc = await EventModel.findOne({ slug: "legacy-online-event" }).lean();
    const inPersonDoc = await EventModel.findOne({ slug: "legacy-in-person-event" }).lean();
    expect(onlineDoc?.venue).toBe("Online");
    expect(inPersonDoc?.venue).toBe("TBA");
    expect(onlineDoc?.registrationOpensAt).toBeInstanceOf(Date);
    expect(inPersonDoc?.registrationOpensAt).toBeInstanceOf(Date);
  });
});
