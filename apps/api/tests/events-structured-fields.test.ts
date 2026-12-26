import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { EventDto } from "@iot-club/shared";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Structured Event / Workshop / Competition Fields & Gating", () => {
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

  it("supports creating, editing, and gating workshop and competition structured fields with RBAC", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Organizer",
      email: "core.struct@iotclub.test",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Club Member",
      email: "member.struct@iotclub.test",
      role: "member",
    });

    const now = Date.now();
    const createRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "ESP32 Firmware Workshop",
        shortSummary: "Hands-on Wi-Fi and MQTT firmware bring-up.",
        description: "Build and flash an ESP32 telemetry node over MQTT.",
        type: "workshop",
        mode: "hybrid",
        venue: "IoT Lab",
        meetingUrl: "https://meet.iotclub.test/esp32",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 90_000_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 80_000_000).toISOString(),
        capacity: 25,
        eligibility: "Open to all B.Tech students",
        attendancePoints: 15,
        instructor: { name: "Dr. Rao", bio: "Embedded Systems Lead" },
        prerequisites: "Basic C programming",
        toolsRequired: "ESP-IDF or PlatformIO",
        resourcesUrl: "https://github.com/iotclub/esp32-workshop",
        certificateAvailable: true,
      });

    expect(createRes.status).toBe(201);
    const createdEvent = (createRes.body as { data: EventDto }).data;
    const eventId = createdEvent.id;
    expect(createdEvent.spotsLeft).toBe(25);
    expect(createdEvent.instructor).toEqual({
      name: "Dr. Rao",
      bio: "Embedded Systems Lead",
    });
    expect(createdEvent.resourcesUrl).toBe(
      "https://github.com/iotclub/esp32-workshop",
    );

    // Publish event
    const pubRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });
    expect(pubRes.status).toBe(200);

    // Unregistered member cannot see gated meetingUrl or resourcesUrl
    const memberReadBefore = await request(ctx.app)
      .get(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberReadBefore.status).toBe(200);
    const beforeDto = (memberReadBefore.body as { data: EventDto }).data;
    expect(beforeDto.meetingUrl).toBeUndefined();
    expect(beforeDto.resourcesUrl).toBeUndefined();

    // Member cannot edit event (403)
    const memberPatch = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ shortSummary: "Hacked summary" });
    expect(memberPatch.status).toBe(403);

    // Member registers -> spotsLeft decrements and gated URLs become visible
    const regRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({});
    expect(regRes.status).toBe(201);

    const memberReadAfter = await request(ctx.app)
      .get(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberReadAfter.status).toBe(200);
    const afterDto = (memberReadAfter.body as { data: EventDto }).data;
    expect(afterDto.spotsLeft).toBe(24);
    expect(afterDto.meetingUrl).toBe("https://meet.iotclub.test/esp32");
    expect(afterDto.resourcesUrl).toBe(
      "https://github.com/iotclub/esp32-workshop",
    );

    // Core updates competition fields & validates minTeamSize <= maxTeamSize
    const invalidTeamPatch = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ type: "competition", minTeamSize: 5, maxTeamSize: 2 });
    expect(invalidTeamPatch.status).toBe(400);

    const validCompPatch = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        type: "competition",
        minTeamSize: 2,
        maxTeamSize: 4,
        tracks: ["Smart Campus", "Edge AI"],
        prizes: "INR 10,000",
        rulesUrl: "https://iotclub.test/rules",
      });
    expect(validCompPatch.status).toBe(200);
    const compDto = (validCompPatch.body as { data: EventDto }).data;
    expect(compDto.tracks).toEqual(["Smart Campus", "Edge AI"]);
    expect(compDto.prizes).toBe("INR 10,000");
  });
});
