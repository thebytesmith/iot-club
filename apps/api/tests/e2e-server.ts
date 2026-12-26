import http from "node:http";
import express from "express";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import type { UserRole } from "@iot-club/shared";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { connectDatabase, disconnectDatabase } from "../src/db/connection.js";
import { UserModel } from "../src/db/models/user.model.js";
import {
  mediaStorage,
  type UploadedMediaAsset,
} from "../src/lib/cloudinary.js";
import { hashPassword } from "../src/lib/crypto.js";
import { emailService, type OutboundEmail } from "../src/services/email.service.js";

const E2E_PORT = Number(process.env["E2E_PORT"] ?? "4100");
const E2E_WEB_ORIGINS =
  process.env["E2E_CORS_ORIGINS"] ??
  "http://localhost:5174,http://127.0.0.1:5174";
const E2E_APP_BASE_URL =
  process.env["E2E_APP_BASE_URL"] ?? "http://localhost:5174";

// 1x1 solid PNG used by the E2E media stub so <img> tags load without network errors.
const ONE_BY_ONE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

interface SeedUserBody {
  fullName: string;
  email: string;
  password: string;
  role: UserRole;
  enrollmentNumber?: string;
  department?: string;
}

async function main(): Promise<void> {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });

  process.env["NODE_ENV"] = "test";
  process.env["PORT"] = String(E2E_PORT);
  process.env["CORS_ORIGINS"] = E2E_WEB_ORIGINS;
  process.env["APP_BASE_URL"] = E2E_APP_BASE_URL;
  process.env["LOG_LEVEL"] = "silent";
  process.env["MONGODB_URI"] = replSet.getUri("iot_club_e2e");
  process.env["JWT_ACCESS_SECRET"] =
    "e2e-access-secret-at-least-32-chars-long-001";
  process.env["JWT_REFRESH_SECRET"] =
    "e2e-refresh-secret-at-least-32-chars-long-002";
  process.env["QR_SIGNING_SECRET"] =
    "e2e-qr-signing-secret-at-least-32-chars-long-003";
  process.env["ACCESS_TOKEN_TTL"] = "15m";
  process.env["REFRESH_TOKEN_TTL_DAYS"] = "14";
  process.env["COOKIE_SECURE"] = "false";
  process.env["CLOUDINARY_CLOUD_NAME"] = "e2e-cloud";
  process.env["CLOUDINARY_API_KEY"] = "e2e-key";
  process.env["CLOUDINARY_API_SECRET"] = "e2e-secret";

  loadEnv(true);
  await connectDatabase();

  const sentEmails: OutboundEmail[] = [];
  let uploadCounter = 0;

  emailService.sendMail = (payload: OutboundEmail): Promise<void> => {
    sentEmails.push(payload);
    return Promise.resolve();
  };

  mediaStorage.uploadImage = (
    _buffer: Buffer,
    folder: string,
  ): Promise<UploadedMediaAsset> => {
    uploadCounter += 1;
    const publicId = `iot-club/${folder}/e2e-asset-${uploadCounter}`;
    return Promise.resolve({
      url: `http://localhost:${E2E_PORT}/__e2e__/media/${uploadCounter}.png`,
      publicId,
    });
  };

  mediaStorage.deleteImage = (_publicId: string): Promise<void> => {
    return Promise.resolve();
  };

  const apiApp = createApp();
  const harnessApp = express();
  harnessApp.use(express.json());

  harnessApp.get("/__e2e__/media/:id.png", (_req, res) => {
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.status(200).send(ONE_BY_ONE_PNG);
  });

  harnessApp.get("/__e2e__/emails", (_req, res) => {
    res.status(200).json({ success: true, data: sentEmails });
  });

  harnessApp.post("/__e2e__/reset", (_req, res, next) => {
    void (async () => {
      sentEmails.length = 0;
      const collections = mongoose.connection.collections;
      for (const key of Object.keys(collections)) {
        const col = collections[key];
        if (col) {
          await col.deleteMany({});
        }
      }
      res.status(200).json({ success: true });
    })().catch(next);
  });

  harnessApp.post("/__e2e__/seed-user", (req, res, next) => {
    void (async () => {
      const body = req.body as SeedUserBody;
      const passwordHash = await hashPassword(body.password);
      const user = await UserModel.create({
        fullName: body.fullName,
        email: body.email.toLowerCase(),
        passwordHash,
        role: body.role,
        status: "active",
        tokenVersion: 0,
        ...(body.enrollmentNumber
          ? { enrollmentNumber: body.enrollmentNumber.toUpperCase() }
          : {}),
        ...(body.department ? { department: body.department } : {}),
      });
      res.status(201).json({
        success: true,
        data: {
          id: user._id.toString(),
          email: user.email,
          role: user.role,
          fullName: user.fullName,
        },
      });
    })().catch(next);
  });

  harnessApp.use(apiApp);

  const server = http.createServer(harnessApp);
  await new Promise<void>((resolve) => {
    server.listen(E2E_PORT, "127.0.0.1", () => {
      resolve();
    });
  });

  process.stdout.write(
    `[e2e-server] listening on http://localhost:${E2E_PORT} (isolated DB: iot_club_e2e)\n`,
  );

  const shutdown = async (): Promise<void> => {
    server.close();
    await disconnectDatabase();
    await replSet.stop();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

void main().catch((err: unknown) => {
  process.stderr.write(
    `[e2e-server] fatal error: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`,
  );
  process.exit(1);
});
