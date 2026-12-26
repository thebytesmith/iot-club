import { describe, expect, it } from "vitest";
import {
  computeEffectiveYearOfStudy,
  createEventSchema,
  createHackathonSchema,
  createMembershipApplicationSchema,
  createProjectSchema,
  getCurrentAcademicStartYear,
  homeFooterLinkSchema,
  homeNavbarLogoSchema,
  homePersonSchema,
  objectIdSchema,
  participateInEventSchema,
  paymentConfigSchema,
  registerSchema,
  verifyPaymentSchema,
} from "./index.js";

describe("@iot-club/shared schemas", () => {
  it("validates 24-hex ObjectIds and rejects malformed strings", () => {
    expect(objectIdSchema.safeParse("507f1f77bcf86cd799439011").success).toBe(
      true,
    );
    expect(objectIdSchema.safeParse("invalid-id").success).toBe(false);
  });

  it("rejects unknown fields on strict registration payloads", () => {
    const parsed = registerSchema.safeParse({
      fullName: "Ada Lovelace",
      email: "ada@example.edu",
      password: "StrongPassword123!",
      enrollmentNumber: "DE2502030",
      department: "Instrumentation",
      yearOfStudy: 2,
      role: "admin",
    });
    expect(parsed.success).toBe(false);
  });

  it("requires enrollmentNumber, department, and yearOfStudy on member registration", () => {
    const base = {
      fullName: "Ada Lovelace",
      email: "ada@example.edu",
      password: "StrongPassword123!",
      enrollmentNumber: "DE2502030",
      department: "Instrumentation",
      yearOfStudy: 2,
    };
    expect(registerSchema.safeParse(base).success).toBe(true);

    expect(
      registerSchema.safeParse({ ...base, enrollmentNumber: "   " }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ ...base, department: "   " }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ ...base, yearOfStudy: "" }).success,
    ).toBe(false);

    const { enrollmentNumber: _e, ...noEnroll } = base;
    const { department: _d, ...noDept } = base;
    const { yearOfStudy: _y, ...noYear } = base;
    expect(registerSchema.safeParse(noEnroll).success).toBe(false);
    expect(registerSchema.safeParse(noDept).success).toBe(false);
    expect(registerSchema.safeParse(noYear).success).toBe(false);
  });

  it("enforces required venue, registrationOpensAt, and event chronological invariants across all modes", () => {
    const missingVenue = createEventSchema.safeParse({
      title: "IoT Firmware Lab",
      description: "Hands-on ESP32 GPIO and MQTT workshop.",
      type: "workshop",
      mode: "online",
      startsAt: "2026-10-10T10:00:00Z",
      endsAt: "2026-10-10T12:00:00Z",
      registrationOpensAt: "2026-10-01T00:00:00Z",
      registrationClosesAt: "2026-10-10T09:00:00Z",
    });
    expect(missingVenue.success).toBe(false);

    const missingRegOpens = createEventSchema.safeParse({
      title: "IoT Firmware Lab",
      description: "Hands-on ESP32 GPIO and MQTT workshop.",
      type: "workshop",
      mode: "online",
      venue: "Online",
      startsAt: "2026-10-10T10:00:00Z",
      endsAt: "2026-10-10T12:00:00Z",
      registrationClosesAt: "2026-10-10T09:00:00Z",
    });
    expect(missingRegOpens.success).toBe(false);

    const valid = createEventSchema.safeParse({
      title: "IoT Firmware Lab",
      description: "Hands-on ESP32 GPIO and MQTT workshop.",
      type: "workshop",
      mode: "in_person",
      venue: "Embedded Lab 204",
      startsAt: "2026-10-10T10:00:00Z",
      endsAt: "2026-10-10T12:00:00Z",
      registrationOpensAt: "2026-10-01T00:00:00Z",
      registrationClosesAt: "2026-10-10T09:00:00Z",
    });
    expect(valid.success).toBe(true);
  });

  it("preserves interior newlines in event and hackathon text fields", () => {
    const description = "First line\nSecond  line";
    const event = createEventSchema.parse({
      title: "IoT Firmware Lab",
      description,
      type: "workshop",
      mode: "online",
      venue: "Online",
      startsAt: "2026-10-10T10:00:00Z",
      endsAt: "2026-10-10T12:00:00Z",
      registrationOpensAt: "2026-10-01T00:00:00Z",
      registrationClosesAt: "2026-10-10T09:00:00Z",
    });
    const hackathon = createHackathonSchema.parse({
      title: "Edge AI Sprint",
      description,
      venue: "IoT Lab",
      startsAt: "2026-11-01T09:00:00Z",
      endsAt: "2026-11-02T18:00:00Z",
      registrationOpensAt: "2026-10-20T09:00:00Z",
      registrationClosesAt: "2026-10-30T23:59:00Z",
      submissionDeadline: "2026-11-02T15:00:00Z",
      rubric: [
        { key: "innovation", label: "Innovation", maxScore: 10, weight: 1 },
      ],
      paymentInstructions: description,
      postRegistrationMessage: description,
    });

    expect(event.description).toBe(description);
    expect(hackathon.description).toBe(description);
    expect(hackathon.paymentInstructions).toBe(description);
    expect(hackathon.postRegistrationMessage).toBe(description);
  });

  it("requires https:// for project repository and demo URLs", () => {
    const badUrl = createProjectSchema.safeParse({
      title: "Smart Grid Sensor",
      summary: "Low-power LoRaWAN meter reader.",
      description:
        "Detailed hardware and firmware architecture for smart campus metering.",
      repositoryUrl: "http://github.com/iot/grid",
    });
    expect(badUrl.success).toBe(false);
  });

  it("validates hackathon minTeamSize <= maxTeamSize", () => {
    const invalid = createHackathonSchema.safeParse({
      title: "Edge AI Sprint",
      description: "Build low-latency sensor inference prototypes.",
      startsAt: "2026-11-01T09:00:00Z",
      endsAt: "2026-11-02T18:00:00Z",
      registrationClosesAt: "2026-10-30T23:59:00Z",
      submissionDeadline: "2026-11-02T15:00:00Z",
      minTeamSize: 5,
      maxTeamSize: 3,
      rubric: [
        { key: "innovation", label: "Innovation", maxScore: 10, weight: 1 },
      ],
    });
    expect(invalid.success).toBe(false);
  });

  it("enforces contact fields when canConnect is true on homePersonSchema", () => {
    const missingContact = homePersonSchema.safeParse({
      id: "p1",
      group: "team",
      name: "Aarav Verma",
      role: "Hardware Lead",
      imageUrl:
        "https://res.cloudinary.com/iot-club/image/upload/v1/member_1.jpg",
      canConnect: true,
      order: 0,
    });
    expect(missingContact.success).toBe(false);

    const noConnectAllowed = homePersonSchema.safeParse({
      id: "p2",
      group: "faculty",
      name: "Prof. Ratnesh Gupta",
      role: "Faculty Advisor",
      imageUrl:
        "https://res.cloudinary.com/iot-club/image/upload/v1/faculty_1.jpg",
      canConnect: false,
      order: 0,
    });
    expect(noConnectAllowed.success).toBe(true);

    const bundledPathRejected = homePersonSchema.safeParse({
      id: "p2b",
      group: "faculty",
      name: "Prof. Ratnesh Gupta",
      role: "Faculty Advisor",
      imageUrl: "/club-assets/people/faculty_1.jpg",
      canConnect: false,
      order: 0,
    });
    expect(bundledPathRejected.success).toBe(false);

    const badProtocol = homePersonSchema.safeParse({
      id: "p3",
      group: "team",
      name: "Aarav Verma",
      role: "Tech Lead",
      imageUrl: "http://example.com/photo.jpg",
      canConnect: true,
      email: "aarav@davv.edu.in",
      order: 0,
    });
    expect(badProtocol.success).toBe(false);
  });

  it("requires agreedToGuidelines=true, DE2502030 enrollment format, and year 1-5 on membership application", () => {
    const rejected = createMembershipApplicationSchema.safeParse({
      fullName: "Neha Sharma",
      email: "neha@example.com",
      enrollmentNumber: "DE2502030",
      yearOfStudy: 2,
      interestCategory: "Tech",
      interestSubCategory: "Embedded Systems & Microcontrollers",
      agreedToGuidelines: false,
    });
    expect(rejected.success).toBe(false);

    const badEnrollment = createMembershipApplicationSchema.safeParse({
      fullName: "Neha Sharma",
      email: "neha@example.com",
      enrollmentNumber: "CS123",
      yearOfStudy: 2,
      interestCategory: "Tech",
      interestSubCategory: "Embedded Systems & Microcontrollers",
      agreedToGuidelines: true,
    });
    expect(badEnrollment.success).toBe(false);

    const badYear = createMembershipApplicationSchema.safeParse({
      fullName: "Neha Sharma",
      email: "neha@example.com",
      enrollmentNumber: "DE2502030",
      yearOfStudy: 6,
      interestCategory: "Tech",
      interestSubCategory: "Embedded Systems & Microcontrollers",
      agreedToGuidelines: true,
    });
    expect(badYear.success).toBe(false);

    const valid = createMembershipApplicationSchema.safeParse({
      fullName: "Neha Sharma",
      email: "neha@example.com",
      enrollmentNumber: "de2502030",
      yearOfStudy: "3",
      interestCategory: "Creative & Design",
      interestSubCategory: "UI/UX & Product Design",
      agreedToGuidelines: true,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.enrollmentNumber).toBe("DE2502030");
      expect(valid.data.yearOfStudy).toBe(3);
    }
  });

  it("increments year of study on July 1 (after June) capped at 5", () => {
    const june30 = new Date(2027, 5, 30, 23, 59, 0);
    const july1 = new Date(2027, 6, 1, 0, 0, 0);
    expect(getCurrentAcademicStartYear(june30)).toBe(2026);
    expect(getCurrentAcademicStartYear(july1)).toBe(2027);

    expect(computeEffectiveYearOfStudy(2, 2026, june30)).toBe(2);
    expect(computeEffectiveYearOfStudy(2, 2026, july1)).toBe(3);
    expect(computeEffectiveYearOfStudy(5, 2026, july1)).toBe(5);
  });

  it("validates event participation schema and rejects blank passwords", () => {
    const valid = participateInEventSchema.safeParse({
      fullName: "Visitor One",
      email: "visitor@example.com",
      participationMode: "team",
      teamName: "ByteBots",
    });
    expect(valid.success).toBe(true);

    const blankPass = participateInEventSchema.safeParse({
      fullName: "Visitor One",
      email: "visitor@example.com",
      password: "          ",
    });
    expect(blankPass.success).toBe(false);
  });

  it("validates homeNavbarLogoSchema and homeFooterLinkSchema URLs strictly", () => {
    expect(
      homeNavbarLogoSchema.safeParse({
        url: "https://res.cloudinary.com/iot-club-cloud/image/upload/v1/logo.png",
        publicId: "iot-club/home-branding/logo",
        alt: "IoT Club Logo",
      }).success,
    ).toBe(true);
    expect(
      homeNavbarLogoSchema.safeParse({
        url: "http://insecure.example.com/logo.png",
        alt: "Bad Logo",
      }).success,
    ).toBe(false);

    expect(
      homeFooterLinkSchema.safeParse({
        id: "f-projects",
        label: "Projects",
        url: "/projects",
      }).success,
    ).toBe(true);
    expect(
      homeFooterLinkSchema.safeParse({
        id: "f-ext",
        label: "Docs",
        url: "https://iotclub.example.edu/docs",
      }).success,
    ).toBe(true);
    expect(
      homeFooterLinkSchema.safeParse({
        id: "f-xss",
        label: "Bad",
        url: "javascript:alert(1)",
      }).success,
    ).toBe(false);
    expect(
      homeFooterLinkSchema.safeParse({
        id: "f-proto",
        label: "Bad",
        url: "//evil.com",
      }).success,
    ).toBe(false);
  });

  it("validates paymentConfigSchema and verifyPaymentSchema invariants", () => {
    expect(
      paymentConfigSchema.safeParse({ requiresPayment: false }).success,
    ).toBe(true);

    expect(
      paymentConfigSchema.safeParse({
        requiresPayment: true,
        feeAmount: 0,
        upiId: "club@upi",
        bankingName: "IoT Club",
      }).success,
    ).toBe(false);

    expect(
      paymentConfigSchema.safeParse({
        requiresPayment: true,
        feeAmount: 250,
        upiId: "club@upi",
        bankingName: "IoT Club",
        paymentQrUrl: "https://res.cloudinary.com/demo/image/upload/qr.png",
        paymentInstructions: "Include your name.",
      }).success,
    ).toBe(true);

    expect(
      paymentConfigSchema.safeParse({
        requiresPayment: true,
        feeAmount: 250,
        upiId: "club@upi",
        bankingName: "IoT Club",
        paymentQrUrl: "http://insecure.example.com/qr.png",
      }).success,
    ).toBe(false);

    expect(verifyPaymentSchema.safeParse({ action: "confirm" }).success).toBe(
      true,
    );
    expect(verifyPaymentSchema.safeParse({ action: "reject" }).success).toBe(
      false,
    );
    expect(
      verifyPaymentSchema.safeParse({
        action: "reject",
        rejectionReason: "UTR mismatch",
      }).success,
    ).toBe(true);
    expect(
      verifyPaymentSchema.safeParse({
        action: "flag_hold",
        adminNote: "Checking settlement",
      }).success,
    ).toBe(true);
  });
});
