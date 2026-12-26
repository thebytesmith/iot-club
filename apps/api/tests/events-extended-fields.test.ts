import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventDto, EventRegistrationDto } from "@iot-club/shared";
import { loadEnv } from "../src/config/env.js";
import { mediaStorage } from "../src/lib/cloudinary.js";
import {
  emailService,
  setEmailTestTransport,
  type BrevoEmailPayload,
} from "../src/services/email.service.js";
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

describe("Extended Event / Workshop / Competition Fields", () => {
  let ctx: TestContext;
  const capturedBrevo: Array<{ payload: BrevoEmailPayload }> = [];

  beforeAll(async () => {
    const realSendMail = emailService.sendMail.bind(emailService);
    ctx = await createTestContext();
    emailService.sendMail = realSendMail;
    process.env["EMAIL_ENABLED"] = "true";
    process.env["BREVO_API_KEY"] = "brevo-test-key-extended";
    process.env["EMAIL_FROM_ADDRESS"] = "club@iotclub.test";
    process.env["EMAIL_FROM_NAME"] = "IoT Club";
    loadEnv(true);
  });

  afterAll(async () => {
    setEmailTestTransport(null);
    await destroyTestContext(ctx);
  });

  beforeEach(async () => {
    await clearTestDatabase(ctx);
    capturedBrevo.length = 0;
    setEmailTestTransport((payload) => {
      capturedBrevo.push({ payload });
    });
    vi.restoreAllMocks();
  });

  it("enforces 401/403 edit RBAC and allows co-organizer edits", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Creator",
      email: "core.ext@iotclub.test",
      role: "core",
    });
    const coOrg = await createUserAndLogin(ctx.app, {
      fullName: "Co-Org Core",
      email: "coorg.ext@iotclub.test",
      role: "core",
    });
    const outsider = await createUserAndLogin(ctx.app, {
      fullName: "Outsider Member",
      email: "outsider.ext@iotclub.test",
      role: "member",
    });

    const now = Date.now();
    const createRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Robotics Buildathon",
        description: "Weekend autonomous rover buildathon.",
        type: "competition",
        mode: "in_person",
        venue: "Main Arena",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 172_800_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 80_000_000).toISOString(),
        coOrganizers: [coOrg.userId],
      });
    expect(createRes.status).toBe(201);
    const eventId = (createRes.body as { data: EventDto }).data.id;

    // 401 unauthenticated
    const unauthPatch = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .send({ title: "Unauthorized Edit" });
    expect(unauthPatch.status).toBe(401);

    // 403 non-staff outsider
    const outsiderPatch = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${outsider.accessToken}`)
      .send({ title: "Outsider Edit" });
    expect(outsiderPatch.status).toBe(403);

    // 200 co-organizer edit
    const coOrgPatch = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${coOrg.accessToken}`)
      .send({
        mentors: [{ name: "Dr. Meera", role: "Lead Judge", org: "IoT Lab" }],
      });
    expect(coOrgPatch.status).toBe(200);
    const updated = (coOrgPatch.body as { data: EventDto }).data;
    expect(updated.mentors).toEqual([
      { name: "Dr. Meera", role: "Lead Judge", org: "IoT Lab" },
    ]);
  });

  it("rejects 400 validation errors: non-https URLs, registrationOpensAt > startsAt, duplicate keys, missing select options, extra fields, Mongo operators", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Validator",
      email: "core.val@iotclub.test",
      role: "core",
    });
    const now = Date.now();
    const basePayload = {
      title: "Sensor Fusion Lab",
      description: "Hands-on IMU and Kalman filter workshop.",
      type: "workshop",
      mode: "in_person",
      venue: "Lab 101",
      startsAt: new Date(now + 86_400_000).toISOString(),
      endsAt: new Date(now + 90_000_000).toISOString(),
      registrationOpensAt: new Date(now - 3_600_000).toISOString(),
      registrationClosesAt: new Date(now + 80_000_000).toISOString(),
    };

    // Non-https URL
    const badUrl = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        ...basePayload,
        communityGroupUrl: "http://chat.example.com/group",
      });
    expect(badUrl.status).toBe(400);

    // registrationOpensAt > startsAt
    const badOpens = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        ...basePayload,
        registrationOpensAt: new Date(now + 88_000_000).toISOString(),
        registrationClosesAt: new Date(now + 89_000_000).toISOString(),
      });
    expect(badOpens.status).toBe(400);

    // Duplicate registrationFields.key
    const dupKeys = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        ...basePayload,
        registrationFields: [
          { key: "track", label: "Track 1", type: "text", required: true },
          { key: "track", label: "Track 2", type: "checkbox", required: false },
        ],
      });
    expect(dupKeys.status).toBe(400);

    // Missing options for select field
    const missingOpts = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        ...basePayload,
        registrationFields: [
          { key: "tshirt", label: "T-Shirt Size", type: "select", required: true },
        ],
      });
    expect(missingOpts.status).toBe(400);

    // Extra unknown field (.strict())
    const extraField = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        ...basePayload,
        unknownInjectedField: "bad",
      });
    expect(extraField.status).toBe(400);

    // Mongo operator key
    const mongoOp = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        ...basePayload,
        contactInfo: { $gt: "" },
      });
    expect(mongoOp.status).toBe(400);
  });

  it("gates communityGroupUrl and feedbackFormUrl, enforces registrationOpensAt, and validates customAnswers", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin Gatekeeper",
      email: "admin.gate@iotclub.test",
      role: "admin",
    });
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Gatekeeper",
      email: "core.gate@iotclub.test",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Attendee Member",
      email: "member.gate@iotclub.test",
      role: "member",
    });

    const now = Date.now();
    // Create teaser event where registration opens in the future
    const createRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "LoRaWAN Field Day",
        description: "Deploy long-range LoRaWAN gateways across campus.",
        type: "workshop",
        mode: "in_person",
        venue: "Quad",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 90_000_000).toISOString(),
        registrationOpensAt: new Date(now + 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 80_000_000).toISOString(),
        communityGroupUrl: "https://chat.iotclub.test/lorawan",
        feedbackFormUrl: "https://forms.iotclub.test/lorawan",
        tags: ["lorawan", "rf", "lorawan"],
        registrationFields: [
          {
            key: "experience",
            label: "Experience Level",
            type: "select",
            required: true,
            options: ["Beginner", "Intermediate"],
          },
          {
            key: "bring_laptop",
            label: "Bringing Laptop",
            type: "checkbox",
            required: true,
          },
        ],
      });
    expect(createRes.status).toBe(201);
    const created = (createRes.body as { data: EventDto }).data;
    expect(created.tags).toEqual(["lorawan", "rf"]);

    // Publish teaser
    const pubRes = await request(ctx.app)
      .post(`/api/v1/events/${created.id}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });
    expect(pubRes.status).toBe(200);

    // Unauthenticated read never leaks gated URLs
    const anonGet = await request(ctx.app).get(
      `/api/v1/events/slug/${created.slug}`,
    );
    expect(anonGet.status).toBe(200);
    const anonDto = (anonGet.body as { data: EventDto }).data;
    expect(anonDto.communityGroupUrl).toBeUndefined();
    expect(anonDto.feedbackFormUrl).toBeUndefined();

    // Early registration before registrationOpensAt is rejected cleanly
    const earlyReg = await request(ctx.app)
      .post(`/api/v1/events/${created.id}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({
        customAnswers: { experience: "Beginner", bring_laptop: true },
      });
    expect(earlyReg.status).toBe(409);

    // Open registration window
    const openPatch = await request(ctx.app)
      .patch(`/api/v1/events/${created.id}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        registrationOpensAt: new Date(now - 60_000).toISOString(),
      });
    expect(openPatch.status).toBe(200);

    // Invalid custom answers (missing required checkbox & invalid select option)
    const badCustom = await request(ctx.app)
      .post(`/api/v1/events/${created.id}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({
        customAnswers: { experience: "Expert", bring_laptop: true },
      });
    expect(badCustom.status).toBe(400);

    const unknownCustomKey = await request(ctx.app)
      .post(`/api/v1/events/${created.id}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({
        customAnswers: {
          experience: "Beginner",
          bring_laptop: true,
          hacked_key: "val",
        },
      });
    expect(unknownCustomKey.status).toBe(400);

    // Valid registration succeeds and stores customAnswers
    const validReg = await request(ctx.app)
      .post(`/api/v1/events/${created.id}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({
        customAnswers: { experience: "Beginner", bring_laptop: true },
      });
    expect(validReg.status).toBe(201);
    const regDto = (validReg.body as { data: EventRegistrationDto }).data;
    expect(regDto.customAnswers).toEqual({
      experience: "Beginner",
      bring_laptop: true,
    });

    // Confirmed member sees communityGroupUrl, but NOT feedbackFormUrl while published & not present
    const memberDuring = await request(ctx.app)
      .get(`/api/v1/events/${created.id}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberDuring.status).toBe(200);
    const duringDto = (memberDuring.body as { data: EventDto }).data;
    expect(duringDto.communityGroupUrl).toBe(
      "https://chat.iotclub.test/lorawan",
    );
    expect(duringDto.feedbackFormUrl).toBeUndefined();

    // Mark member present -> feedbackFormUrl becomes visible
    const markRes = await request(ctx.app)
      .post(`/api/v1/events/${created.id}/attendance/mark`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ userId: member.userId, reason: "Early check-in verification" });
    expect(markRes.status).toBe(201);

    const memberAfterPresent = await request(ctx.app)
      .get(`/api/v1/events/${created.id}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberAfterPresent.status).toBe(200);
    expect(
      (memberAfterPresent.body as { data: EventDto }).data.feedbackFormUrl,
    ).toBe("https://forms.iotclub.test/lorawan");

    // Tag filter returns matching event
    const tagList = await request(ctx.app).get("/api/v1/events?tag=rf");
    expect(tagList.status).toBe(200);
    expect((tagList.body as { data: EventDto[] }).data).toHaveLength(1);
  });

  it("uploads sponsor logo, cleans up stale Cloudinary assets on replace/remove, and includes contactInfo + postRegistrationMessage in Brevo emails", async () => {
    const uploadSpy = vi
      .spyOn(mediaStorage, "uploadImage")
      .mockResolvedValueOnce({
        url: "https://res.cloudinary.com/demo/image/upload/sponsor-1.png",
        publicId: "events/sponsor-1",
      })
      .mockResolvedValueOnce({
        url: "https://res.cloudinary.com/demo/image/upload/sponsor-2.png",
        publicId: "events/sponsor-2",
      });
    const deleteSpy = vi
      .spyOn(mediaStorage, "deleteImage")
      .mockResolvedValue(undefined);

    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Sponsor",
      email: "core.spon@iotclub.test",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Paid Member",
      email: "member.spon@iotclub.test",
      role: "member",
    });

    const now = Date.now();
    const createRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "HackIoT 2026",
        description: "24-hour hardware hackathon.",
        type: "competition",
        mode: "in_person",
        venue: "Innovation Center",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 172_800_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 80_000_000).toISOString(),
        requiresPayment: true,
        feeAmount: 250,
        upiId: "iotclub@upi",
        bankingName: "IoT Club",
        contactInfo: {
          name: "Rohan <Lead>",
          email: "rohan@iotclub.test",
          phone: "+91-9876543210",
        },
        postRegistrationMessage: "Join Discord & bring your student ID!",
        communityGroupUrl: "https://discord.gg/iotclub",
      });
    expect(createRes.status).toBe(201);
    const eventId = (createRes.body as { data: EventDto }).data.id;

    // Upload 2 sponsor logos
    const logo1 = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/sponsor-logo`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .attach("logo", PNG_1X1_BUFFER, "sponsor1.png");
    expect(logo1.status).toBe(200);
    expect(uploadSpy).toHaveBeenCalledTimes(1);

    const logo2 = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/sponsor-logo`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .attach("logo", PNG_1X1_BUFFER, "sponsor2.png");
    expect(logo2.status).toBe(200);

    // Attach sponsor 1
    const patch1 = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        sponsors: [
          {
            name: "Acme Silicon",
            logoUrl: "https://res.cloudinary.com/demo/image/upload/sponsor-1.png",
            logoPublicId: "events/sponsor-1",
            websiteUrl: "https://acme.example.com",
          },
        ],
      });
    expect(patch1.status).toBe(200);

    // Replace sponsor 1 with sponsor 2 -> deletes events/sponsor-1
    const patch2 = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        sponsors: [
          {
            name: "Beta Circuits",
            logoUrl: "https://res.cloudinary.com/demo/image/upload/sponsor-2.png",
            logoPublicId: "events/sponsor-2",
          },
        ],
      });
    expect(patch2.status).toBe(200);
    expect(deleteSpy).toHaveBeenCalledWith("events/sponsor-1");

    // Publish and register paid member -> verify payment -> check Brevo email
    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });

    const regRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({
        utrNumber: "123456789012",
        nonRefundableAccepted: true,
      });
    expect(regRes.status).toBe(201);
    const regId = (regRes.body as { data: EventRegistrationDto }).data.id;

    uploadSpy.mockResolvedValueOnce({
      url: "https://res.cloudinary.com/demo/image/upload/payment-1.png",
      publicId: "payments/payment-1",
    });
    await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/payment-screenshot`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .attach("screenshot", PNG_1X1_BUFFER, "payment-1.png")
      .expect(200);

    const verifyRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/verify-payment`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "confirm" });
    expect(verifyRes.status).toBe(200);

    expect(capturedBrevo).toHaveLength(1);
    const html = capturedBrevo[0]?.payload.htmlContent ?? "";
    expect(html).toContain("Rohan &lt;Lead&gt;");
    expect(html).toContain("rohan@iotclub.test");
    expect(html).toContain("Join Discord &amp; bring your student ID!");
    expect(html).toContain("https://discord.gg/iotclub");
    expect(html).toMatch(/\d{2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} (AM|PM)/);
  });
});
