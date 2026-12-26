import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Project Team Management (Join Requests & Leader Invites)", () => {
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

  it("supports join request -> approve/reject and leader invite -> accept/decline lifecycles with duplicate & RBAC guards", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      role: "admin",
      email: "admin-ptm@iot.edu",
      fullName: "Admin User",
    });
    const core = await createUserAndLogin(ctx.app, {
      role: "core",
      email: "core-ptm@iot.edu",
      fullName: "Core User",
    });
    const leader = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "leader-ptm@iot.edu",
      fullName: "Project Leader",
    });
    const requester1 = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "req1-ptm@iot.edu",
      fullName: "Requester One",
    });
    const requester2 = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "req2-ptm@iot.edu",
      fullName: "Requester Two",
    });
    const invitee1 = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "inv1-ptm@iot.edu",
      fullName: "Invitee One",
    });
    const invitee2 = await createUserAndLogin(ctx.app, {
      role: "member",
      email: "inv2-ptm@iot.edu",
      fullName: "Invitee Two",
    });
    const participant = await createUserAndLogin(ctx.app, {
      role: "participant",
      email: "part-ptm@iot.edu",
      fullName: "Participant User",
    });

    const projRes = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({
        title: "Autonomous Rover",
        summary: "ROS2 rover with LiDAR SLAM and telemetry.",
        description: "Full hardware + firmware stack for autonomous navigation.",
        tags: ["ros2", "lidar"],
        submitForApproval: false,
      });
    expect(projRes.status).toBe(201);
    const projectId = (projRes.body as { data: { id: string } }).data.id;

    // 1. Admin and participant are blocked (403) from requesting to join, inviting, or viewing invites
    const adminReq = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/request-join`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(adminReq.status).toBe(403);

    const coreReq = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/request-join`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreReq.status).toBe(403);

    const partReq = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/request-join`)
      .set("Authorization", `Bearer ${participant.accessToken}`);
    expect(partReq.status).toBe(403);

    const inviteAdmin = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/invite`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ userId: admin.userId, role: "contributor" });
    expect(inviteAdmin.status).toBe(403);

    const invitePart = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/invite`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ userId: participant.userId, role: "contributor" });
    expect(invitePart.status).toBe(403);

    // 2. Join Request lifecycle: request -> duplicate blocked -> non-leader blocked -> approve / reject
    const req1Res = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/request-join`)
      .set("Authorization", `Bearer ${requester1.accessToken}`);
    expect(req1Res.status).toBe(201);

    const req1Dup = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/request-join`)
      .set("Authorization", `Bearer ${requester1.accessToken}`);
    expect(req1Dup.status).toBe(409);

    const req2Res = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/request-join`)
      .set("Authorization", `Bearer ${requester2.accessToken}`);
    expect(req2Res.status).toBe(201);

    const detailRes = await request(ctx.app)
      .get(`/api/v1/projects/${projectId}`)
      .set("Authorization", `Bearer ${leader.accessToken}`);
    expect(detailRes.status).toBe(200);
    const memberships = (
      detailRes.body as {
        data: {
          memberships: Array<{ id: string; userId: string; status: string }>;
        };
      }
    ).data.memberships;

    const m1 = memberships.find((m) => m.userId === requester1.userId);
    const m2 = memberships.find((m) => m.userId === requester2.userId);
    expect(m1?.status).toBe("requested");
    expect(m2?.status).toBe("requested");
    if (!m1 || !m2) {
      throw new Error("Expected requested memberships to exist");
    }

    // Non-leader member cannot approve/reject
    const nonLeaderReview = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/requests/${m1.id}/review`)
      .set("Authorization", `Bearer ${invitee1.accessToken}`)
      .send({ action: "approve" });
    expect(nonLeaderReview.status).toBe(403);

    // Leader approves requester1, rejects requester2
    const approveRes = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/requests/${m1.id}/review`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ action: "approve" });
    expect(approveRes.status).toBe(200);

    const rejectRes = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/requests/${m2.id}/review`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ action: "reject" });
    expect(rejectRes.status).toBe(200);

    // Already-active requester1 cannot be invited or request again
    const dupInviteActive = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/invite`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ userId: requester1.userId, role: "contributor" });
    expect(dupInviteActive.status).toBe(409);

    // 3. Leader Invite lifecycle: invite -> duplicate blocked -> inbox listing + notification -> accept / decline
    const inv1Res = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/invite`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ userId: invitee1.userId, role: "contributor" });
    expect(inv1Res.status).toBe(201);

    const inv1Dup = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/invite`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ userId: invitee1.userId, role: "contributor" });
    expect(inv1Dup.status).toBe(409);

    const inv2Res = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/invite`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({ userId: invitee2.userId, role: "contributor" });
    expect(inv2Res.status).toBe(201);

    // Invitee1 sees invite in /projects/invites/me and /notifications
    const myInvitesRes = await request(ctx.app)
      .get("/api/v1/projects/invites/me")
      .set("Authorization", `Bearer ${invitee1.accessToken}`);
    expect(myInvitesRes.status).toBe(200);
    expect(
      (myInvitesRes.body as { data: Array<{ projectId: string }> }).data,
    ).toHaveLength(1);

    const myNotifsRes = await request(ctx.app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${invitee1.accessToken}`);
    expect(myNotifsRes.status).toBe(200);
    expect(
      (myNotifsRes.body as { data: Array<{ type: string }> }).data.some(
        (n) => n.type === "project",
      ),
    ).toBe(true);

    // Non-recipient cannot accept or decline invitee1's invite (no pending invite for requester2)
    const nonRecipientAccept = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/accept`)
      .set("Authorization", `Bearer ${requester2.accessToken}`);
    expect(nonRecipientAccept.status).toBe(404);

    // Invitee1 accepts, invitee2 declines
    const acceptRes = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/accept`)
      .set("Authorization", `Bearer ${invitee1.accessToken}`);
    expect(acceptRes.status).toBe(200);

    const declineRes = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/decline`)
      .set("Authorization", `Bearer ${invitee2.accessToken}`);
    expect(declineRes.status).toBe(200);

    // Invitee2's pending invite list is now empty
    const inv2AfterDecline = await request(ctx.app)
      .get("/api/v1/projects/invites/me")
      .set("Authorization", `Bearer ${invitee2.accessToken}`);
    expect(inv2AfterDecline.status).toBe(200);
    expect(
      (inv2AfterDecline.body as { data: unknown[] }).data,
    ).toHaveLength(0);
  });
});
