import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { EventModel } from "../src/db/models/event.model.js";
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
const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const VALID_WEBP = Buffer.from("RIFF\x24\x00\x00\x00WEBPVP8 ", "ascii");
const SPOOFED_TEXT = Buffer.from("not-really-an-image-payload", "utf8");

describe("P4 Event Banners, Project 5-Image Gallery & Media Security", () => {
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

  it("enforces magic-byte & size validation, event banner RBAC, replacement/removal cleanup, and DB rollback cleanup", async () => {
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Organizer",
      email: "core-media@iot.edu",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Regular Member",
      email: "member-media@iot.edu",
      role: "member",
    });
    const participant = await createUserAndLogin(ctx.app, {
      fullName: "Hack Participant",
      email: "participant-media@iot.edu",
      role: "participant",
    });
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Media Admin",
      email: "admin-media@iot.edu",
      role: "admin",
    });

    const now = Date.now();
    // Rejects client-supplied banner metadata on create
    const strictReject = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "Spoofed Banner Event",
        description: "Attempting to supply banner directly in payload.",
        type: "workshop",
        mode: "in_person",
        venue: "Lab 1",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 90_000_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 80_000_000).toISOString(),
        banner: { url: "https://evil.example/a.png", publicId: "x" },
      });
    expect(strictReject.status).toBe(400);

    const eventRes = await request(ctx.app)
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({
        title: "LoRaWAN Field Lab",
        description: "Outdoor antenna tuning and telemetry packet decoding.",
        type: "workshop",
        mode: "in_person",
        venue: "IoT Bench 3",
        startsAt: new Date(now + 86_400_000).toISOString(),
        endsAt: new Date(now + 90_000_000).toISOString(),
        registrationOpensAt: new Date(now - 3_600_000).toISOString(),
        registrationClosesAt: new Date(now + 80_000_000).toISOString(),
      });
    expect(eventRes.status).toBe(201);
    const eventId = (eventRes.body as { data: { id: string } }).data.id;

    // Member & participant are forbidden (403)
    const memberAttempt = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${member.accessToken}`)
      .attach("banner", VALID_PNG, { filename: "b.png", contentType: "image/png" });
    expect(memberAttempt.status).toBe(403);

    const participantAttempt = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${participant.accessToken}`)
      .attach("banner", VALID_PNG, { filename: "b.png", contentType: "image/png" });
    expect(participantAttempt.status).toBe(403);

    // Spoofed content with image/png header is rejected with 400
    const spoofRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .attach("banner", SPOOFED_TEXT, {
        filename: "spoof.png",
        contentType: "image/png",
      });
    expect(spoofRes.status).toBe(400);

    // Oversized file (> 5 MB) is rejected with 400
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 64, 0);
    VALID_PNG.copy(oversized, 0);
    const oversizeRes = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .attach("banner", oversized, {
        filename: "huge.png",
        contentType: "image/png",
      });
    expect(oversizeRes.status).toBe(400);

    // Upload initial banner
    const firstUpload = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .attach("banner", VALID_PNG, { filename: "b1.png", contentType: "image/png" });
    expect(firstUpload.status).toBe(200);
    const firstBanner = (
      firstUpload.body as { data: { banner: { url: string; publicId: string } } }
    ).data.banner;
    expect(firstBanner.publicId).toContain("iot-club/events/");

    // Replace banner -> previous publicId destroyed
    const replaceUpload = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .attach("banner", VALID_JPEG, { filename: "b2.jpg", contentType: "image/jpeg" });
    expect(replaceUpload.status).toBe(200);
    const secondBanner = (
      replaceUpload.body as { data: { banner: { publicId: string } } }
    ).data.banner;
    expect(secondBanner.publicId).not.toBe(firstBanner.publicId);
    expect(ctx.deletedMediaIds).toContain(firstBanner.publicId);

    // DB save failure after upload cleans up newly uploaded asset
    const beforeRollbackUploadCounter = ctx.uploadCounter;
    const saveSpy = vi
      .spyOn(
        EventModel.prototype as unknown as { save: () => Promise<unknown> },
        "save",
      )
      .mockRejectedValueOnce(new Error("Simulated DB save failure"));
    try {
      const failRes = await request(ctx.app)
        .post(`/api/v1/events/${eventId}/banner`)
        .set("Authorization", `Bearer ${core.accessToken}`)
        .attach("banner", VALID_WEBP, {
          filename: "b3.webp",
          contentType: "image/webp",
        });
      expect(failRes.status).toBe(500);
      expect(ctx.uploadCounter).toBe(beforeRollbackUploadCounter + 1);
      expect(
        ctx.deletedMediaIds.some((id) => id.includes(`asset-${ctx.uploadCounter}`)),
      ).toBe(true);
    } finally {
      saveSpy.mockRestore();
    }

    // Delete banner -> member blocked (403), core succeeds (200) & destroys secondBanner.publicId
    const memberDelete = await request(ctx.app)
      .delete(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberDelete.status).toBe(403);

    const deleteBannerRes = await request(ctx.app)
      .delete(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(deleteBannerRes.status).toBe(200);
    expect(
      (deleteBannerRes.body as { data: { banner?: unknown } }).data.banner,
    ).toBeUndefined();
    expect(ctx.deletedMediaIds).toContain(secondBanner.publicId);

    // Upload banner again then delete draft event -> destroys banner asset
    const thirdUpload = await request(ctx.app)
      .post(`/api/v1/events/${eventId}/banner`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .attach("banner", VALID_PNG, { filename: "b4.png", contentType: "image/png" });
    const thirdPublicId = (
      thirdUpload.body as { data: { banner: { publicId: string } } }
    ).data.banner.publicId;

    const coreDeleteDraftRes = await request(ctx.app)
      .delete(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreDeleteDraftRes.status).toBe(403);

    const memberDeleteDraftRes = await request(ctx.app)
      .delete(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberDeleteDraftRes.status).toBe(403);

    const deleteDraftRes = await request(ctx.app)
      .delete(`/api/v1/events/${eventId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(deleteDraftRes.status).toBe(200);
    expect(ctx.deletedMediaIds).toContain(thirdPublicId);
  });

  it("enforces project ownership, 5-image cap, cover promotion, and draft cleanup", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin Reviewer",
      email: "admin-proj@iot.edu",
      role: "admin",
    });
    const leader = await createUserAndLogin(ctx.app, {
      fullName: "Project Leader",
      email: "leader-proj@iot.edu",
      role: "member",
    });
    const outsider = await createUserAndLogin(ctx.app, {
      fullName: "Other Member",
      email: "outsider-proj@iot.edu",
      role: "member",
    });

    const createRes = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .send({
        title: "Autonomous Rover Base",
        summary: "Four-wheel telemetry rover with LIDAR obstacle avoidance.",
        description:
          "STM32 motor controller plus Raspberry Pi companion board running ROS2 navigation.",
        tags: ["ros2", "stm32"],
        submitForApproval: false,
      });
    expect(createRes.status).toBe(201);
    const projectId = (createRes.body as { data: { id: string } }).data.id;

    // Non-leader outsider cannot upload, set cover, delete image, or delete draft
    const outsiderUpload = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/images`)
      .set("Authorization", `Bearer ${outsider.accessToken}`)
      .attach("images", VALID_PNG, { filename: "p1.png", contentType: "image/png" });
    expect(outsiderUpload.status).toBe(403);

    // Leader uploads 3 images -> first marked as cover
    const batch1 = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/images`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .attach("images", VALID_PNG, { filename: "p1.png", contentType: "image/png" })
      .attach("images", VALID_JPEG, { filename: "p2.jpg", contentType: "image/jpeg" })
      .attach("images", VALID_WEBP, { filename: "p3.webp", contentType: "image/webp" });
    expect(batch1.status).toBe(200);
    const batch1Images = (
      batch1.body as {
        data: {
          images: Array<{ id: string; publicId: string; isCover: boolean }>;
        };
      }
    ).data.images;
    expect(batch1Images).toHaveLength(3);
    expect(batch1Images[0]?.isCover).toBe(true);
    expect(batch1Images[1]?.isCover).toBe(false);
    expect(batch1Images[0]?.publicId).toContain("iot-club/projects/");

    // Draft project images are NOT exposed publicly before approval
    const unauthDraftDetail = await request(ctx.app).get(
      `/api/v1/projects/${projectId}`,
    );
    expect(unauthDraftDetail.status).toBe(404);

    // Upload 2 more -> 5/5 allowed
    const batch2 = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/images`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .attach("images", VALID_PNG, { filename: "p4.png", contentType: "image/png" })
      .attach("images", VALID_PNG, { filename: "p5.png", contentType: "image/png" });
    expect(batch2.status).toBe(200);
    const allFive = (
      batch2.body as {
        data: {
          images: Array<{ id: string; publicId: string; isCover: boolean }>;
        };
      }
    ).data.images;
    expect(allFive).toHaveLength(5);

    // Attempting 6th image -> 400 Bad Request
    const sixthAttempt = await request(ctx.app)
      .post(`/api/v1/projects/${projectId}/images`)
      .set("Authorization", `Bearer ${leader.accessToken}`)
      .attach("images", VALID_PNG, { filename: "p6.png", contentType: "image/png" });
    expect(sixthAttempt.status).toBe(400);

    // Set 3rd image as cover, reject outsider
    const thirdImage = allFive[2];
    expect(thirdImage).toBeDefined();
    if (!thirdImage) throw new Error("Expected 3rd image");

    const outsiderCover = await request(ctx.app)
      .patch(`/api/v1/projects/${projectId}/images/${thirdImage.id}/cover`)
      .set("Authorization", `Bearer ${outsider.accessToken}`);
    expect(outsiderCover.status).toBe(403);

    const setCoverRes = await request(ctx.app)
      .patch(`/api/v1/projects/${projectId}/images/${thirdImage.id}/cover`)
      .set("Authorization", `Bearer ${leader.accessToken}`);
    expect(setCoverRes.status).toBe(200);
    const afterCover = (
      setCoverRes.body as {
        data: { images: Array<{ id: string; isCover: boolean }> };
      }
    ).data.images;
    expect(afterCover.find((i) => i.id === thirdImage.id)?.isCover).toBe(true);
    expect(afterCover.filter((i) => i.isCover)).toHaveLength(1);

    // Delete current cover image -> destroys publicId and promotes next remaining image
    const outsiderDeleteImg = await request(ctx.app)
      .delete(`/api/v1/projects/${projectId}/images/${thirdImage.id}`)
      .set("Authorization", `Bearer ${outsider.accessToken}`);
    expect(outsiderDeleteImg.status).toBe(403);

    const deleteImgRes = await request(ctx.app)
      .delete(`/api/v1/projects/${projectId}/images/${thirdImage.id}`)
      .set("Authorization", `Bearer ${leader.accessToken}`);
    expect(deleteImgRes.status).toBe(200);
    expect(ctx.deletedMediaIds).toContain(thirdImage.publicId);
    const remainingAfterDelete = (
      deleteImgRes.body as {
        data: {
          images: Array<{ id: string; publicId: string; isCover: boolean }>;
        };
      }
    ).data.images;
    expect(remainingAfterDelete).toHaveLength(4);
    expect(remainingAfterDelete[0]?.isCover).toBe(true);

    // Delete draft project -> destroys all remaining 4 image publicIds
    const outsiderDeleteProj = await request(ctx.app)
      .delete(`/api/v1/projects/${projectId}`)
      .set("Authorization", `Bearer ${outsider.accessToken}`);
    expect(outsiderDeleteProj.status).toBe(403);

    const deleteProjRes = await request(ctx.app)
      .delete(`/api/v1/projects/${projectId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(deleteProjRes.status).toBe(200);
    for (const rem of remainingAfterDelete) {
      expect(ctx.deletedMediaIds).toContain(rem.publicId);
    }

    // Ensure mediaStorage wasn't left broken
    expect(typeof mediaStorage.uploadImage).toBe("function");
  });
});
