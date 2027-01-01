import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { getEnv } from "./config/env.js";
import { notFound } from "./lib/errors.js";
import { errorHandler } from "./middleware/error-handler.js";
import { maintenanceWriteGuard } from "./middleware/maintenance.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { sanitizeMongoOperators } from "./middleware/sanitize.js";
import { auditLogsRouter } from "./routes/audit-logs.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import {
  announcementsRouter,
  notificationsRouter,
} from "./routes/communications.routes.js";
import { dashboardRouter } from "./routes/dashboard.routes.js";
import { eventsRouter } from "./routes/events.routes.js";
import { hackathonsRouter } from "./routes/hackathons.routes.js";
import { healthRouter } from "./routes/health.routes.js";
import { homeConfigRouter } from "./routes/home-config.routes.js";
import { membershipRouter } from "./routes/membership.routes.js";
import { ogRouter } from "./routes/og.routes.js";
import {
  badgesRouter,
  leaderboardRouter,
  pointsRouter,
} from "./routes/points.routes.js";
import { projectsRouter } from "./routes/projects.routes.js";
import {
  attendanceRouter,
  registrationsRouter,
} from "./routes/registrations.routes.js";
import { siteAdminRouter, sitePublicRouter } from "./routes/site.routes.js";
import { usersRouter } from "./routes/users.routes.js";

export function createApp(): Express {
  const env = getEnv();
  const app = express();

  app.set("trust proxy", 1);
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: env.allowedCorsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use(sanitizeMongoOperators);
  app.use(maintenanceWriteGuard);

  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/og", ogRouter);
  app.use("/api/v1/site", sitePublicRouter);
  app.use("/api/v1/admin/site", siteAdminRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/users", usersRouter);
  app.use("/api/v1/audit-logs", auditLogsRouter);
  app.use("/api/v1/events", eventsRouter);
  app.use("/api/v1/registrations", registrationsRouter);
  app.use("/api/v1/attendance", attendanceRouter);
  app.use("/api/v1/points", pointsRouter);
  app.use("/api/v1/leaderboard", leaderboardRouter);
  app.use("/api/v1/badges", badgesRouter);
  app.use("/api/v1/projects", projectsRouter);
  app.use("/api/v1/hackathons", hackathonsRouter);
  app.use("/api/v1/announcements", announcementsRouter);
  app.use("/api/v1/notifications", notificationsRouter);
  app.use("/api/v1/dashboard", dashboardRouter);
  app.use("/api/v1/home-config", homeConfigRouter);
  app.use("/api/v1/membership", membershipRouter);

  app.use((_req, _res, next) => {
    next(notFound("Route not found"));
  });

  app.use(errorHandler);

  return app;
}
