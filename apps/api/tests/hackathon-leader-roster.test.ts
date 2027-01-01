import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { HackathonTeamDto } from "@iot-club/shared";
import {
  HackathonModel,
  HackathonTeamMemberModel,
  HackathonTeamModel,
} from "../src/db/models/hackathon.model.js";
import { UserModel } from "../src/db/models/user.model.js";
import { backfillHackathonTeamRosters } from "../src/services/hackathons/hackathon-phase.service.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Hackathon Leader-Only Roster, Edit Lock & Legacy Safety", () => {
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

  async function createOpenHackathon(
    coreToken: string,
    overrides?: {
      requiresPayment?: boolean;
      feeAmount?: number;
      eligibility?: "open" | "college";
    },
  ) {
    const now = Date.now();
    const res = await request(ctx.app)
      .post("/api/v1/hackathons")
      .set("Authorization", `Bearer ${coreToken}`)
      .send({
        title: "Leader Roster Sprint",
        description: "Leader-only team registration and roster audit.",
        venue: "IoT Lab",
        startsAt: new Date(now + 172_800_000).toISOString(),
        endsAt: new Date(now + 259_200_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 86_400_000).toISOString(),
        submissionDeadline: new Date(now + 200_000_000).toISOString(),
        minTeamSize: 1,
        maxTeamSize: 4,
        ...(overrides?.eligibility ? { eligibility: overrides.eligibility } : {}),
        rubric: [{ key: "tech", label: "Tech", maxScore: 50, weight: 1 }],
        tracks: ["Embedded", "AI"],
        ...(overrides?.requiresPayment
          ? {
              requiresPayment: true,
              feeAmount: overrides.feeAmount ?? 250,
              upiId: "iotclub@upi",
              bankingName: "IoT Club",
            }
          : {}),
      })
      .expect(201);
    const hackId = (res.body as { data: { id: string } }).data.id;
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/status`)
      .set("Authorization", `Bearer ${coreToken}`)
      .send({ status: "registration_open" })
      .expect(200);
    return hackId;
  }

  it("blocks team editing after status leaves registration_open, after registrationClosesAt passes, or after payment confirmed", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Organizer",
      email: "core-lock@iot.edu",
      enrollmentNumber: "23BTCORE1",
      role: "core",
    });
    const leader = await createUserAndLogin(ctx.app, {
      fullName: "Team Leader",
      email: "leader-lock@iot.edu",
      enrollmentNumber: "23BTLEAD1",
      role: "member",
    });

    const hackId = await createOpenHackathon(core.accessToken);
    const createRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({
        name: "Lock Test Squad",
        track: "Embedded",
        leader: {
          fullName: "Team Leader",
          enrollmentNumber: "23BTLEAD1",
          phone: "+91 98765-43210",
        },
        roster: [
          {
            fullName: "Alice Dev",
            enrollmentNumber: "23BT001",
            email: "alice@iot.edu",
            phone: "9876543211",
          },
        ],
      })
      .expect(201);
    const teamId = (createRes.body as { data: HackathonTeamDto }).data.id;

    // Allowed while registration_open and before deadline (and no self-conflict on own email/enrollment)
    const editOk = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackId}/teams/${teamId}`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({
        name: "Lock Test Squad v2",
        track: "AI",
        leader: {
          fullName: "Team Leader",
          enrollmentNumber: "23BTLEAD1",
          phone: "9876543210",
        },
        roster: [
          {
            fullName: "Alice Dev",
            enrollmentNumber: "23BT001",
            email: "alice@iot.edu",
            phone: "9876543211",
          },
        ],
      });
    expect(editOk.status).toBe(200);

    // 1) Payment confirmed -> 403
    await HackathonTeamModel.updateOne(
      { _id: teamId },
      { $set: { paymentStatus: "confirmed" } },
    );
    const editAfterConfirm = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackId}/teams/${teamId}`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ name: "Confirmed Edit" });
    expect(editAfterConfirm.status).toBe(403);
    await HackathonTeamModel.updateOne(
      { _id: teamId },
      { $set: { paymentStatus: "not_required" } },
    );

    // 2) Past registrationClosesAt -> 403
    await HackathonModel.updateOne(
      { _id: hackId },
      { $set: { registrationClosesAt: new Date(Date.now() - 60_000) } },
    );
    const editPastDeadline = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackId}/teams/${teamId}`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ name: "Too Late" });
    expect(editPastDeadline.status).toBe(403);
    expect(
      (editPastDeadline.body as { error: { message: string } }).error.message,
    ).toContain("Registration is closed. Team details can no longer be edited.");

    // 3) Restore future deadline, transition status to in_progress -> 403
    await HackathonModel.updateOne(
      { _id: hackId },
      { $set: { registrationClosesAt: new Date(Date.now() + 86_400_000) } },
    );
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/status`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "in_progress" })
      .expect(200);

    const editAfterStatus = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackId}/teams/${teamId}`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ name: "In Progress Edit" });
    expect(editAfterStatus.status).toBe(403);
  });

  it("validates leader profile matching, backfills empty participant fields, blocks judge emails, and redacts PII for non-leaders", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Staff",
      email: "core-prof@iot.edu",
      enrollmentNumber: "23BTCORE9",
      role: "core",
    });
    const judge = await createUserAndLogin(ctx.app, {
      fullName: "Judge User",
      email: "judge-prof@iot.edu",
      enrollmentNumber: "23BTJUDGE",
      role: "member",
    });
    // Email-only participant (no enrollmentNumber yet)
    const emailOnly = await createUserAndLogin(ctx.app, {
      fullName: "Participant One",
      email: "emailonly@iot.edu",
      role: "participant",
    });
    const otherViewer = await createUserAndLogin(ctx.app, {
      fullName: "Other Viewer",
      email: "viewer@iot.edu",
      enrollmentNumber: "23BTVIEW1",
      role: "member",
    });

    const hackId = await createOpenHackathon(core.accessToken);
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/judges`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ userId: judge.userId, assignedTracks: ["Embedded"] })
      .expect(201);

    // Mismatched leader fullName -> 400
    const badName = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${emailOnly.accessToken}`)
      .send({
        name: "Bad Name Team",
        track: "Embedded",
        leader: {
          fullName: "Wrong Name",
          enrollmentNumber: "23BTNEW01",
          phone: "9876543210",
        },
      });
    expect(badName.status).toBe(400);

    // Mismatched leader email -> 400
    const badEmail = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${emailOnly.accessToken}`)
      .send({
        name: "Bad Email Team",
        track: "Embedded",
        leader: {
          fullName: "Participant One",
          enrollmentNumber: "23BTNEW01",
          email: "spoofed@iot.edu",
          phone: "9876543210",
        },
      });
    expect(badEmail.status).toBe(400);

    // Judge email in roster -> 403
    const judgeInRoster = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${emailOnly.accessToken}`)
      .send({
        name: "Judge Roster Team",
        track: "Embedded",
        leader: {
          fullName: "Participant One",
          enrollmentNumber: "23BTNEW01",
          phone: "9876543210",
        },
        roster: [
          {
            fullName: "Judge User",
            enrollmentNumber: "23BTJUDGE",
            email: "judge-prof@iot.edu",
            phone: "9876543211",
          },
        ],
      });
    expect(judgeInRoster.status).toBe(403);

    // Solo team with missing profile fields succeeds & backfills empty User fields without overwriting fullName
    const soloRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${emailOnly.accessToken}`)
      .send({
        name: "Solo Squad",
        track: "Embedded",
        leader: {
          fullName: "participant one",
          enrollmentNumber: "23BTNEW01",
          phone: "9876543210",
          branch: "ECE",
          year: 2,
        },
        roster: [],
      });
    expect(soloRes.status).toBe(201);
    const soloTeam = (soloRes.body as { data: HackathonTeamDto }).data;
    expect(soloTeam.memberCount).toBe(1);
    expect(soloTeam.roster).toHaveLength(1);
    expect(soloTeam.roster[0]?.role).toBe("leader");

    const updatedUser = await UserModel.findById(emailOnly.userId).lean();
    expect(updatedUser?.fullName).toBe("Participant One");
    expect(updatedUser?.enrollmentNumber).toBe("23BTNEW01");
    expect(updatedUser?.department).toBe("ECE");
    expect(updatedUser?.yearOfStudy).toBe(2);

    // Mismatched leader enrollmentNumber on PATCH -> 400
    const badEnrollment = await request(ctx.app)
      .patch(`/api/v1/hackathons/${hackId}/teams/${soloTeam.id}`)
      .set("Authorization", `Bearer ${emailOnly.accessToken}`)
      .send({
        leader: {
          fullName: "Participant One",
          enrollmentNumber: "23BTOTHER99",
          phone: "9876543210",
        },
      });
    expect(badEnrollment.status).toBe(400);

    // PII stripped for non-leader/non-staff viewer
    const viewerDetail = await request(ctx.app)
      .get(`/api/v1/hackathons/${hackId}`)
      .set("Authorization", `Bearer ${otherViewer.accessToken}`)
      .expect(200);
    const viewedTeams = (
      viewerDetail.body as { data: { teams: HackathonTeamDto[] } }
    ).data.teams;
    expect(viewedTeams[0]?.roster[0]?.email).toBeUndefined();
    expect(viewedTeams[0]?.roster[0]?.phone).toBeUndefined();
    expect(viewedTeams[0]?.roster[0]?.enrollmentNumber).toBeUndefined();
  });

  it("enforces all 4 duplicate-email 409 cases, duplicate enrollmentNumber 409, blocks core/admin emails, and returns teams via /teams/me", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Staff",
      email: "core-dup@iot.edu",
      enrollmentNumber: "23BTCORE2",
      role: "core",
    });
    const leader1 = await createUserAndLogin(ctx.app, {
      fullName: "Leader One",
      email: "leader1@iot.edu",
      enrollmentNumber: "23BTLEAD2",
      role: "member",
    });
    const leader2 = await createUserAndLogin(ctx.app, {
      fullName: "Leader Two",
      email: "leader2@iot.edu",
      enrollmentNumber: "23BTLEAD3",
      role: "member",
    });
    const teammateAsLeader = await createUserAndLogin(ctx.app, {
      fullName: "Bob Roster",
      email: "bob-roster@iot.edu",
      enrollmentNumber: "23BTBOB1",
      role: "participant",
    });

    const hackId = await createOpenHackathon(core.accessToken);

    // Case 1: Duplicate emails inside the same team's roster -> 409
    const dupInside = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${leader1.accessToken}`)
      .send({
        name: "Dup Inside",
        track: "Embedded",
        leader: {
          fullName: "Leader One",
          enrollmentNumber: "23BTLEAD2",
          phone: "9876543210",
        },
        roster: [
          {
            fullName: "Dup A",
            enrollmentNumber: "23BT101",
            email: "same@iot.edu",
            phone: "9876543210",
          },
          {
            fullName: "Dup B",
            enrollmentNumber: "23BT102",
            email: "SAME@iot.edu",
            phone: "9876543211",
          },
        ],
      });
    expect(dupInside.status).toBe(409);

    // Case 2: Leader's own email repeated inside roster -> 409
    const dupLeaderSelf = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${leader1.accessToken}`)
      .send({
        name: "Dup Leader",
        track: "Embedded",
        leader: {
          fullName: "Leader One",
          enrollmentNumber: "23BTLEAD2",
          phone: "9876543210",
        },
        roster: [
          {
            fullName: "Leader Copy",
            enrollmentNumber: "23BT103",
            email: "LEADER1@iot.edu",
            phone: "9876543212",
          },
        ],
      });
    expect(dupLeaderSelf.status).toBe(409);

    // Core/admin email blocked -> 403
    const coreInRoster = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${leader1.accessToken}`)
      .send({
        name: "Staff Teammate",
        track: "Embedded",
        leader: {
          fullName: "Leader One",
          enrollmentNumber: "23BTLEAD2",
          phone: "9876543210",
        },
        roster: [
          {
            fullName: "Core Staff",
            enrollmentNumber: "23BT104",
            email: "core-dup@iot.edu",
            phone: "9876543213",
          },
        ],
      });
    expect(coreInRoster.status).toBe(403);

    // Valid Team 1 with bob-roster@iot.edu / 23BTBOB1
    await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${leader1.accessToken}`)
      .send({
        name: "Team Alpha",
        track: "Embedded",
        leader: {
          fullName: "Leader One",
          enrollmentNumber: "23BTLEAD2",
          phone: "9876543210",
        },
        roster: [
          {
            fullName: "Bob Roster",
            enrollmentNumber: "23BTBOB1",
            email: "bob-roster@iot.edu",
            phone: "9876543214",
          },
        ],
      })
      .expect(201);

    // Case 3: Roster email already used by another team's leader or teammate -> 409
    const crossTeamRosterDup = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${leader2.accessToken}`)
      .send({
        name: "Team Beta",
        track: "AI",
        leader: {
          fullName: "Leader Two",
          enrollmentNumber: "23BTLEAD3",
          phone: "9876543210",
        },
        roster: [
          {
            fullName: "Bob Copy",
            enrollmentNumber: "23BT999",
            email: "bob-roster@iot.edu",
            phone: "9876543215",
          },
        ],
      });
    expect(crossTeamRosterDup.status).toBe(409);

    // Duplicate enrollmentNumber across teams -> 409
    const crossTeamEnrollmentDup = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${leader2.accessToken}`)
      .send({
        name: "Team Beta Enrollment",
        track: "AI",
        leader: {
          fullName: "Leader Two",
          enrollmentNumber: "23BTLEAD3",
          phone: "9876543210",
        },
        roster: [
          {
            fullName: "Bob Copy",
            enrollmentNumber: "23BTBOB1",
            email: "fresh-email@iot.edu",
            phone: "9876543215",
          },
        ],
      });
    expect(crossTeamEnrollmentDup.status).toBe(409);

    // Case 4: User creating a team whose account email is already in another team's roster -> 409
    const leaderInOtherRoster = await request(ctx.app)
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set("Authorization", `Bearer ${teammateAsLeader.accessToken}`)
      .send({
        name: "Team Gamma",
        track: "AI",
        leader: {
          fullName: "Bob Roster",
          enrollmentNumber: "23BTBOB1",
          phone: "9876543214",
        },
        roster: [],
      });
    expect(leaderInOtherRoster.status).toBe(409);

    // GET /hackathons/teams/me returns Leader One's team with unified roster
    const myTeamsRes = await request(ctx.app)
      .get("/api/v1/hackathons/teams/me")
      .set("Authorization", `Bearer ${leader1.accessToken}`)
      .expect(200);
    const myTeams = (myTeamsRes.body as { data: HackathonTeamDto[] }).data;
    expect(myTeams).toHaveLength(1);
    expect(myTeams[0]?.name).toBe("Team Alpha");
    expect(myTeams[0]?.roster).toHaveLength(2);
    expect(myTeams[0]?.memberCount).toBe(2);
  });

  it("loads and checks in legacy team documents without roster/memberEmails without 500 and backfills cleanly", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Legacy",
      email: "core-legacy@iot.edu",
      enrollmentNumber: "23BTCORE3",
      role: "core",
    });
    const legacyLead = await createUserAndLogin(ctx.app, {
      fullName: "Legacy Lead",
      email: "legacy-lead@iot.edu",
      enrollmentNumber: "23BTLEG1",
      role: "member",
    });
    const legacyMate = await createUserAndLogin(ctx.app, {
      fullName: "Legacy Mate",
      email: "legacy-mate@iot.edu",
      enrollmentNumber: "23BTLEG2",
      role: "member",
    });

    const hackId = await createOpenHackathon(core.accessToken);
    const legacyTeam = await HackathonTeamModel.create({
      hackathonId: hackId,
      name: "Legacy Squad",
      track: "Embedded",
      status: "registered",
      createdBy: legacyLead.userId,
      memberCount: 2,
    });
    const [leadMember, mateMember] = await HackathonTeamMemberModel.create([
      {
        hackathonId: hackId,
        teamId: legacyTeam._id,
        userId: legacyLead.userId,
        role: "leader",
        status: "active",
      },
      {
        hackathonId: hackId,
        teamId: legacyTeam._id,
        userId: legacyMate.userId,
        role: "member",
        status: "active",
      },
    ]);

    // GET /hackathons/:id loads legacy team without 500
    const detailRes = await request(ctx.app)
      .get(`/api/v1/hackathons/${hackId}`)
      .set("Authorization", `Bearer ${legacyLead.accessToken}`)
      .expect(200);
    const teams = (
      detailRes.body as { data: { teams: HackathonTeamDto[] } }
    ).data.teams;
    expect(teams).toHaveLength(1);
    expect(teams[0]?.roster).toHaveLength(2);

    // Check-in legacy member without 500
    await request(ctx.app)
      .post(
        `/api/v1/hackathons/${hackId}/teams/${legacyTeam._id.toString()}/members/${mateMember?._id.toString() ?? ""}/check-in`,
      )
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ checkedIn: true })
      .expect(200);

    // Backfill populates roster, memberEmails, and memberEnrollmentNumbers idempotently
    const backfillResult = await backfillHackathonTeamRosters();
    expect(backfillResult.updatedCount).toBe(1);
    const updatedDoc = await HackathonTeamModel.findById(legacyTeam._id).lean();
    expect(updatedDoc?.memberEmails).toEqual([
      "legacy-lead@iot.edu",
      "legacy-mate@iot.edu",
    ]);
    expect(updatedDoc?.memberEnrollmentNumbers).toEqual([
      "23BTLEG1",
      "23BTLEG2",
    ]);
    expect(updatedDoc?.roster).toHaveLength(1);
    expect(leadMember?._id).toBeDefined();
  });

  it("enforces college vs open eligibility: requires enrollmentNumber for college, allows multiple no-enrollment teams for open", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Elig",
      email: "core-elig@iot.edu",
      enrollmentNumber: "23BTCOREE1",
      role: "core",
    });
    const openLead1 = await createUserAndLogin(ctx.app, {
      fullName: "Open Lead One",
      email: "open1@iot.edu",
      role: "participant",
    });
    const openLead2 = await createUserAndLogin(ctx.app, {
      fullName: "Open Lead Two",
      email: "open2@iot.edu",
      role: "participant",
    });
    const openLead3 = await createUserAndLogin(ctx.app, {
      fullName: "Open Lead Three",
      email: "open3@iot.edu",
      role: "participant",
    });
    const openLead4 = await createUserAndLogin(ctx.app, {
      fullName: "Open Lead Four",
      email: "open4@iot.edu",
      role: "participant",
    });

    // 1) College hackathon allows Stage 1 draft, then rejects missing leader/teammate enrollmentNumber on Stage 2 finalize
    const collegeHackId = await createOpenHackathon(core.accessToken, {
      eligibility: "college",
    });
    const draftRes = await request(ctx.app)
      .post(`/api/v1/hackathons/${collegeHackId}/teams`)
      .set("Authorization", `Bearer ${openLead1.accessToken}`)
      .send({
        name: "College No Leader Enroll",
        track: "Embedded",
        leader: {
          fullName: "Open Lead One",
          phone: "9876543210",
        },
        roster: [
          {
            fullName: "Teammate One",
            email: "mate1-col@iot.edu",
            phone: "9876543211",
          },
        ],
      });
    expect(draftRes.status).toBe(201);
    const draftTeamId = (draftRes.body as { data: { id: string } }).data.id;

    const finalizeMissingEnroll = await request(ctx.app)
      .post(`/api/v1/hackathons/${collegeHackId}/teams/${draftTeamId}/register`)
      .set("Authorization", `Bearer ${openLead1.accessToken}`)
      .send({ eligibilityConfirmed: true });
    expect(finalizeMissingEnroll.status).toBe(400);

    // 2) Open hackathon accepts multiple teams with no enrollmentNumber (no E11000 / 500)
    const openHackId = await createOpenHackathon(core.accessToken, {
      eligibility: "open",
    });
    await request(ctx.app)
      .post(`/api/v1/hackathons/${openHackId}/teams`)
      .set("Authorization", `Bearer ${openLead2.accessToken}`)
      .send({
        name: "Open Squad One",
        track: "Embedded",
        leader: {
          fullName: "Open Lead Two",
          phone: "9876543212",
        },
        roster: [
          {
            fullName: "External Guest A",
            email: "guest-a@example.com",
            phone: "9876543213",
          },
        ],
      })
      .expect(201);

    await request(ctx.app)
      .post(`/api/v1/hackathons/${openHackId}/teams`)
      .set("Authorization", `Bearer ${openLead3.accessToken}`)
      .send({
        name: "Open Squad Two",
        track: "AI",
        leader: {
          fullName: "Open Lead Three",
          phone: "9876543214",
        },
        roster: [
          {
            fullName: "External Guest B",
            email: "guest-b@example.com",
            phone: "9876543215",
          },
        ],
      })
      .expect(201);

    // Switching open -> college blocked (400) when existing teams lack enrollmentNumber
    const switchBlocked = await request(ctx.app)
      .patch(`/api/v1/hackathons/${openHackId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ eligibility: "college" });
    expect(switchBlocked.status).toBe(400);

    // Still returns 409 if two teams in an open hackathon submit the same non-empty enrollmentNumber
    await request(ctx.app)
      .post(`/api/v1/hackathons/${openHackId}/teams`)
      .set("Authorization", `Bearer ${openLead4.accessToken}`)
      .send({
        name: "Open With Enroll",
        track: "AI",
        leader: {
          fullName: "Open Lead Four",
          enrollmentNumber: "23BTOPEN99",
          phone: "9876543216",
        },
      })
      .expect(201);

    const openLead5 = await createUserAndLogin(ctx.app, {
      fullName: "Open Lead Five",
      email: "open5@iot.edu",
      role: "participant",
    });
    const dupNonEmptyEnroll = await request(ctx.app)
      .post(`/api/v1/hackathons/${openHackId}/teams`)
      .set("Authorization", `Bearer ${openLead5.accessToken}`)
      .send({
        name: "Open Dup Enroll",
        track: "AI",
        leader: {
          fullName: "Open Lead Five",
          enrollmentNumber: "23BTOPEN99",
          phone: "9876543217",
        },
      });
    expect(dupNonEmptyEnroll.status).toBe(409);
  });
});
