import { connectDatabase, disconnectDatabase } from "../db/connection.js";
import mongoose from "mongoose";

const PRESERVED_COLLECTIONS = new Set(["users", "whitelistedemails"]);

async function run(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run");
  const confirmed = args.has("--confirm");

  if (!dryRun && !confirmed) {
    console.error(
      "Refusing to delete data without --confirm (or pass --dry-run to preview).",
    );
    console.error(
      "Usage: pnpm --filter api db:reset-data -- --dry-run | --confirm",
    );
    process.exit(1);
  }

  await connectDatabase();
  try {
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error("Database connection is not initialized.");
    }

    const collections = await db.listCollections().toArray();
    const targetNames = collections
      .map((c) => c.name)
      .filter(
        (name) =>
          !name.startsWith("system.") && !PRESERVED_COLLECTIONS.has(name),
      )
      .sort();

    console.info(
      `Preserved collections: ${Array.from(PRESERVED_COLLECTIONS).join(", ")}`,
    );

    if (targetNames.length === 0) {
      console.info("No collections to clear.");
      return;
    }

    let totalDeleted = 0;
    for (const name of targetNames) {
      const collection = db.collection(name);
      if (dryRun) {
        const count = await collection.countDocuments();
        console.info(`[dry-run] ${name}: would delete ${count} document(s)`);
      } else {
        const result = await collection.deleteMany({});
        totalDeleted += result.deletedCount;
        console.info(
          `Cleared ${name}: deleted ${result.deletedCount} document(s)`,
        );
      }
    }

    if (!dryRun) {
      console.info(
        `Done. Deleted ${totalDeleted} document(s) across ${targetNames.length} collection(s).`,
      );
    }
  } finally {
    await disconnectDatabase();
  }
}

run().catch((err: unknown) => {
  console.error("Failed to reset database:", err);
  process.exit(1);
});
