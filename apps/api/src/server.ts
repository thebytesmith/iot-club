import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";
import { getLogger } from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./db/connection.js";
import { backfillRequiredEventFields } from "./services/events/event-core.service.js";

async function start(): Promise<void> {
  try {
    const env = loadEnv();
    const logger = getLogger();

    await connectDatabase();
    const { updatedCount } = await backfillRequiredEventFields();
    if (updatedCount > 0) {
      logger.info(
        { updatedCount },
        "Backfilled missing venue/registrationOpensAt on legacy events",
      );
    }

    const app = createApp();
    const server = app.listen(env.PORT, () => {
      logger.info({ port: env.PORT, env: env.NODE_ENV }, "API server started");
    });

    const shutdown = (signal: string): void => {
      logger.info({ signal }, "Shutting down API server");
      server.close(() => {
        void disconnectDatabase().then(() => {
          process.exit(0);
        });
      });
    };

    process.on("SIGINT", () => {
      shutdown("SIGINT");
    });
    process.on("SIGTERM", () => {
      shutdown("SIGTERM");
    });
  } catch (err) {
    console.error(
      "Fatal startup error:",
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  }
}

void start();
