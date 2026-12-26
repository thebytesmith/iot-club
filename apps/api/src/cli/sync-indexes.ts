import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../db/connection.js";
import "../db/models/attendance.model.js";
import "../db/models/audit-log.model.js";
import "../db/models/badge.model.js";
import "../db/models/communications.model.js";
import "../db/models/event-registration.model.js";
import "../db/models/event.model.js";
import "../db/models/hackathon.model.js";
import "../db/models/home-config.model.js";
import "../db/models/membership-application.model.js";
import "../db/models/password-reset-token.model.js";
import "../db/models/point-transaction.model.js";
import "../db/models/project.model.js";
import "../db/models/user-session.model.js";
import "../db/models/user.model.js";
import "../db/models/whitelisted-email.model.js";
import { backfillRequiredEventFields } from "../services/events/event-core.service.js";

async function run(): Promise<void> {
  await connectDatabase();
  try {
    const { updatedCount } = await backfillRequiredEventFields();
    if (updatedCount > 0) {
      console.info(
        `Backfilled missing venue/registrationOpensAt on ${updatedCount} legacy events.`,
      );
    }
    const models = Object.values(mongoose.connection.models);
    for (const model of models) {
      await model.syncIndexes();
      console.info(`Synced indexes for ${model.modelName}`);
    }
    console.info(`All ${models.length} model index sets synced.`);
  } finally {
    await disconnectDatabase();
  }
}

run().catch((err: unknown) => {
  console.error("Failed to sync MongoDB indexes:", err);
  process.exit(1);
});
