import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EventModel } from "../src/db/models/event.model.js";
import { MembershipApplicationModel } from "../src/db/models/membership-application.model.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Membership Applications, Whitelist & Participant Isolation API", () => {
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

  it("handles membership application submission, admin approval -> email whitelist -> user registration", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin Reviewer",
      email: "admin@iot.edu",
      role: "admin",
    });
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Lead",
      email: "core@iot.edu",
      role: "core",
    });

    const badApp = await request(ctx.app)
      .post("/api/v1/membership/applications")
      .send({
        fullName: "Neha Verma",
        email: "neha@example.com",
        enrollmentNumber: "DE2502030",
        yearOfStudy: 2,
        interestCategory: "Tech",
        interestSubCategory: "PCB Design & Hardware Prototyping",
        agreedToGuidelines: false,
      });
    expect(badApp.status).toBe(400);

    const badEnrollment = await request(ctx.app)
      .post("/api/v1/membership/applications")
      .send({
        fullName: "Neha Verma",
        email: "neha@example.com",
        enrollmentNumber: "BAD123",
        yearOfStudy: 2,
        interestCategory: "Tech",
        interestSubCategory: "PCB Design & Hardware Prototyping",
        agreedToGuidelines: true,
      });
    expect(badEnrollment.status).toBe(400);

    const submitApp = await request(ctx.app)
      .post("/api/v1/membership/applications")
      .send({
        fullName: "Neha Verma",
        email: "neha@example.com",
        enrollmentNumber: "DE2502030",
        department: "School of Instrumentation",
        yearOfStudy: 2,
        interestCategory: "Tech",
        interestSubCategory: "PCB Design & Hardware Prototyping",
        statement: "Want to build connected hardware.",
        agreedToGuidelines: true,
      });
    expect(submitApp.status).toBe(201);
    const appId = (submitApp.body as { data: { id: string } }).data.id;

    // Duplicate pending application rejected
    const dupApp = await request(ctx.app)
      .post("/api/v1/membership/applications")
      .send({
        fullName: "Neha Verma",
        email: "neha@example.com",
        enrollmentNumber: "DE2502030",
        yearOfStudy: 2,
        interestCategory: "Tech",
        interestSubCategory: "PCB Design & Hardware Prototyping",
        agreedToGuidelines: true,
      });
    expect(dupApp.status).toBe(409);

    // Core cannot list or review applications
    const coreList = await request(ctx.app)
      .get("/api/v1/membership/applications")
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreList.status).toBe(403);

    // Unapproved user cannot register yet
    const blockedRegister = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({
        fullName: "Neha Verma",
        email: "neha@example.com",
        password: "StrongPassword123!",
        enrollmentNumber: "DE2502030",
        department: "School of Instrumentation",
        yearOfStudy: 2,
      });
    expect(blockedRegister.status).toBe(403);

    // Admin approves application -> email whitelisted + signed invite link sent
    const approveRes = await request(ctx.app)
      .post(`/api/v1/membership/applications/${appId}/review`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "approved", reviewNote: "Welcome to the lab!" });
    expect(approveRes.status).toBe(200);
    expect(ctx.sentEmails).toHaveLength(1);
    expect(ctx.sentEmails[0]?.to).toBe("neha@example.com");

    // Extract signed invite token from email and verify invite-details endpoint
    const emailBody = ctx.sentEmails[0]?.text ?? "";
    const tokenMatch = /token=([^\s]+)/.exec(emailBody);
    expect(tokenMatch?.[1]).toBeDefined();
    const inviteToken = decodeURIComponent(tokenMatch?.[1] ?? "");

    const inviteDetailsRes = await request(ctx.app).get(
      `/api/v1/auth/invite-details?token=${encodeURIComponent(inviteToken)}`,
    );
    expect(inviteDetailsRes.status).toBe(200);
    const inviteData = (
      inviteDetailsRes.body as {
        data: {
          email: string;
          fullName: string;
          enrollmentNumber: string;
          department?: string;
          yearOfStudy: number;
          track: string;
          focusArea: string;
        };
      }
    ).data;
    expect(inviteData.email).toBe("neha@example.com");
    expect(inviteData.fullName).toBe("Neha Verma");
    expect(inviteData.enrollmentNumber).toBe("DE2502030");
    expect(inviteData.department).toBe("School of Instrumentation");
    expect(inviteData.yearOfStudy).toBe(2);
    expect(inviteData.track).toBe("Tech");
    expect(inviteData.focusArea).toBe("PCB Design & Hardware Prototyping");

    const badInviteRes = await request(ctx.app).get(
      "/api/v1/auth/invite-details?token=invalid.token.value12345",
    );
    expect(badInviteRes.status).toBe(401);

    // Re-reviewing fails with 409
    const doubleReview = await request(ctx.app)
      .post(`/api/v1/membership/applications/${appId}/review`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "rejected" });
    expect(doubleReview.status).toBe(409);

    // Whitelisted user can register with required academic fields and inherits application details
    const registerRes = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({
        email: "neha@example.com",
        password: "StrongPassword123!",
        enrollmentNumber: "DE2502030",
        department: "School of Instrumentation",
        yearOfStudy: 2,
      });
    expect(registerRes.status).toBe(201);
    const registeredUser = (
      registerRes.body as {
        data: {
          user: {
            fullName: string;
            enrollmentNumber?: string;
            department?: string;
            yearOfStudy?: number;
            track?: string;
            focusArea?: string;
          };
        };
      }
    ).data.user;
    expect(registeredUser.fullName).toBe("Neha Verma");
    expect(registeredUser.enrollmentNumber).toBe("DE2502030");
    expect(registeredUser.department).toBe("School of Instrumentation");
    expect(registeredUser.yearOfStudy).toBe(2);
    expect(registeredUser.track).toBe("Tech");
    expect(registeredUser.focusArea).toBe("PCB Design & Hardware Prototyping");

    // Year of study auto-increments if recorded in a prior academic cycle (before July 1)
    await MembershipApplicationModel.updateOne(
      { _id: appId },
      { $set: { yearOfStudyAcademicYear: 2025 } },
    );
    const appsAfterRollover = await request(ctx.app)
      .get("/api/v1/membership/applications?status=approved")
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(appsAfterRollover.status).toBe(200);
    const rolledApp = (
      appsAfterRollover.body as { data: Array<{ id: string; yearOfStudy: number }> }
    ).data.find((a) => a.id === appId);
    expect(rolledApp?.yearOfStudy).toBeGreaterThanOrEqual(3);

    // Rejected application does NOT whitelist email, and manual whitelist works
    const rejectApp = await request(ctx.app)
      .post("/api/v1/membership/applications")
      .send({
        fullName: "Rohan Das",
        email: "rohan@example.com",
        enrollmentNumber: "DE2502099",
        yearOfStudy: 1,
        interestCategory: "Outreach",
        interestSubCategory: "Community & Campus PR",
        agreedToGuidelines: true,
      });
    expect(rejectApp.status).toBe(201);
    const rejectAppId = (rejectApp.body as { data: { id: string } }).data.id;

    const rejectRes = await request(ctx.app)
      .post(`/api/v1/membership/applications/${rejectAppId}/review`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "rejected", reviewNote: "Incomplete details" });
    expect(rejectRes.status).toBe(200);

    const rejectedRegister = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({
        fullName: "Rohan Das",
        email: "rohan@example.com",
        password: "StrongPassword123!",
        enrollmentNumber: "DE2502099",
        department: "School of Instrumentation",
        yearOfStudy: 1,
      });
    expect(rejectedRegister.status).toBe(403);

    const manualWhitelist = await request(ctx.app)
      .post("/api/v1/membership/whitelist")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ email: "direct@example.com", note: "Core onboarding" });
    expect(manualWhitelist.status).toBe(201);
    const wlId = (manualWhitelist.body as { data: { id: string } }).data.id;

    const delWhitelist = await request(ctx.app)
      .delete(`/api/v1/membership/whitelist/${wlId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(delWhitelist.status).toBe(200);
  });

  it("supports visitor/non-member event participation, participant role isolation, and hackathon invites by email", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin Host",
      email: "admin-host@iot.edu",
      role: "admin",
    });

    const now = Date.now();
    const sessionEvent = await EventModel.create({
      title: "Intro to PCB Soldering",
      slug: "intro-pcb-soldering",
      description: "Open campus session on hand soldering SMD components.",
      type: "session",
      mode: "in_person",
      venue: "Lab 101",
      startsAt: new Date(now + 24 * 60 * 60 * 1000),
      endsAt: new Date(now + 26 * 60 * 60 * 1000),
      registrationOpensAt: new Date(now - 60 * 60 * 1000),
      registrationClosesAt: new Date(now + 23 * 60 * 60 * 1000),
      capacity: 50,
      registeredCount: 0,
      waitlistEnabled: false,
      waitlistCapacity: null,
      attendancePoints: 5,
      status: "published",
      isPublic: true,
      createdBy: admin.userId,
      coOrganizers: [],
    });

    const competitionEvent = await EventModel.create({
      title: "Campus IoT Hackathon Qualifier",
      slug: "campus-iot-qualifier",
      description: "Team hardware and firmware competition.",
      type: "competition",
      mode: "in_person",
      venue: "Main Auditorium",
      startsAt: new Date(now + 48 * 60 * 60 * 1000),
      endsAt: new Date(now + 60 * 60 * 60 * 1000),
      registrationOpensAt: new Date(now - 60 * 60 * 1000),
      registrationClosesAt: new Date(now + 47 * 60 * 60 * 1000),
      capacity: 50,
      registeredCount: 0,
      waitlistEnabled: false,
      waitlistCapacity: null,
      attendancePoints: 20,
      status: "published",
      isPublic: true,
      createdBy: admin.userId,
      coOrganizers: [],
    });

    // Visitor participating in a session must also set a password
    const sessionVisitorMissingPass = await request(ctx.app)
      .post(`/api/v1/events/${sessionEvent._id.toString()}/participate`)
      .send({
        fullName: "External Visitor",
        email: "visitor@example.com",
        organization: "CS Department",
        notes: "Excited to attend!",
      });
    expect(sessionVisitorMissingPass.status).toBe(400);

    const sessionVisitor = await request(ctx.app)
      .post(`/api/v1/events/${sessionEvent._id.toString()}/participate`)
      .send({
        fullName: "External Visitor",
        email: "visitor@example.com",
        password: "StrongPassword123!",
        organization: "CS Department",
        notes: "Excited to attend!",
      });
    expect(sessionVisitor.status).toBe(201);

    // Visitor participating in a competition must set a password for the participant dashboard
    const missingPassComp = await request(ctx.app)
      .post(`/api/v1/events/${competitionEvent._id.toString()}/participate`)
      .send({
        fullName: "Hackathon Guest",
        email: "guest-hack@example.com",
        participationMode: "team",
        teamName: "WireWizards",
      });
    expect(missingPassComp.status).toBe(400);

    const compVisitor = await request(ctx.app)
      .post(`/api/v1/events/${competitionEvent._id.toString()}/participate`)
      .send({
        fullName: "Hackathon Guest",
        email: "guest-hack@example.com",
        password: "StrongPassword123!",
        organization: "External College",
        participationMode: "team",
        teamName: "WireWizards",
        projectIdea: "Smart energy meter",
      });
    expect(compVisitor.status).toBe(201);
    const compBody = (
      compVisitor.body as {
        data: {
          accessToken?: string;
          user?: { role: string };
          registration: { participationDetails?: { teamName?: string } };
        };
      }
    ).data;
    expect(compBody.user?.role).toBe("participant");
    expect(compBody.accessToken).toBeDefined();
    expect(compBody.registration.participationDetails?.teamName).toBe("WireWizards");

    // Participant cannot access club-member-only endpoints (403)
    const pointsBlocked = await request(ctx.app)
      .get("/api/v1/points/me")
      .set("Authorization", `Bearer ${compBody.accessToken ?? ""}`);
    expect(pointsBlocked.status).toBe(403);

    const projectsBlocked = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${compBody.accessToken ?? ""}`)
      .send({
        title: "Unauthorized Club Project",
        summary: "Should be rejected for non-member participant.",
        description: "Participants cannot propose internal club projects.",
      });
    expect(projectsBlocked.status).toBe(403);

    // Participant CAN join/create hackathon teams and invite club members or participants by email
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Club Member",
      email: "club-member@iot.edu",
    });

    const hackRes = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        title: "Open IoT Hackathon",
        description: "Open to members and external participants.",
        venue: "IoT Lab",
        startsAt: new Date(now + 1000).toISOString(),
        endsAt: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        submissionDeadline: new Date(now + 40 * 60 * 60 * 1000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 4,
        rubric: [{ key: "tech", label: "Tech", maxScore: 10, weight: 1 }],
      });
    expect(hackRes.status).toBe(201);
    const hackId = (hackRes.body as { data: { id: string } }).data.id;

    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/status`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ status: "registration_open" });

    const teamRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${compBody.accessToken ?? ""}`)
      .send({ name: "Hybrid Squad", track: "Embedded" });
    expect(teamRes.status).toBe(201);
    const teamId = (teamRes.body as { data: { id: string } }).data.id;

    const inviteByEmail = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams/${teamId}/invite`)
      .set("Authorization", `Bearer ${compBody.accessToken ?? ""}`)
      .send({ email: "club-member@iot.edu" });
    expect(inviteByEmail.status).toBe(201);

    const acceptRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams/${teamId}/accept`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(acceptRes.status).toBe(200);
  });
});
