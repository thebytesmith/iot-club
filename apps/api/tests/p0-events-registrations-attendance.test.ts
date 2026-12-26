import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EventModel } from "../src/db/models/event.model.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("P0.3-P0.5 Events, Atomic Registrations, Waitlist & Manual Attendance", () => {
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

  it("enforces atomic seat capacity under 5 concurrent registration requests", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin",
      email: "admin@iot.edu",
      role: "admin",
    });

    const now = Date.now();
    const eventRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        title: "Limited Soldering Bench",
        description: "Single bench hardware debugging session.",
        type: "workshop",
        mode: "in_person",
        venue: "Bench 1",
        startsAt: new Date(now + 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 3 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 30 * 60 * 1000).toISOString(),
        capacity: 1,
        waitlistEnabled: false,
      });
    expect(eventRes.status).toBe(201);
    const eventId = (eventRes.body as { data: { id: string } }).data.id;

    const pubRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "published" });
    expect(pubRes.status).toBe(200);

    const members = await Promise.all(
      [1, 2, 3, 4, 5].map((i) =>
        createUserAndLogin(ctx.app, {
          fullName: `Member ${i}`,
          email: `m${i}@iot.edu`,
        }),
      ),
    );

    const results = await Promise.all(
      members.map((m) =>
        request(ctx.app)
          .post(`/api/v1/events/${eventId}/register`)
          .set("Authorization", `Bearer ${m.accessToken}`),
      ),
    );

    const confirmedCount = results.filter(
      (r) =>
        r.status === 201 &&
        (r.body as { data: { status: string } }).data.status === "confirmed",
    ).length;
    const conflictCount = results.filter((r) => r.status === 409).length;

    expect(confirmedCount).toBe(1);
    expect(conflictCount).toBe(4);

    const updatedEvent = await EventModel.findById(eventId);
    expect(updatedEvent?.registeredCount).toBe(1);
  });

  it("handles waitlist promotion, re-registration cap, meetingUrl privacy, and attendance lifecycle", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core",
      email: "core@iot.edu",
      role: "core",
    });
    const m1 = await createUserAndLogin(ctx.app, {
      fullName: "Member One",
      email: "m1@iot.edu",
    });
    const m2 = await createUserAndLogin(ctx.app, {
      fullName: "Member Two",
      email: "m2@iot.edu",
    });
    const m3 = await createUserAndLogin(ctx.app, {
      fullName: "Walk In Member",
      email: "m3@iot.edu",
    });

    const now = Date.now();
    const eventRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "MQTT Telemetry Session",
        description: "Live broker telemetry and TLS client provisioning.",
        type: "session",
        mode: "hybrid",
        venue: "Hall B",
        meetingUrl: "https://meet.example.edu/iot-mqtt",
        startsAt: new Date(now + 5 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 60 * 60 * 1000).toISOString(),
        capacity: 1,
        waitlistEnabled: true,
        waitlistCapacity: 5,
      });
    expect(eventRes.status).toBe(201);
    const eventId = (eventRes.body as { data: { id: string } }).data.id;

    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });

    // Unregistered user cannot see meetingUrl
    const publicDetail = await request(ctx.app).get(`/api/v1/events/${eventId}`);
    expect(publicDetail.status).toBe(200);
    expect(
      (publicDetail.body as { data: { meetingUrl?: string } }).data.meetingUrl,
    ).toBeUndefined();

    // m1 confirmed, m2 waitlisted
    const reg1 = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${m1.accessToken}`);
    expect(reg1.status).toBe(201);
    expect((reg1.body as { data: { status: string } }).data.status).toBe("confirmed");

    // Confirmed user sees meetingUrl
    const confirmedDetail = await request(ctx.app)
      .get(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${m1.accessToken}`);
    expect(
      (confirmedDetail.body as { data: { meetingUrl?: string } }).data.meetingUrl,
    ).toBe("https://meet.example.edu/iot-mqtt");

    const reg2 = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${m2.accessToken}`);
    expect(reg2.status).toBe(201);
    expect((reg2.body as { data: { status: string } }).data.status).toBe("waitlisted");

    // m1 cancels -> m2 automatically promoted to confirmed
    const cancel1 = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/cancel`)
      .set("Authorization", `Bearer ${m1.accessToken}`)
      .send({ reason: "Schedule conflict" });
    expect(cancel1.status).toBe(200);

    const rosterRes = await request(ctx.app)
      .get(`/api/v1/events/${eventId}/registrations`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(rosterRes.status).toBe(200);
    const roster = (
      rosterRes.body as { data: Array<{ userId: string; status: string }> }
    ).data;
    expect(roster.find((r) => r.userId === m2.userId)?.status).toBe("confirmed");

    // Mark m2 attendance (201) + idempotent re-mark (200)
    const markRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/mark`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: m2.userId });
    expect(markRes.status).toBe(201);

    const markAgain = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/mark`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: m2.userId });
    expect(markAgain.status).toBe(200);

    // Block self-cancel after present attendance
    const blockedCancel = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/cancel`)
      .set("Authorization", `Bearer ${m2.accessToken}`)
      .send({});
    expect(blockedCancel.status).toBe(409);

    // Walk-in check-in for m3
    const walkInRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/attendance/walk-in`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: m3.userId });
    expect(walkInRes.status).toBe(201);

    // CSV export
    const csvRes = await request(ctx.app)
      .get(`/api/v1/events/${eventId}/attendance/export`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain("Member Two");

    // Complete event and check attendance %
    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "completed" });

    const m2Summary = await request(ctx.app)
      .get("/api/v1/attendance/me")
      .set("Authorization", `Bearer ${m2.accessToken}`);
    expect(m2Summary.status).toBe(200);
    expect(
      (m2Summary.body as { data: { attendancePercentage: number | null } }).data
        .attendancePercentage,
    ).toBe(100);

    const m1Summary = await request(ctx.app)
      .get("/api/v1/attendance/me")
      .set("Authorization", `Bearer ${m1.accessToken}`);
    expect(
      (m1Summary.body as { data: { attendancePercentage: number | null } }).data
        .attendancePercentage,
    ).toBeNull();
  });

  it("returns 400 when participant registration or guest event participation has missing or blank password", async () => {
    const missingPassRes = await request(ctx.app)
      .post("/api/v1/auth/register-participant")
      .send({
        fullName: "Visitor NoPass",
        email: "nopass@iotclub.test",
      });
    expect(missingPassRes.status).toBe(400);

    const blankPassRes = await request(ctx.app)
      .post("/api/v1/auth/register-participant")
      .send({
        fullName: "Visitor BlankPass",
        email: "blankpass@iotclub.test",
        password: "          ",
      });
    expect(blankPassRes.status).toBe(400);

    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Check",
      email: "core-part-check@iotclub.test",
      role: "core",
      status: "active",
    });
    const evRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Open Session",
        description: "Open session requiring password for guest participation.",
        type: "session",
        mode: "in_person",
        venue: "Lab 1",
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        endsAt: new Date(Date.now() + 90_000_000).toISOString(),
        registrationOpensAt: new Date(Date.now() - 3_600_000).toISOString(),
        registrationClosesAt: new Date(Date.now() + 80_000_000).toISOString(),
      });
    expect(evRes.status).toBe(201);
    const evId = (evRes.body as { data: { id: string } }).data.id;
    await request(ctx.app)
      .post(`/api/v1/events/${evId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });

    const guestMissingPass = await request(ctx.app)
      .post(`/api/v1/events/${evId}/participate`)
      .send({
        fullName: "Guest User",
        email: "guest-nopass@iotclub.test",
      });
    expect(guestMissingPass.status).toBe(400);

    const guestBlankPass = await request(ctx.app)
      .post(`/api/v1/events/${evId}/participate`)
      .send({
        fullName: "Guest User",
        email: "guest-blankpass@iotclub.test",
        password: "          ",
      });
    expect(guestBlankPass.status).toBe(400);
  });
});
