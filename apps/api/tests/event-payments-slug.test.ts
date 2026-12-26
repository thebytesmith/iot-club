import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventDto, EventRegistrationDto } from "@iot-club/shared";
import { loadEnv } from "../src/config/env.js";
import { AuditLogModel } from "../src/db/models/audit-log.model.js";
import { EventRegistrationModel } from "../src/db/models/event-registration.model.js";
import { EventModel } from "../src/db/models/event.model.js";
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

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const SPOOFED_TEXT = Buffer.from("not-a-valid-image", "utf8");

describe("Event Payments, Verification Workflow & Slug Lookup", () => {
  let ctx: TestContext;
  const capturedBrevo: Array<{
    payload: BrevoEmailPayload;
    headers: Record<string, string>;
  }> = [];

  beforeAll(async () => {
    const realSendMail = emailService.sendMail.bind(emailService);
    ctx = await createTestContext();
    emailService.sendMail = realSendMail;
    process.env["EMAIL_ENABLED"] = "true";
    process.env["BREVO_API_KEY"] = "brevo-test-key-payments";
    process.env["EMAIL_FROM_ADDRESS"] = "club@iotclub.test";
    process.env["EMAIL_FROM_NAME"] = "IoT Club";
    loadEnv(true);
  });

  beforeEach(async () => {
    await clearTestDatabase(ctx);
    capturedBrevo.length = 0;
    setEmailTestTransport((payload, headers) => {
      capturedBrevo.push({ payload, headers });
    });
  });

  afterAll(async () => {
    setEmailTestTransport(null);
    await destroyTestContext(ctx);
  });

  it("supports free vs paid event creation, clearing payment config on toggle off, and slug lookup with meetingUrl gating", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Organizer",
      email: "core-pay@iotclub.test",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Club Member",
      email: "member-pay@iotclub.test",
      role: "member",
    });

    const now = Date.now();
    // Free event creation
    const freeRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Free Sensor Session",
        slug: "free-sensor-session",
        description: "Open session on ultrasonic sensors.",
        type: "session",
        mode: "online",
        venue: "Online",
        meetingUrl: "https://meet.example.com/free-session",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 90_000_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 80_000_000).toISOString(),
        requiresPayment: false,
      });
    expect(freeRes.status).toBe(201);
    const freeData = (freeRes.body as { data: EventDto }).data;
    expect(freeData.requiresPayment).toBe(false);

    // Paid event creation
    const paidRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "HackTheThings Flagship",
        slug: "hackthethings",
        description: "Flagship 24-hour hardware and IoT hackathon.",
        type: "competition",
        mode: "hybrid",
        venue: "Main Auditorium",
        meetingUrl: "https://meet.example.com/hackthethings",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 172_800_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 80_000_000).toISOString(),
        requiresPayment: true,
        feeAmount: 300,
        upiId: "iotclub@upi",
        bankingName: "IoT Club Treasury",
        paymentInstructions: "Include your team name in remarks.",
      });
    expect(paidRes.status).toBe(201);
    const paidData = (paidRes.body as { data: EventDto }).data;
    expect(paidData.requiresPayment).toBe(true);
    expect(paidData.feeAmount).toBe(300);
    const paidId = paidData.id;

    // Draft event is 404 to public/member via slug, 200 to core
    const draftPublic = await request(ctx.app).get(
      "/api/v1/events/slug/hackthethings",
    );
    expect(draftPublic.status).toBe(404);

    const draftCore = await request(ctx.app)
      .get("/api/v1/events/slug/hackthethings")
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(draftCore.status).toBe(200);
    expect((draftCore.body as { data: EventDto }).data.meetingUrl).toBe(
      "https://meet.example.com/hackthethings",
    );

    // Publish and check meetingUrl gating on slug lookup
    await request(ctx.app)
      .post(`/api/v1/events/${paidId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "published" });

    const pubPublic = await request(ctx.app).get(
      "/api/v1/events/slug/hackthethings",
    );
    expect(pubPublic.status).toBe(200);
    expect((pubPublic.body as { data: EventDto }).data.meetingUrl).toBeUndefined();

    // Core staff is blocked from registering or participating as an attendee (403)
    const coreRegDenied = await request(ctx.app)
      .post(`/api/v1/events/${paidId}/register`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ utrNumber: "111111111111" });
    expect(coreRegDenied.status).toBe(403);

    const corePartDenied = await request(ctx.app)
      .post(`/api/v1/events/${paidId}/participate`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ utrNumber: "111111111111" });
    expect(corePartDenied.status).toBe(403);

    const coreQrTicketDenied = await request(ctx.app)
      .get(`/api/v1/events/${paidId}/qr-ticket`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreQrTicketDenied.status).toBe(403);

    // Register member -> now member sees meetingUrl on slug lookup
    const regRes = await request(ctx.app)
      .post(`/api/v1/events/${paidId}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ utrNumber: "123456789012", nonRefundableAccepted: true });
    expect(regRes.status).toBe(201);

    // Paid event cannot be cancelled (409)
    const cancelPaidRes = await request(ctx.app)
      .post(`/api/v1/events/${paidId}/cancel`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ reason: "Changed mind" });
    expect(cancelPaidRes.status).toBe(409);

    const pubMember = await request(ctx.app)
      .get("/api/v1/events/slug/hackthethings")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(pubMember.status).toBe(200);
    expect((pubMember.body as { data: EventDto }).data.meetingUrl).toBe(
      "https://meet.example.com/hackthethings",
    );

    // Toggle requiresPayment to false -> clears payment details
    const toggleOff = await request(ctx.app)
      .patch(`/api/v1/events/${paidId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ requiresPayment: false });
    expect(toggleOff.status).toBe(200);
    const toggleOffData = (toggleOff.body as { data: EventDto }).data;
    expect(toggleOffData.requiresPayment).toBe(false);
    expect(toggleOffData.feeAmount).toBeUndefined();
    expect(toggleOffData.upiId).toBeUndefined();
  });

  it("enforces QR upload magic-byte check (400), RBAC (401/403), duplicate UTR (409), verification workflow, Brevo email idempotency & HTML escaping", async () => {
    const uploadSpy = vi
      .spyOn(mediaStorage, "uploadImage")
      .mockResolvedValueOnce({
        url: "https://res.cloudinary.com/demo/image/upload/v1/iot-club/payment-qrs/qr1.png",
        publicId: "iot-club/payment-qrs/qr1",
      })
      .mockResolvedValueOnce({
        url: "https://res.cloudinary.com/demo/image/upload/v1/iot-club/payments/receipt1.png",
        publicId: "iot-club/payments/receipt1",
      });
    const deleteSpy = vi
      .spyOn(mediaStorage, "deleteImage")
      .mockResolvedValue(undefined);

    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin Verifier",
      email: "admin-pay@iotclub.test",
      role: "admin",
    });
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Staff",
      email: "core-verify@iotclub.test",
      role: "core",
    });
    const coOrganizer = await createUserAndLogin(ctx.app, {
      fullName: "Member Co-Organizer",
      email: "coorg-pay@iotclub.test",
      role: "member",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Alice <script>alert(1)</script>",
      email: "alice-pay@iotclub.test",
      role: "member",
    });
    const otherMember = await createUserAndLogin(ctx.app, {
      fullName: "Bob Member",
      email: "bob-pay@iotclub.test",
      role: "member",
    });
    const participant = await createUserAndLogin(ctx.app, {
      fullName: "Guest Participant",
      email: "guest-pay@iotclub.test",
      role: "participant",
    });

    const now = Date.now();
    const event = await EventModel.create({
      title: "IoT <Workshop> 2026",
      slug: "iot-workshop-2026",
      description: "Paid workshop with UPI verification.",
      type: "workshop",
      mode: "in_person",
      venue: "Lab 101",
      startsAt: new Date(now + 86_400_000),
      endsAt: new Date(now + 90_000_000),
      registrationOpensAt: new Date(now - 3_600_000),
      registrationClosesAt: new Date(now + 80_000_000),
      requiresPayment: true,
      feeAmount: 199,
      upiId: "club@upi",
      bankingName: "IoT Club",
      status: "published",
      isPublic: true,
      createdBy: core.userId,
      coOrganizers: [coOrganizer.userId],
    });
    const eventId = event._id.toString();

    // 401 unauthenticated QR upload
    const unauthQr = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/payment-qr`)
      .attach("qr", VALID_PNG, "qr.png");
    expect(unauthQr.status).toBe(401);

    // 403 member/participant QR upload
    for (const token of [member.accessToken, participant.accessToken]) {
      const deniedQr = await request(ctx.app)
        .post(`/api/v1/events/${eventId}/payment-qr`)
        .set("Authorization", `Bearer ${token}`)
        .attach("qr", VALID_PNG, "qr.png");
      expect(deniedQr.status).toBe(403);
    }

    // 400 spoofed non-image QR upload
    const badQr = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/payment-qr`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .attach("qr", SPOOFED_TEXT, "fake.png");
    expect(badQr.status).toBe(400);

    // 200 valid QR upload
    const okQr = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/payment-qr`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .attach("qr", VALID_PNG, "qr.png");
    expect(okQr.status).toBe(200);
    expect((okQr.body as { data: EventDto }).data.paymentQrUrl).toContain(
      "payment-qrs/qr1.png",
    );

    // Register member without nonRefundableAccepted -> 400
    const missingAckRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ utrNumber: "999888777666" });
    expect(missingAckRes.status).toBe(400);

    // Register member with UTR & nonRefundableAccepted -> awaiting_screenshot until screenshot uploaded
    const regRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ utrNumber: "999888777666", nonRefundableAccepted: true });
    expect(regRes.status).toBe(201);
    const regData = (regRes.body as { data: EventRegistrationDto }).data;
    expect(regData.paymentStatus).toBe("awaiting_screenshot");
    const regId = regData.id;

    // Confirming before screenshot upload -> 409
    const earlyConfirm = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/verify-payment`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "confirm" });
    expect(earlyConfirm.status).toBe(409);

    // Duplicate UTR against pending_verification -> 409 CONFLICT
    const dupUtrRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/register`)
      .set("Authorization", `Bearer ${otherMember.accessToken}`)
      .send({ utrNumber: "999888777666", nonRefundableAccepted: true });
    expect(dupUtrRes.status).toBe(409);

    // Ownership check on screenshot upload: otherMember gets 403
    const otherUpload = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/payment-screenshot`)
      .set("Authorization", `Bearer ${otherMember.accessToken}`)
      .attach("screenshot", VALID_PNG, "receipt.png");
    expect(otherUpload.status).toBe(403);

    // Owner uploads screenshot -> 200
    const ownerUpload = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/payment-screenshot`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .attach("screenshot", VALID_PNG, "receipt.png");
    expect(ownerUpload.status).toBe(200);
    expect(
      (ownerUpload.body as { data: EventRegistrationDto }).data
        .paymentStatus,
    ).toBe("pending_verification");
    expect(
      (ownerUpload.body as { data: EventRegistrationDto }).data
        .paymentScreenshotUrl,
    ).toContain("receipt1.png");

    // Member, member co-organizer, & participant cannot verify or resend payments (403)
    for (const token of [
      member.accessToken,
      coOrganizer.accessToken,
      participant.accessToken,
    ]) {
      const deniedVerify = await request(ctx.app)
        .post(`/api/v1/events/${eventId}/registrations/${regId}/verify-payment`)
        .set("Authorization", `Bearer ${token}`)
        .send({ action: "confirm" });
      expect(deniedVerify.status).toBe(403);

      const deniedResend = await request(ctx.app)
        .post(
          `/api/v1/events/${eventId}/registrations/${regId}/resend-confirmation`,
        )
        .set("Authorization", `Bearer ${token}`);
      expect(deniedResend.status).toBe(403);
    }

    // Reject without rejectionReason -> 400
    const missingReason = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/verify-payment`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "reject" });
    expect(missingReason.status).toBe(400);

    // Flag/Hold -> 200, sends 1 flagged_hold email
    const holdRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/verify-payment`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "flag_hold", adminNote: "Checking bank statement" });
    expect(holdRes.status).toBe(200);
    const holdData = (holdRes.body as { data: EventRegistrationDto }).data;
    expect(holdData.paymentStatus).toBe("flagged_hold");
    expect(holdData.adminNote).toBe("Checking bank statement");
    expect(capturedBrevo).toHaveLength(1);
    expect(capturedBrevo[0]?.payload.subject).toContain("On Hold");

    // Reject with rejectionReason -> 200, sends 1 rejected email with reason
    const rejectRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/verify-payment`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "reject", rejectionReason: "UTR amount mismatch" });
    expect(rejectRes.status).toBe(200);
    const rejectData = (rejectRes.body as { data: EventRegistrationDto }).data;
    expect(rejectData.paymentStatus).toBe("rejected");
    expect(rejectData.rejectionReason).toBe("UTR amount mismatch");
    expect(capturedBrevo).toHaveLength(2);
    expect(capturedBrevo[1]?.payload.htmlContent).toContain(
      "UTR amount mismatch",
    );

    // Confirm -> 200, sends 1 confirmed email with escaped HTML & slug link, writes AuditLog
    const verifyRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/verify-payment`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "confirm" });
    expect(verifyRes.status).toBe(200);
    const verifyData = (verifyRes.body as { data: EventRegistrationDto }).data;
    expect(verifyData.paymentStatus).toBe("confirmed");
    expect(verifyData.confirmationEmailSentAt).toBeTruthy();

    expect(capturedBrevo).toHaveLength(3);
    expect(capturedBrevo[2]?.payload.to[0]?.email).toBe(
      "alice-pay@iotclub.test",
    );
    expect(capturedBrevo[2]?.payload.htmlContent).toContain(
      "Alice &lt;script&gt;alert(1)&lt;/script&gt;",
    );
    expect(capturedBrevo[2]?.payload.htmlContent).toContain(
      "IoT &lt;Workshop&gt; 2026",
    );
    expect(capturedBrevo[2]?.payload.htmlContent).toContain(
      "/events/iot-workshop-2026",
    );
    expect(capturedBrevo[2]?.payload.htmlContent).not.toContain("<script>");
    expect(capturedBrevo[2]?.payload.textContent).toContain("999888777666");

    // Double-confirm idempotency -> NO duplicate email
    const doubleVerify = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/verify-payment`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ action: "confirm" });
    expect(doubleVerify.status).toBe(200);
    expect(capturedBrevo).toHaveLength(3);

    // Explicit resend-confirmation -> core and admin both succeed
    const resendRes = await request(ctx.app)
      .post(
        `/api/v1/events/${eventId}/registrations/${regId}/resend-confirmation`,
      )
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(resendRes.status).toBe(200);
    expect(capturedBrevo).toHaveLength(4);

    const adminResendRes = await request(ctx.app)
      .post(
        `/api/v1/events/${eventId}/registrations/${regId}/resend-confirmation`,
      )
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(adminResendRes.status).toBe(200);
    expect(capturedBrevo).toHaveLength(5);

    const adminVerifyRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/registrations/${regId}/verify-payment`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ action: "confirm" });
    expect(adminVerifyRes.status).toBe(200);

    const auditLogs = await AuditLogModel.find({
      targetId: regId,
      action: {
        $in: [
          "EVENT_PAYMENT_FLAGGED_HOLD",
          "EVENT_PAYMENT_REJECTED",
          "EVENT_PAYMENT_CONFIRMED",
          "EVENT_PAYMENT_CONFIRMATION_RESENT",
        ],
      },
    }).lean();
    expect(auditLogs.length).toBeGreaterThanOrEqual(4);

    // Delete QR cleans up Cloudinary
    const delQr = await request(ctx.app)
      .delete(`/api/v1/events/${eventId}/payment-qr`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(delQr.status).toBe(200);
    expect(deleteSpy).toHaveBeenCalledWith("iot-club/payment-qrs/qr1");

    uploadSpy.mockRestore();
    deleteSpy.mockRestore();
  });

  it("enforces atomic capacity=1 under 5 concurrent paid registrations", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Concurrency",
      email: "core-conc-pay@iotclub.test",
      role: "core",
    });

    const users = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        createUserAndLogin(ctx.app, {
          fullName: `Concurrent User ${idx}`,
          email: `conc-pay-${idx}@iotclub.test`,
          role: "member",
        }),
      ),
    );

    const now = Date.now();
    const event = await EventModel.create({
      title: "Limited Paid Seat Event",
      slug: "limited-paid-seat-event",
      description: "Only 1 seat available.",
      type: "workshop",
      mode: "in_person",
      venue: "Lab 1",
      startsAt: new Date(now + 86_400_000),
      endsAt: new Date(now + 90_000_000),
      registrationOpensAt: new Date(now - 3_600_000),
      registrationClosesAt: new Date(now + 80_000_000),
      capacity: 1,
      waitlistEnabled: false,
      requiresPayment: true,
      feeAmount: 100,
      upiId: "club@upi",
      bankingName: "IoT Club",
      status: "published",
      isPublic: true,
      createdBy: core.userId,
    });

    const responses = await Promise.all(
      users.map((u, idx) =>
        request(ctx.app)
          .post(`/api/v1/events/${event._id.toString()}/register`)
          .set("Authorization", `Bearer ${u.accessToken}`)
          .send({
            utrNumber: `10000000000${idx}`,
            nonRefundableAccepted: true,
          }),
      ),
    );

    const createdCount = responses.filter((r) => r.status === 201).length;
    const conflictCount = responses.filter((r) => r.status === 409).length;
    expect(createdCount).toBe(1);
    expect(conflictCount).toBe(4);

    const updatedEvent = await EventModel.findById(event._id).lean();
    expect(updatedEvent?.registeredCount).toBe(1);
    const regCount = await EventRegistrationModel.countDocuments({
      eventId: event._id,
      status: "confirmed",
    });
    expect(regCount).toBe(1);
  });
});
