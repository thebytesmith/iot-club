import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { AuditLogModel } from "../src/db/models/audit-log.model.js";
import { WhitelistedEmailModel } from "../src/db/models/whitelisted-email.model.js";
import { UserModel } from "../src/db/models/user.model.js";
import mongoose from "mongoose";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  TEST_ORIGIN,
  type TestContext,
} from "./helpers/test-setup.js";

describe("P0.1 Auth, Sessions, RBAC & Users", () => {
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

  it("requires whitelisted email and academic fields for registration, and rejects duplicate enrollmentNumber", async () => {
    const blockedRes = await request(ctx.app).post("/api/v1/auth/register").send({
      fullName: "Blocked User",
      email: "unlisted@iot.edu",
      password: "StrongPassword123!",
      enrollmentNumber: "IOT202699",
      department: "Instrumentation",
      yearOfStudy: 2,
    });
    expect(blockedRes.status).toBe(403);

    const adminId = new mongoose.Types.ObjectId();
    await WhitelistedEmailModel.insertMany(
      ["alice@iot.edu", "bob@iot.edu", "carol@iot.edu", "dave@iot.edu", "eve@iot.edu"].map(
        (email) => ({
          email,
          source: "manual",
          addedBy: adminId,
        }),
      ),
    );

    const resBlankEnroll = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({
        fullName: "Alice Sensor",
        email: "alice@iot.edu",
        password: "StrongPassword123!",
        enrollmentNumber: "",
        department: "Instrumentation",
        yearOfStudy: 2,
      });
    expect(resBlankEnroll.status).toBe(400);

    const resMissingFields = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({
        fullName: "Bob Firmware",
        email: "bob@iot.edu",
        password: "StrongPassword123!",
      });
    expect(resMissingFields.status).toBe(400);

    const res1 = await request(ctx.app).post("/api/v1/auth/register").send({
      fullName: "Alice Sensor",
      email: "alice@iot.edu",
      password: "StrongPassword123!",
      enrollmentNumber: "IOT202600",
      department: "Instrumentation",
      yearOfStudy: 2,
    });
    expect(res1.status).toBe(201);

    const res3 = await request(ctx.app).post("/api/v1/auth/register").send({
      fullName: "Carol Edge",
      email: "carol@iot.edu",
      password: "StrongPassword123!",
      enrollmentNumber: "IOT202601",
      department: "Electronics",
      yearOfStudy: 3,
    });
    expect(res3.status).toBe(201);

    const resDupEnroll = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({
        fullName: "Dave Edge",
        email: "dave@iot.edu",
        password: "StrongPassword123!",
        enrollmentNumber: "iot202601",
        department: "Electronics",
        yearOfStudy: 3,
      });
    expect(resDupEnroll.status).toBe(409);

    const alice = await UserModel.findOne({ email: "alice@iot.edu" });
    expect(alice).not.toBeNull();
    const wl = await WhitelistedEmailModel.findOne({ email: "alice@iot.edu" });
    expect(wl?.usedAt).toBeInstanceOf(Date);
  });

  it("rejects extra fields and MongoDB operator keys with 400", async () => {
    const extraRes = await request(ctx.app).post("/api/v1/auth/register").send({
      fullName: "Eve Hacker",
      email: "eve@iot.edu",
      password: "StrongPassword123!",
      role: "admin",
    });
    expect(extraRes.status).toBe(400);

    const operatorRes = await request(ctx.app)
      .post("/api/v1/auth/login")
      .send({
        email: { $gt: "" },
        password: "StrongPassword123!",
      });
    expect(operatorRes.status).toBe(400);
  });

  it("enforces Origin CSRF check on refresh and revokes token family on refresh token reuse", async () => {
    const { cookies } = await createUserAndLogin(ctx.app, {
      fullName: "Member One",
      email: "member1@iot.edu",
    });
    const initialCookie = cookies[0];
    expect(initialCookie).toBeDefined();

    // Missing Origin -> 403
    const noOriginRes = await request(ctx.app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", initialCookie ?? "");
    expect(noOriginRes.status).toBe(403);

    // Valid refresh -> 200 and rotates cookie
    const refreshRes = await request(ctx.app)
      .post("/api/v1/auth/refresh")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", initialCookie ?? "");
    expect(refreshRes.status).toBe(200);
    const rotatedCookies = refreshRes.headers["set-cookie"] as string[] | undefined;
    const rotatedCookie = rotatedCookies?.[0];
    expect(rotatedCookie).toBeDefined();

    // Reuse of initialCookie triggers family revocation & AuditLog
    const reuseRes = await request(ctx.app)
      .post("/api/v1/auth/refresh")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", initialCookie ?? "");
    expect(reuseRes.status).toBe(401);

    // The newer rotatedCookie in the same family must now also be revoked
    const afterRevokeRes = await request(ctx.app)
      .post("/api/v1/auth/refresh")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", rotatedCookie ?? "");
    expect(afterRevokeRes.status).toBe(401);

    const audit = await AuditLogModel.findOne({ action: "TOKEN_REUSE_DETECTED" });
    expect(audit).not.toBeNull();
  });

  it("immediately invalidates access tokens when a session logs out", async () => {
    const user = await createUserAndLogin(ctx.app, {
      fullName: "Logout Test",
      email: "logout@iot.edu",
    });

    const beforeLogout = await request(ctx.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${user.accessToken}`);
    expect(beforeLogout.status).toBe(200);

    const logoutRes = await request(ctx.app)
      .post("/api/v1/auth/logout")
      .set("Origin", TEST_ORIGIN)
      .set("Cookie", user.cookies[0] ?? "");
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(ctx.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${user.accessToken}`);
    expect(afterLogout.status).toBe(401);
  });

  it("handles forgot/reset password uniformly and invalidates prior access tokens", async () => {
    const { accessToken } = await createUserAndLogin(ctx.app, {
      fullName: "Reset User",
      email: "reset@iot.edu",
    });

    // Non-existent email still returns 202
    const unknownRes = await request(ctx.app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nobody@iot.edu" });
    expect(unknownRes.status).toBe(202);
    expect(ctx.sentEmails).toHaveLength(0);

    // Real email sends reset link
    const knownRes = await request(ctx.app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "reset@iot.edu" });
    expect(knownRes.status).toBe(202);
    expect(ctx.sentEmails).toHaveLength(1);

    const emailText = ctx.sentEmails[0]?.text ?? "";
    const tokenMatch = /token=([a-f0-9]+)/.exec(emailText);
    const resetToken = tokenMatch?.[1];
    expect(resetToken).toBeDefined();

    const resetRes = await request(ctx.app)
      .post("/api/v1/auth/reset-password")
      .send({
        token: resetToken,
        newPassword: "NewStrongPassword456!",
      });
    expect(resetRes.status).toBe(200);

    // Old access token rejected because tokenVersion incremented
    const meRes = await request(ctx.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(meRes.status).toBe(401);
  });

  it("enforces last-admin protection, core boundaries, and Cloudinary avatar replacement", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Sole Admin",
      email: "admin@iot.edu",
      role: "admin",
    });
    const core = await createUserAndLogin(ctx.app, {
      fullName: "Core Lead",
      email: "core@iot.edu",
      role: "core",
    });
    const core2 = await createUserAndLogin(ctx.app, {
      fullName: "Core Two",
      email: "core2@iot.edu",
      role: "core",
    });
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Regular Member",
      email: "member@iot.edu",
      role: "member",
    });

    // Last admin cannot demote self -> 409
    const demoteSoleAdmin = await request(ctx.app)
      .patch(`/api/v1/users/${admin.userId}`)
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .send({ role: "member" });
    expect(demoteSoleAdmin.status).toBe(409);

    // Core cannot modify admin or another core -> 403
    const coreModifyCore = await request(ctx.app)
      .patch(`/api/v1/users/${core2.userId}`)
      .set("Authorization", `Bearer ${core.accessToken}`)
      .send({ status: "suspended" });
    expect(coreModifyCore.status).toBe(403);

    // Member cannot read user directory -> 403
    const memberList = await request(ctx.app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(memberList.status).toBe(403);

    // Avatar upload and replacement deletes prior publicId
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const upload1 = await request(ctx.app)
      .post("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${member.accessToken}`)
      .attach("avatar", fakePng, { filename: "a1.png", contentType: "image/png" });
    expect(upload1.status).toBe(200);
    const firstPublicId = (upload1.body as { data: { avatar: { publicId: string } } })
      .data.avatar.publicId;

    const upload2 = await request(ctx.app)
      .post("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${member.accessToken}`)
      .attach("avatar", fakePng, { filename: "a2.png", contentType: "image/png" });
    expect(upload2.status).toBe(200);
    const secondPublicId = (upload2.body as { data: { avatar: { publicId: string } } })
      .data.avatar.publicId;
    expect(ctx.deletedMediaIds).toContain(firstPublicId);

    const deleteAvatar = await request(ctx.app)
      .delete("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${member.accessToken}`);
    expect(deleteAvatar.status).toBe(200);
    expect(ctx.deletedMediaIds).toContain(secondPublicId);

    // Participant cannot upload or delete avatar -> 403 Forbidden
    const participantReg = await request(ctx.app)
      .post("/api/v1/auth/register-participant")
      .send({
        fullName: "External Participant",
        email: "participant-avatar@iot.edu",
        password: "StrongPassword123!",
      });
    expect(participantReg.status).toBe(201);
    const participantToken = (
      participantReg.body as { data: { accessToken: string } }
    ).data.accessToken;

    const participantUpload = await request(ctx.app)
      .post("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${participantToken}`)
      .attach("avatar", fakePng, { filename: "p.png", contentType: "image/png" });
    expect(participantUpload.status).toBe(403);

    const participantDelete = await request(ctx.app)
      .delete("/api/v1/users/me/avatar")
      .set("Authorization", `Bearer ${participantToken}`);
    expect(participantDelete.status).toBe(403);
  });
});
