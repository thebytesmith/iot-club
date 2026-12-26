import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type {
  EventDto,
  HackathonDto,
  HackathonTeamDto,
  ProjectDto,
} from "@iot-club/shared";

const PNG_1X1_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Events, Hackathons & Projects Extended Fields", () => {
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

  it("enforces registrationOpensAt on register/participate and persists instructor.org", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Organizer",
      email: "core.ev@iotclub.test",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Member One",
      email: "member.ev@iotclub.test",
      role: "member",
    });

    const now = Date.now();
    const createRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "ESP32 FreeRTOS Workshop",
        description: "Hands-on multitasking on ESP32 microcontrollers.",
        type: "workshop",
        mode: "in_person",
        venue: "IoT Lab",
        startsAt: new Date(now + 172_800_000).toISOString(),
        endsAt: new Date(now + 180_000_000).toISOString(),
        registrationOpensAt: new Date(now + 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 86_400_000).toISOString(),
        instructor: {
          name: "Dr. Rao",
          org: "Embedded Systems Lab",
          bio: "Firmware architect",
        },
        hardwareProvided: "ESP32-S3 DevKit",
        certificateAvailable: true,
      })
      .expect(201);

    const event = (createRes.body as { data: EventDto }).data;
    expect(event.instructor?.org).toBe("Embedded Systems Lab");

    await request(ctx.app)
      .post(`/api/v1/events/${event.id}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" })
      .expect(200);

    await request(ctx.app)
      .post(`/api/v1/events/${event.id}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({})
      .expect(409);

    await request(ctx.app)
      .post(`/api/v1/events/${event.id}/participate`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({})
      .expect(409);

    // Core organizer is blocked (403) on all personal/participation endpoints
    for (const [method, url] of [
      ["post", `/api/v1/events/${event.id}/register`],
      ["post", `/api/v1/events/${event.id}/participate`],
      ["post", `/api/v1/events/${event.id}/cancel`],
      ["get", `/api/v1/events/${event.id}/qr-ticket`],
      ["get", "/api/v1/registrations/me"],
      ["get", "/api/v1/attendance/me"],
      ["get", "/api/v1/points/me"],
      ["get", "/api/v1/badges/me"],
      ["get", "/api/v1/projects/invites/me"],
    ] as const) {
      const agent = request(ctx.app);
      const res = await agent[method](url)
        .set("Authorization", `Bearer ${core.accessToken}`)
        .send({});
      expect(res.status, `${method.toUpperCase()} ${url} for core`).toBe(403);
    }
  });

  it("supports hackathon extended fields, paymentConfig, submissionRequirements, and RBAC/validation", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Staff",
      email: "core.hack@iotclub.test",
      role: "core",
    });
    const member1 = await createUserAndLogin(ctx.app, {
      fullName: "Team Leader",
      email: "lead.hack@iotclub.test",
      role: "member",
    });
    const member2 = await createUserAndLogin(ctx.app, {
      fullName: "Teammate",
      email: "mate.hack@iotclub.test",
      role: "member",
    });

    const now = Date.now();
    const basePayload = {
      title: "IoT Edge Sprint",
      description: "Build low-power connected sensing prototypes.",
      venue: "IoT Lab",
      startsAt: new Date(now + 3_600_000).toISOString(),
      endsAt: new Date(now + 172_800_000).toISOString(),
      registrationOpensAt: new Date(now - 3_600_000).toISOString(),
      registrationClosesAt: new Date(now + 86_400_000).toISOString(),
      submissionDeadline: new Date(now + 150_000_000).toISOString(),
      minTeamSize: 1,
      maxTeamSize: 3,
      rubric: [
        { key: "hardware", label: "Hardware", maxScore: 10, weight: 2 },
        { key: "firmware", label: "Firmware", maxScore: 10, weight: 1 },
      ],
      requiresPayment: true,
      feeAmount: 250,
      upiId: "iotclub@upi",
      bankingName: "IoT Club",
      tracks: ["Edge AI", "Edge AI", "LoRaWAN"],
      trackDescriptions: {
        "Edge AI": "On-device TinyML inference and anomaly detection.",
        LoRaWAN: "Long-range telemetry nodes and gateways.",
      },
      schedule: [
        {
          time: "09:00 AM",
          title: "Kickoff & Bench Check",
          detail: "Hardware verification and track briefing.",
        },
      ],
      problemStatements: [
        {
          track: "Edge AI",
          title: "Anomaly Detection",
          description: "Detect motor vibration anomalies on-device.",
        },
      ],
      prizes: "1st Place: INR 10,000",
      rulesUrl: "https://iotclub.example.com/rules",
      contactInfo: {
        name: "Hack Desk",
        email: "hack@iotclub.test",
      },
      submissionRequirements: {
        requireRepoUrl: false,
        requireDemoUrl: true,
        requirePitchDeckUrl: true,
      },
    };

    // 401 unauthenticated & 403 member
    await request(ctx.app)
      .post("/api/v1/hackathons")
      .send(basePayload)
      .expect(401);
    await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${member1.accessToken}`)
      .send(basePayload)
      .expect(403);

    // 400 validation: non-https rulesUrl, extra field, mongo operator
    await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ ...basePayload, rulesUrl: "http://insecure.example.com" })
      .expect(400);
    await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ ...basePayload, unexpectedExtra: true })
      .expect(400);
    await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ ...basePayload, $where: "1==1" })
      .expect(400);

    // 201 create & deduplicate tracks
    const createdRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send(basePayload)
      .expect(201);
    const hack = (createdRes.body as { data: HackathonDto }).data;
    expect(hack.tracks).toEqual(["Edge AI", "LoRaWAN"]);
    expect(hack.trackDescriptions).toEqual({
      "Edge AI": "On-device TinyML inference and anomaly detection.",
      LoRaWAN: "Long-range telemetry nodes and gateways.",
    });
    expect(hack.schedule).toEqual([
      {
        time: "09:00 AM",
        title: "Kickoff & Bench Check",
        detail: "Hardware verification and track briefing.",
      },
    ]);
    expect(hack.requiresPayment).toBe(true);
    expect(hack.submissionRequirements).toEqual({
      requireRepoUrl: false,
      requireDemoUrl: true,
      requirePitchDeckUrl: true,
    });

    // Open registration
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "registration_open" })
      .expect(200);

    // Missing track -> 400; invalid track -> 400; valid track + projectType + needsPowerSocket -> 201
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams`)
      .set("Authorization", `Bearer ${member1.accessToken}`)
      .send({ name: "No Track Team" })
      .expect(400);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams`)
      .set("Authorization", `Bearer ${member1.accessToken}`)
      .send({ name: "Wrong Track Team", track: "Blockchain" })
      .expect(400);

    // Create team & paid registration
    const teamRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams`)
      .set("Authorization", `Bearer ${member1.accessToken}`)
      .send({
        name: "Node Builders",
        track: "Edge AI",
        projectType: "hardware",
        needsPowerSocket: true,
      })
      .expect(201);
    const createdTeam = (teamRes.body as { data: HackathonTeamDto }).data;
    expect(createdTeam.track).toBe("Edge AI");
    expect(createdTeam.projectType).toBe("hardware");
    expect(createdTeam.needsPowerSocket).toBe(true);
    const teamId = createdTeam.id;
    const leaderMemberId = createdTeam.members[0]?.id ?? "";

    // Team check-in toggle by core
    await request(ctx.app)
      .post(
        `/api/v1/hackathons/${hack.id}/teams/${teamId}/members/${leaderMemberId}/check-in`,
      )
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ checkedIn: true })
      .expect(200);

    // Missing UTR -> 400
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${teamId}/register`)
      .set("Authorization", `Bearer ${member1.accessToken}`)
      .send({ nonRefundableAccepted: true })
      .expect(400);

    // Valid UTR + multipart screenshot -> 200 & pending_verification
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${teamId}/register`)
      .set("Authorization", `Bearer ${member1.accessToken}`)
      .field(
        "payload",
        JSON.stringify({
          utrNumber: "987654321012",
          nonRefundableAccepted: true,
        }),
      )
      .attach("screenshot", PNG_1X1_BUFFER, "team-receipt.png")
      .expect(200);

    // 403 member cannot verify payment, 200 core can verify
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${teamId}/payment/verify`)
      .set("Authorization", `Bearer ${member2.accessToken}`)
      .send({ action: "confirm" })
      .expect(403);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/teams/${teamId}/payment/verify`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "confirm" })
      .expect(200);

    // Assign judge to LoRaWAN track -> Edge AI submission filtered out in detail & blocked on evaluate
    const judgeUser = await createUserAndLogin(ctx.app, {
      fullName: "Track Judge",
      email: "judge.track@iotclub.test",
      role: "member",
    });
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/judges`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: judgeUser.userId, assignedTracks: ["LoRaWAN"] })
      .expect(201);

    // Dynamic submissionRequirements enforcement: missing demoUrl -> 400
    await request(ctx.app)
      .put(`/api/v1/hackathons/${hack.id}/teams/${teamId}/submission`)
      .set("Authorization", `Bearer ${member1.accessToken}`)
      .send({
        projectTitle: "Edge Vibration Sensor",
        summary: "STM32 + TinyML vibration anomaly detector.",
        pitchDeckUrl: "https://iotclub.example.com/deck",
        submitFinal: true,
      })
      .expect(400);

    // Valid submission without repositoryUrl (requireRepoUrl is false) -> 200
    const subRes = await request(ctx.app)
      .put(`/api/v1/hackathons/${hack.id}/teams/${teamId}/submission`)
      .set("Authorization", `Bearer ${member1.accessToken}`)
      .send({
        projectTitle: "Edge Vibration Sensor",
        summary: "STM32 + TinyML vibration anomaly detector.",
        demoUrl: "https://iotclub.example.com/demo",
        pitchDeckUrl: "https://iotclub.example.com/deck",
        submitFinal: true,
      })
      .expect(200);
    expect((subRes.body as { data: { demoUrl?: string } }).data.demoUrl).toBe(
      "https://iotclub.example.com/demo",
    );
    const subId = (subRes.body as { data: { id: string } }).data.id;

    // Transition to judging & verify track-based judge filtering
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "in_progress" })
      .expect(200);
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "judging" })
      .expect(200);

    const judgeDetail = await request(ctx.app)
      .get(`/api/v1/hackathons/${hack.id}`)
      .set("Authorization", `Bearer ${judgeUser.accessToken}`)
      .expect(200);
    expect(
      (judgeDetail.body as { data: { submissions: unknown[] } }).data
        .submissions.length,
    ).toBe(0);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hack.id}/submissions/${subId}/evaluate`)
      .set("Authorization", `Bearer ${judgeUser.accessToken}`)
      .send({ scores: { hardware: 8, firmware: 8 }, isFinal: true })
      .expect(403);
  });

  it("supports project IoT fields, RBAC, validation, and category/openForContributors filtering", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Reviewer",
      email: "core.proj@iotclub.test",
      role: "core",
    });
    const leader = await createUserAndLogin(ctx.app, {
      fullName: "Project Leader",
      email: "lead.proj@iotclub.test",
      role: "member",
    });
    const outsider = await createUserAndLogin(ctx.app, {
      fullName: "Outsider Member",
      email: "other.proj@iotclub.test",
      role: "member",
    });

    // 400 non-https documentationUrl
    await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({
        title: "LoRa Weather Station",
        summary: "Solar-powered LoRa weather telemetry node.",
        description:
          "Custom PCB with ESP32-S3, BME280, and SX1262 LoRa transceiver.",
        category: "Embedded",
        documentationUrl: "http://bad.example.com/docs",
      })
      .expect(400);

    const createRes = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({
        title: "LoRa Weather Station",
        summary: "Solar-powered LoRa weather telemetry node.",
        description:
          "Custom PCB with ESP32-S3, BME280, and SX1262 LoRa transceiver.",
        category: "Embedded",
        hardwareStack: ["ESP32", "SX1262", "ESP32"],
        techStack: ["C++", "MQTT"],
        documentationUrl: "https://docs.iotclub.example.com/lora-weather",
        openForContributors: true,
        lookingForRoles: ["Firmware", "CAD"],
        submitForApproval: true,
      })
      .expect(201);

    const project = (createRes.body as { data: ProjectDto }).data;
    expect(project.category).toBe("Embedded");
    expect(project.hardwareStack).toEqual(["ESP32", "SX1262"]);
    expect(project.openForContributors).toBe(true);
    expect(project.lookingForRoles).toEqual(["Firmware", "CAD"]);

    // Approve project by core
    await request(ctx.app)
      .post(`/api/v1/projects/${project.id}/review`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "active" })
      .expect(200);

    // 401/403 on PATCH
    await request(ctx.app)
      .patch(`/api/v1/projects/${project.id}`)
      .send({ category: "Robotics" })
      .expect(401);
    await request(ctx.app)
      .patch(`/api/v1/projects/${project.id}`)
      .set("Authorization", `Bearer ${outsider.accessToken}`)
      .send({ category: "Robotics" })
      .expect(403);

    // Filter by category & openForContributors
    const matchRes = await request(ctx.app)
      .get("/api/v1/projects?category=Embedded&openForContributors=true")
      .expect(200);
    expect((matchRes.body as { data: ProjectDto[] }).data.length).toBe(1);

    const missRes = await request(ctx.app)
      .get("/api/v1/projects?category=Robotics&openForContributors=true")
      .expect(200);
    expect((missRes.body as { data: ProjectDto[] }).data.length).toBe(0);

    // Closing openForContributors clears lookingForRoles
    const patchRes = await request(ctx.app)
      .patch(`/api/v1/projects/${project.id}`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ openForContributors: false })
      .expect(200);
    expect((patchRes.body as { data: ProjectDto }).data.lookingForRoles).toEqual(
      [],
    );
  });
});
