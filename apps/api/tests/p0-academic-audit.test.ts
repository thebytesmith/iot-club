import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("P0.2 Immutable Audit Logs", () => {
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

  it("restricts audit log viewing to admin and returns cursor-paginated logs without dead academic-periods route", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin Audit",
      email: "admin@iot.edu",
      role: "admin",
    });
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Audit",
      email: "core@iot.edu",
      role: "core",
    });

    const removedPeriodRes = await request(ctx.app)
      .get("/api/v1/academic-periods")
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(removedPeriodRes.status).toBe(404);

    const coreAudit = await request(ctx.app)
      .get("/api/v1/audit-logs")
      .set("Authorization", `Bearer ${core.accessToken}`);
    expect(coreAudit.status).toBe(403);

    const badgeRes = await request(ctx.app)
      .post("/api/v1/badges")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        slug: "audit-trail-badge",
        name: "Audit Trail Badge",
        description: "Verified badge creation triggers immutable audit logging.",
        bonusPoints: 10,
        criteriaSummary: "Created by admin",
      });
    expect(badgeRes.status).toBe(201);

    const adminAudit = await request(ctx.app)
      .get("/api/v1/audit-logs?action=BADGE_CREATED")
      .set("Authorization", `Bearer ${admin.accessToken}`);
    expect(adminAudit.status).toBe(200);
    const items = (adminAudit.body as { data: Array<{ action: string }> }).data;
    expect(items).toHaveLength(1);
    expect(items[0]?.action).toBe("BADGE_CREATED");
  });
});
