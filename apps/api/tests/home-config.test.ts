import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_HOME_PAGE_CONFIG } from "@iot-club/shared";
import { AuditLogModel } from "../src/db/models/audit-log.model.js";
import { ProjectModel } from "../src/db/models/project.model.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Home Config API", () => {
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

  it("enforces admin RBAC on home config updates, resolves featured projects in order, and cleans up removed Cloudinary images", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin Home",
      email: "admin@iot.edu",
      role: "admin",
    });
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Home",
      email: "core@iot.edu",
      role: "core",
    });

    const initialGet = await request(ctx.app).get("/api/v1/home-config");
    expect(initialGet.status).toBe(200);
    expect(
      (initialGet.body as { data: { featuredProjects: unknown[] } }).data
        .featuredProjects,
    ).toEqual([]);

    const p1 = await ProjectModel.create({
      title: "LoRa Telemetry Node",
      slug: "lora-telemetry-node-1",
      summary: "Long range field telemetry board for campus weather nodes.",
      description:
        "Detailed ESP32 + SX1278 LoRaWAN node hardware and firmware repository.",
      status: "active",
      tags: ["LoRa", "ESP32"],
      createdBy: admin.userId,
    });

    const pDraft = await ProjectModel.create({
      title: "Unapproved Draft",
      slug: "unapproved-draft-1",
      summary: "Draft project not yet approved for public display.",
      description:
        "This project is still in draft and must not be featured on home page.",
      status: "draft",
      tags: ["Draft"],
      createdBy: admin.userId,
    });

    const unauthPut = await request(ctx.app)
      .put("/api/v1/home-config")
      .send(DEFAULT_HOME_PAGE_CONFIG);
    expect(unauthPut.status).toBe(401);

    const corePut = await request(ctx.app)
      .put("/api/v1/home-config")
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send(DEFAULT_HOME_PAGE_CONFIG);
    expect(corePut.status).toBe(403);

    const draftProjectAttempt = await request(ctx.app)
      .put("/api/v1/home-config")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        ...DEFAULT_HOME_PAGE_CONFIG,
        projectsSection: {
          label: "FEATURED PROJECTS",
          featuredProjectIds: [pDraft._id.toString()],
        },
      });
    expect(draftProjectAttempt.status).toBe(400);

    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const mediaUpload = await request(ctx.app)
      .post("/api/v1/home-config/media")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .attach("image", fakePng, {
        filename: "lead.png",
        contentType: "image/png",
      });
    expect(mediaUpload.status).toBe(200);
    const uploadedAsset = (
      mediaUpload.body as { data: { url: string; publicId: string } }
    ).data;

    const invalidConnectPerson = await request(ctx.app)
      .put("/api/v1/home-config")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        ...DEFAULT_HOME_PAGE_CONFIG,
        peopleSection: {
          title: "People",
          subtitle: "Team",
          people: [
            {
              id: "p-1",
              group: "team",
              name: "Rishabh Sharma",
              role: "Tech Lead",
              imageUrl: uploadedAsset.url,
              imagePublicId: uploadedAsset.publicId,
              canConnect: true,
              order: 0,
            },
          ],
        },
      });
    expect(invalidConnectPerson.status).toBe(400);

    const logoUpload = await request(ctx.app)
      .post("/api/v1/home-config/logo")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .attach("image", fakePng, {
        filename: "club-logo.png",
        contentType: "image/png",
      });
    expect(logoUpload.status).toBe(200);
    const uploadedLogo = (
      logoUpload.body as { data: { url: string; publicId: string } }
    ).data;

    const unsafeFooterRes = await request(ctx.app)
      .put("/api/v1/home-config")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        ...DEFAULT_HOME_PAGE_CONFIG,
        footer: {
          ...DEFAULT_HOME_PAGE_CONFIG.footer,
          links: [
            { id: "bad", label: "Bad", url: "http://insecure.example.com" },
          ],
        },
      });
    expect(unsafeFooterRes.status).toBe(400);

    const saveRes = await request(ctx.app)
      .put("/api/v1/home-config")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        ...DEFAULT_HOME_PAGE_CONFIG,
        navbarLogo: {
          url: uploadedLogo.url,
          publicId: uploadedLogo.publicId,
          alt: "IoT Club Custom Logo",
        },
        projectsSection: {
          label: "FEATURED PROJECTS",
          featuredProjectIds: [p1._id.toString()],
        },
        peopleSection: {
          title: "People",
          subtitle: "Team",
          people: [
            {
              id: "p-1",
              group: "team",
              name: "Rishabh Sharma",
              role: "Tech Lead",
              imageUrl: uploadedAsset.url,
              imagePublicId: uploadedAsset.publicId,
              canConnect: true,
              email: "rishabh@davv.edu.in",
              linkedinUrl: "https://www.linkedin.com/in/rishabh-sharma",
              order: 0,
            },
            {
              id: "p-2",
              group: "faculty",
              name: "Prof. Ratnesh Gupta",
              role: "Faculty Advisor",
              imageUrl: "https://res.cloudinary.com/iot-club/image/upload/v1/faculty_3.jpg",
              canConnect: false,
              order: 1,
            },
          ],
        },
      });
    expect(saveRes.status).toBe(200);
    const savedBody = (
      saveRes.body as {
        data: {
          featuredProjects: Array<{ id: string; title: string }>;
          config: {
            navbarLogo?: { url: string; alt: string } | null;
            footer: { links: Array<{ label: string; url: string }> };
            peopleSection: { people: Array<{ canConnect: boolean }> };
          };
        };
      }
    ).data;
    expect(savedBody.featuredProjects).toHaveLength(1);
    expect(savedBody.featuredProjects[0]?.id).toBe(p1._id.toString());
    expect(savedBody.config.navbarLogo?.url).toBe(uploadedLogo.url);
    expect(savedBody.config.footer.links.map((l) => l.label)).toEqual([
      "Home",
      "Projects",
      "Events",
      "Hackathons",
      "People",
      "Join",
    ]);
    expect(savedBody.config.peopleSection.people[0]?.canConnect).toBe(true);
    expect(savedBody.config.peopleSection.people[1]?.canConnect).toBe(false);

    // Removing the Cloudinary-backed person & navbarLogo cleans up both old publicIds
    const removeRes = await request(ctx.app)
      .put("/api/v1/home-config")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send(DEFAULT_HOME_PAGE_CONFIG);
    expect(removeRes.status).toBe(200);
    expect(ctx.deletedMediaIds).toContain(uploadedAsset.publicId);
    expect(ctx.deletedMediaIds).toContain(uploadedLogo.publicId);

    const audit = await AuditLogModel.findOne({ action: "HOME_CONFIG_UPDATED" });
    expect(audit).not.toBeNull();

    // Legacy default Hero/About copy resolves to updated defaults while preserving admin overrides
    const legacyUpdateRes = await request(ctx.app)
      .put("/api/v1/home-config")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        ...DEFAULT_HOME_PAGE_CONFIG,
        hero: {
          ...DEFAULT_HOME_PAGE_CONFIG.hero,
          eyebrow: "SCHOOL OF INSTRUMENTATION · DAVV",
          statement: "Custom Club Hero Subtitle",
        },
        about: {
          ...DEFAULT_HOME_PAGE_CONFIG.about,
          headline: "Built on the workbench.",
          caption: "CUSTOM LAB CAPTION",
        },
      });
    expect(legacyUpdateRes.status).toBe(200);
    const legacyResolved = (
      legacyUpdateRes.body as {
        data: {
          config: {
            hero: { eyebrow: string; statement: string };
            about: { headline: string; caption: string };
          };
        };
      }
    ).data.config;
    expect(legacyResolved.hero.eyebrow).toBe(
      "THE COLLEGE COMMUNITY FOR HARDWARE MINDS",
    );
    expect(legacyResolved.hero.statement).toBe("Custom Club Hero Subtitle");
    expect(legacyResolved.about.headline).toBe("A place for hardware minds.");
    expect(legacyResolved.about.caption).toBe("CUSTOM LAB CAPTION");
  });

});
