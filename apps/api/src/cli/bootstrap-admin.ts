import crypto from "node:crypto";
import { loadBootstrapAdminEnv, loadEnv } from "../config/env.js";
import {
  connectDatabase,
  disconnectDatabase,
  withTransaction,
} from "../db/connection.js";
import { UserModel } from "../db/models/user.model.js";
import { hashPassword } from "../lib/crypto.js";
import { recordAuditLog } from "../services/audit.service.js";

async function runBootstrap(): Promise<void> {
  loadEnv();
  const adminInput = loadBootstrapAdminEnv();
  await connectDatabase();

  try {
    const existingAdmin = await UserModel.findOne({ role: "admin" }).lean();
    if (existingAdmin) {
      throw new Error("Bootstrap aborted: an admin account already exists");
    }

    const existingEmail = await UserModel.findOne({
      email: adminInput.email,
    }).lean();
    if (existingEmail) {
      throw new Error(
        `Bootstrap aborted: email ${adminInput.email} is already registered`,
      );
    }

    const passwordHash = await hashPassword(adminInput.password);
    const requestId = `cli-bootstrap-${crypto.randomUUID()}`;

    await withTransaction(async (session) => {
      const created = await UserModel.create(
        [
          {
            fullName: adminInput.fullName,
            email: adminInput.email,
            passwordHash,
            role: "admin",
            status: "active",
            tokenVersion: 0,
          },
        ],
        { session },
      );

      const admin = created[0];
      if (!admin) {
        throw new Error("Failed to create bootstrap admin");
      }

      await recordAuditLog(
        {
          actorId: admin._id.toString(),
          actorRole: "admin",
          action: "ADMIN_BOOTSTRAPPED",
          targetType: "User",
          targetId: admin._id.toString(),
          after: { email: admin.email, role: "admin", status: "active" },
          requestId,
        },
        session,
      );
    });

    console.info(
      `Successfully bootstrapped initial admin: ${adminInput.email}`,
    );
  } finally {
    await disconnectDatabase();
  }
}

runBootstrap().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
