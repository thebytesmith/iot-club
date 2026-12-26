import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getEnv } from "../src/config/env.js";
import {
  signMembershipInviteToken,
  verifyAccessToken,
} from "../src/lib/crypto.js";
import {
  clearTestDatabase,
  createTestContext,
  createUserAndLogin,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Security Hardening: JWT Pinning, Logo Raster Validation & Rate Limiting", () => {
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

  it("pins HS256 on verifyAccessToken and rejects purpose-scoped invite tokens", () => {
    const env = getEnv();

    // Purpose-scoped membership invite token must never be accepted as an access token.
    const inviteToken = signMembershipInviteToken({
      applicationId: "507f1f77bcf86cd799439011",
      email: "applicant@iotclub.test",
    });
    expect(() => verifyAccessToken(inviteToken)).toThrow("Invalid token payload");

    // Non-HS256 algorithm (e.g. HS384) signed with the same secret must be rejected.
    const hs384Token = jwt.sign(
      {
        sub: "507f1f77bcf86cd799439011",
        role: "admin",
        tokenVersion: 0,
        sessionId: "507f1f77bcf86cd799439012",
      },
      env.JWT_ACCESS_SECRET,
      { algorithm: "HS384", expiresIn: "15m" },
    );
    expect(() => verifyAccessToken(hs384Token)).toThrow();
  });

  it("rejects SVG and spoofed non-raster uploads on /api/v1/home-config/logo", async () => {
    const admin = await createUserAndLogin(ctx.app, {
      fullName: "Logo Admin",
      email: "logo.admin@iotclub.test",
      role: "admin",
    });

    const svgPayload = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`,
      "utf8",
    );

    const svgRes = await request(ctx.app)
      .post("/api/v1/home-config/logo")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .attach("image", svgPayload, {
        filename: "logo.svg",
        contentType: "image/svg+xml",
      });
    expect(svgRes.status).toBe(400);

    // Spoofed PNG Content-Type with non-PNG magic bytes must also be rejected.
    const spoofedPngRes = await request(ctx.app)
      .post("/api/v1/home-config/logo")
      .set("Authorization", `Bearer ${admin.accessToken}`)
      .attach("image", svgPayload, {
        filename: "evil.png",
        contentType: "image/png",
      });
    expect(spoofedPngRes.status).toBe(400);
  });

  it("enforces strict rate limiting on /api/v1/auth/change-password", async () => {
    const member = await createUserAndLogin(ctx.app, {
      fullName: "Rate Limit Member",
      email: "ratelimit@iotclub.test",
      role: "member",
    });

    let lastStatus = 200;
    for (let i = 0; i < 21; i += 1) {
      const res = await request(ctx.app)
        .post("/api/v1/auth/change-password")
        .set("Authorization", `Bearer ${member.accessToken}`)
        .send({
          currentPassword: "WrongPassword123!",
          newPassword: "NewStrongPassword123!",
        });
      lastStatus = res.status;
      if (i < 20) {
        expect(res.status).toBe(401);
      }
    }

    expect(lastStatus).toBe(429);
  });
});
