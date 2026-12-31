import request from "supertest";
import type { SiteStatusDto } from "@iot-club/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

interface SuccessStatusBody {
  data: SiteStatusDto;
}

interface ErrorBody {
  error: {
    code: string;
    message: string;
  };
}

describe("Maintenance Mode API", () => {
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

  it("defaults to disabled, blocks non-admin writes with 503 when enabled, and allows admin/auth routes", async () => {
    const initialStatus = await request(ctx.app).get("/api/v1/site/status");
    expect(initialStatus.status).toBe(200);
    expect(
      (initialStatus.body as SuccessStatusBody).data.maintenance.enabled,
    ).toBe(false);

    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin Maint",
      email: "admin-maint@iot.edu",
      role: "admin",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Member Maint",
      email: "member-maint@iot.edu",
      role: "member",
    });

    const enableRes = await request(ctx.app)
      .patch("/api/v1/admin/site/maintenance")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        enabled: true,
        title: "Quick Pit Stop",
        message: "Upgrading hardware.",
        expectedReturnAt: null,
      });

    expect(enableRes.status).toBe(200);
    expect(
      (enableRes.body as SuccessStatusBody).data.maintenance.enabled,
    ).toBe(true);
    expect((enableRes.body as SuccessStatusBody).data.maintenance.title).toBe(
      "Quick Pit Stop",
    );

    const publicStatus = await request(ctx.app).get("/api/v1/site/status");
    expect(publicStatus.status).toBe(200);
    expect(
      (publicStatus.body as SuccessStatusBody).data.maintenance.enabled,
    ).toBe(true);
    expect((publicStatus.body as SuccessStatusBody).data.maintenance.title).toBe(
      "Quick Pit Stop",
    );

    const blockedGuestWrite = await request(ctx.app)
      .post("/api/v1/membership/applications")
      .send({ fullName: "Guest" });
    expect(blockedGuestWrite.status).toBe(503);
    expect((blockedGuestWrite.body as ErrorBody).error.code).toBe(
      "MAINTENANCE_MODE",
    );

    const blockedMemberWrite = await request(ctx.app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${member.accessToken}`)
      .send({ title: "Blocked" });
    expect(blockedMemberWrite.status).toBe(503);
    expect((blockedMemberWrite.body as ErrorBody).error.code).toBe(
      "MAINTENANCE_MODE",
    );

    const blockedRegister = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({ email: "new@iot.edu" });
    expect(blockedRegister.status).toBe(503);
    expect((blockedRegister.body as ErrorBody).error.code).toBe(
      "MAINTENANCE_MODE",
    );

    const blockedParticipantRegister = await request(ctx.app)
      .post("/api/v1/auth/register-participant")
      .send({ email: "part@iot.edu" });
    expect(blockedParticipantRegister.status).toBe(503);
    expect((blockedParticipantRegister.body as ErrorBody).error.code).toBe(
      "MAINTENANCE_MODE",
    );

    const authLoginRes = await request(ctx.app)
      .post("/api/v1/auth/login")
      .send({
        email: "admin-maint@iot.edu",
        password: "StrongPassword123!",
      });
    expect(authLoginRes.status).toBe(200);

    const disableRes = await request(ctx.app)
      .patch("/api/v1/admin/site/maintenance")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        enabled: false,
      });
    expect(disableRes.status).toBe(200);
    expect(
      (disableRes.body as SuccessStatusBody).data.maintenance.enabled,
    ).toBe(false);

    const afterStatus = await request(ctx.app).get("/api/v1/site/status");
    expect(afterStatus.status).toBe(200);
    expect(
      (afterStatus.body as SuccessStatusBody).data.maintenance.enabled,
    ).toBe(false);
    expect((afterStatus.body as SuccessStatusBody).data.phase).toBe("off");
  });

  it("supports scheduled startsAt, auto-activates when startsAt passes, and clears startsAt when disabled", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Admin Sched",
      email: "admin-sched@iot.edu",
      role: "admin",
    });

    const futureStart = new Date(Date.now() + 60_000).toISOString();
    const invalidReturn = new Date(Date.now() + 30_000).toISOString();

    const invalidRes = await request(ctx.app)
      .patch("/api/v1/admin/site/maintenance")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        enabled: false,
        startsAt: futureStart,
        expectedReturnAt: invalidReturn,
      });
    expect(invalidRes.status).toBe(400);

    const schedRes = await request(ctx.app)
      .patch("/api/v1/admin/site/maintenance")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        enabled: false,
        startsAt: futureStart,
        expectedReturnAt: new Date(Date.now() + 120_000).toISOString(),
      });
    expect(schedRes.status).toBe(200);
    expect((schedRes.body as SuccessStatusBody).data.phase).toBe("scheduled");

    const pastStart = new Date(Date.now() - 5_000).toISOString();
    const pastSchedRes = await request(ctx.app)
      .patch("/api/v1/admin/site/maintenance")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        enabled: false,
        startsAt: pastStart,
        expectedReturnAt: null,
      });
    expect(pastSchedRes.status).toBe(200);
    expect((pastSchedRes.body as SuccessStatusBody).data.phase).toBe("active");

    const blockedGuestWrite = await request(ctx.app)
      .post("/api/v1/membership/applications")
      .send({ fullName: "Guest" });
    expect(blockedGuestWrite.status).toBe(503);
    expect((blockedGuestWrite.body as ErrorBody).error.code).toBe(
      "MAINTENANCE_MODE",
    );

    const clearRes = await request(ctx.app)
      .patch("/api/v1/admin/site/maintenance")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({
        enabled: false,
        startsAt: null,
      });
    expect(clearRes.status).toBe(200);
    expect((clearRes.body as SuccessStatusBody).data.phase).toBe("off");
    expect(
      (clearRes.body as SuccessStatusBody).data.maintenance.startsAt,
    ).toBeNull();
  });
});
