import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { UserModel } from "../src/db/models/user.model.js";
import { mediaStorage } from "../src/lib/cloudinary.js";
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

interface Envelope<T> {
  data: T;
}

describe("P1 Audit Fixes (H-01 through H-05)", () => {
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

  it("H-01: co-organizer (member) fetches walk-in member lookup with 200 and excludes admin/participant", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "System Admin",
      email: "admin-h01@iot.edu",
      role: "admin",
    });
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Lead",
      email: "core-h01@iot.edu",
      role: "core",
    });
    const coOrganizer = await createUserAndLogin(ctx.app, {
      fullName: "Member CoOrg",
      email: "coorg-h01@iot.edu",
      role: "member",
    });
    const participant = await createUserAndLogin(ctx.app, {
      fullName: "External Participant",
      email: "participant-h01@iot.edu",
      role: "participant",
    });

    const lookupRes = await request(ctx.app)
      .get("/api/v1/users/lookup?scope=members")
      .set("Authorization", `Bearer ${coOrganizer.accessToken}`);

    expect(lookupRes.status).toBe(200);
    const body = lookupRes.body as Envelope<Array<Record<string, unknown> & { id: string }>>;
    const ids = body.data.map((u) => u.id);
    expect(ids).toContain(core.userId);
    expect(ids).toContain(coOrganizer.userId);
    expect(ids).not.toContain(admin.userId);
    expect(ids).not.toContain(participant.userId);

    for (const item of body.data) {
      expect(item).not.toHaveProperty("email");
      expect(item).not.toHaveProperty("role");
    }

    const shortLookup = await request(ctx.app)
      .get("/api/v1/users/lookup?q=a")
      .set("Authorization", `Bearer ${coOrganizer.accessToken}`);
    expect(shortLookup.status).toBe(400);

    const overLimitLookup = await request(ctx.app)
      .get("/api/v1/users/lookup?q=Member&limit=50")
      .set("Authorization", `Bearer ${coOrganizer.accessToken}`);
    expect(overLimitLookup.status).toBe(400);

    const filteredLookup = await request(ctx.app)
      .get("/api/v1/users/lookup?q=Member&limit=20&role=member")
      .set("Authorization", `Bearer ${coOrganizer.accessToken}`);
    expect(filteredLookup.status).toBe(200);
    const filteredIds = (
      filteredLookup.body as Envelope<Array<{ id: string }>>
    ).data.map((u) => u.id);
    expect(filteredIds).toContain(coOrganizer.userId);
    expect(filteredIds).not.toContain(core.userId);

    const memberDirDenied = await request(ctx.app)
      .get("/api/v1/users?q=Member&limit=20")
      .set("Authorization", `Bearer ${coOrganizer.accessToken}`);
    expect(memberDirDenied.status).toBe(403);

    const coreDirShort = await request(ctx.app)
      .get("/api/v1/users?q=a&limit=20")
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreDirShort.status).toBe(400);

    const coreDirSearch = await request(ctx.app)
      .get("/api/v1/users?q=Member&limit=20&role=member")
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreDirSearch.status).toBe(200);
  });

  it("H-02: authenticated member listProjects with search returns only matching visible projects", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Reviewer",
      email: "core-h02@iot.edu",
      role: "core",
    });
    const memberA = await createUserAndLogin(ctx.app, {
      fullName: "Member Alpha",
      email: "member-a-h02@iot.edu",
      role: "member",
    });
    const memberB = await createUserAndLogin(ctx.app, {
      fullName: "Member Beta",
      email: "member-b-h02@iot.edu",
      role: "member",
    });

    // Active project matching search
    const activeMatch = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${memberB.accessToken}`)
      .send({
        title: "LoRaWAN Weather Node",
        summary: "Solar weather telemetry station",
        description: "End-to-end LoRaWAN environmental telemetry node.",
        tags: ["lorawan", "weather"],
        submitForApproval: true,
      });
    expect(activeMatch.status).toBe(201);
    const activeMatchId = (activeMatch.body as Envelope<{ id: string }>).data.id;
    const approveMatch = await request(ctx.app)
      .post(`/api/v1/projects/${activeMatchId}/review`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "active" });
    expect(approveMatch.status).toBe(200);

    // Active project NOT matching search
    const activeOther = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${memberB.accessToken}`)
      .send({
        title: "BLE Asset Tracker",
        summary: "Indoor proximity beacon",
        description: "Low-power BLE beacon for lab inventory.",
        tags: ["ble"],
        submitForApproval: true,
      });
    expect(activeOther.status).toBe(201);
    const activeOtherId = (activeOther.body as Envelope<{ id: string }>).data.id;
    const approveOther = await request(ctx.app)
      .post(`/api/v1/projects/${activeOtherId}/review`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "active" });
    expect(approveOther.status).toBe(200);

    // Member B's draft matching search (must stay hidden from Member A)
    const hiddenDraft = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${memberB.accessToken}`)
      .send({
        title: "Secret LoRaWAN Mesh",
        summary: "Unpublished draft project",
        description: "Private draft mesh network prototype.",
        tags: ["lorawan"],
      });
    expect(hiddenDraft.status).toBe(201);

    // Member A's own draft matching search (visible to Member A)
    const ownDraft = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${memberA.accessToken}`)
      .send({
        title: "My LoRaWAN Gateway",
        summary: "Personal draft gateway",
        description: "Personal draft LoRaWAN gateway build.",
        tags: ["lorawan"],
      });
    expect(ownDraft.status).toBe(201);

    const searchRes = await request(ctx.app)
      .get("/api/v1/projects?search=LoRaWAN")
      .set("Authorization", `Bearer ${memberA.accessToken}`);

    expect(searchRes.status).toBe(200);
    const searchBody = searchRes.body as Envelope<Array<{ title: string }>>;
    const titles = searchBody.data.map((p) => p.title);
    expect(titles).toContain("LoRaWAN Weather Node");
    expect(titles).toContain("My LoRaWAN Gateway");
    expect(titles).not.toContain("BLE Asset Tracker");
    expect(titles).not.toContain("Secret LoRaWAN Mesh");
  });

  it("H-04: member coOrganizer receives 403 on event edit and banner upload/delete", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Creator",
      email: "core-h04@iot.edu",
      role: "core",
    });
    const coOrg = await createUserAndLogin(ctx.app, {
      fullName: "Member CoOrg",
      email: "coorg-h04@iot.edu",
      role: "member",
    });

    const now = Date.now();
    const createRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Firmware Workshop",
        description: "Hands-on firmware session.",
        type: "workshop",
        mode: "in_person",
        venue: "Lab 1",
        startsAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(now + 26 * 60 * 60 * 1000).toISOString(),
        registrationOpensAt: new Date(now - 60 * 60 * 1000).toISOString(),
        registrationClosesAt: new Date(
          now + 23 * 60 * 60 * 1000,
        ).toISOString(),
        capacity: 20,
        attendancePoints: 10,
        coOrganizers: [coOrg.userId],
      });
    expect(createRes.status).toBe(201);
    const eventId = (createRes.body as Envelope<{ id: string }>).data.id;

    const editRes = await request(ctx.app)
      .patch(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${coOrg.accessToken}`)
      .send({ title: "Hijacked Title" });
    expect(editRes.status).toBe(403);

    const bannerUploadRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${coOrg.accessToken}`)
      .attach("banner", VALID_PNG, "banner.png");
    expect(bannerUploadRes.status).toBe(403);

    const bannerDeleteRes = await request(ctx.app)
      .delete(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${coOrg.accessToken}`);
    expect(bannerDeleteRes.status).toBe(403);
  });

  it("H-05: avatar upload rolls back Cloudinary asset on DB save failure and safe-deletes on delete error", async () => {
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Avatar Member",
      email: "avatar-h05@iot.edu",
      role: "member",
    });

    // 1. Initial upload succeeds
    const firstUpload = await request(ctx.app)
      .post("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${member.accessToken}`)
      .attach("avatar", VALID_PNG, "avatar1.png");
    expect(firstUpload.status).toBe(200);
    const firstBody = firstUpload.body as Envelope<{
      avatar: { publicId: string };
    }>;
    const firstPublicId = firstBody.data.avatar.publicId;

    // 2. DB save failure triggers rollback deletion of newly uploaded asset
    const saveSpy = vi
      .spyOn(UserModel.prototype, "save")
      .mockRejectedValueOnce(new Error("Simulated DB save failure"));

    const failedUpload = await request(ctx.app)
      .post("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${member.accessToken}`)
      .attach("avatar", VALID_PNG, "avatar2.png");
    saveSpy.mockRestore();

    expect(failedUpload.status).toBe(500);
    expect(ctx.deletedMediaIds.length).toBeGreaterThanOrEqual(1);
    expect(ctx.deletedMediaIds).not.toContain(firstPublicId);

    // 3. Cloudinary delete failure during avatar removal does not 500 after DB update
    const deleteSpy = vi
      .spyOn(mediaStorage, "deleteImage")
      .mockRejectedValueOnce(new Error("Cloudinary transient error"));

    const deleteRes = await request(ctx.app)
      .delete("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${member.accessToken}`);
    deleteSpy.mockRestore();

    expect(deleteRes.status).toBe(200);
    const deleteBody = deleteRes.body as Envelope<{ avatar?: unknown }>;
    expect(deleteBody.data.avatar).toBeUndefined();
  });
});
