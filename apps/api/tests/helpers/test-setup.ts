import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import type { Express } from "express";
import type { UserRole } from "@iot-club/shared";
import { createApp } from "../../src/app.js";
import { loadEnv } from "../../src/config/env.js";
import { connectDatabase, disconnectDatabase } from "../../src/db/connection.js";
import { UserModel } from "../../src/db/models/user.model.js";
import { mediaStorage, type UploadedMediaAsset } from "../../src/lib/cloudinary.js";
import { hashPassword } from "../../src/lib/crypto.js";
import { emailService, type OutboundEmail } from "../../src/services/email.service.js";

export interface TestContext {
  replSet: MongoMemoryReplSet;
  app: Express;
  sentEmails: OutboundEmail[];
  deletedMediaIds: string[];
  uploadCounter: number;
}

export const TEST_ORIGIN = "http://localhost:5173";

export async function createTestContext(): Promise<TestContext> {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });

  process.env["NODE_ENV"] = "test";
  process.env["PORT"] = "4001";
  process.env["CORS_ORIGIN"] = TEST_ORIGIN;
  process.env["APP_BASE_URL"] = TEST_ORIGIN;
  process.env["LOG_LEVEL"] = "silent";
  process.env["MONGODB_URI"] = replSet.getUri();
  process.env["JWT_ACCESS_SECRET"] =
    "test-access-secret-at-least-32-chars-long-001";
  process.env["JWT_REFRESH_SECRET"] =
    "test-refresh-secret-at-least-32-chars-long-002";
  process.env["QR_SIGNING_SECRET"] =
    "test-qr-signing-secret-at-least-32-chars-long-003";
  process.env["ACCESS_TOKEN_TTL"] = "15m";
  process.env["REFRESH_TOKEN_TTL_DAYS"] = "14";
  process.env["COOKIE_SECURE"] = "false";
  process.env["CLOUDINARY_CLOUD_NAME"] = "test-cloud";
  process.env["CLOUDINARY_API_KEY"] = "test-key";
  process.env["CLOUDINARY_API_SECRET"] = "test-secret";

  loadEnv(true);
  await connectDatabase();

  const sentEmails: OutboundEmail[] = [];
  const deletedMediaIds: string[] = [];
  const ctx: TestContext = {
    replSet,
    app: createApp(),
    sentEmails,
    deletedMediaIds,
    uploadCounter: 0,
  };

  emailService.sendMail = (payload: OutboundEmail): Promise<void> => {
    sentEmails.push(payload);
    return Promise.resolve();
  };

  mediaStorage.uploadImage = (
    _buffer: Buffer,
    folder: string,
  ): Promise<UploadedMediaAsset> => {
    ctx.uploadCounter += 1;
    const publicId = `iot-club/${folder}/asset-${ctx.uploadCounter}`;
    return Promise.resolve({
      url: `https://res.cloudinary.com/test-cloud/image/upload/${publicId}.png`,
      publicId,
    });
  };

  mediaStorage.deleteImage = (publicId: string): Promise<void> => {
    deletedMediaIds.push(publicId);
    return Promise.resolve();
  };

  return ctx;
}

export async function clearTestDatabase(ctx: TestContext): Promise<void> {
  ctx.sentEmails.length = 0;
  ctx.deletedMediaIds.length = 0;
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    const col = collections[key];
    if (col) {
      await col.deleteMany({});
    }
  }
}

export async function destroyTestContext(ctx: TestContext): Promise<void> {
  await disconnectDatabase();
  await ctx.replSet.stop();
}

export async function createUserAndLogin(
  app: Express,
  params: {
    fullName: string;
    email: string;
    password?: string;
    role?: UserRole;
    enrollmentNumber?: string;
    department?: string;
  },
): Promise<{ userId: string; accessToken: string; cookies: string[] }> {
  const password = params.password ?? "StrongPassword123!";
  const passwordHash = await hashPassword(password);

  const user = await UserModel.create({
    fullName: params.fullName,
    email: params.email.toLowerCase(),
    passwordHash,
    role: params.role ?? "member",
    status: "active",
    tokenVersion: 0,
    ...(params.enrollmentNumber
      ? { enrollmentNumber: params.enrollmentNumber.toUpperCase() }
      : {}),
    ...(params.department ? { department: params.department } : {}),
  });

  const loginRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: params.email, password });

  if (loginRes.status !== 200) {
    throw new Error(`Failed helper login: ${JSON.stringify(loginRes.body)}`);
  }

  const body = loginRes.body as { data: { accessToken: string } };
  const rawSetCookie = loginRes.headers["set-cookie"];
  const cookies = Array.isArray(rawSetCookie)
    ? rawSetCookie
    : rawSetCookie
      ? [rawSetCookie]
      : [];

  return {
    userId: user._id.toString(),
    accessToken: body.data.accessToken,
    cookies,
  };
}
