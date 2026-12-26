import { Router } from "express";
import {
  cursorPaginationQuerySchema,
  PERSONAL_EVENT_ACTIVITY_ROLES,
} from "@iot-club/shared";
import { asyncHandler, sendSuccess } from "../lib/response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireAuthContext } from "../middleware/request-id.js";
import { validateRequest } from "../middleware/validate.js";
import { getMyAttendanceSummary } from "../services/attendance.service.js";
import { listMyRegistrations } from "../services/registration.service.js";

export const registrationsRouter = Router();

registrationsRouter.get(
  "/me",
  requireAuth,
  requireRole(...PERSONAL_EVENT_ACTIVITY_ROLES),
  validateRequest({ query: cursorPaginationQuerySchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const query = req.query as unknown as ReturnType<
      typeof cursorPaginationQuerySchema.parse
    >;
    const result = await listMyRegistrations(auth.userId, query);
    sendSuccess(res, 200, result.items, {
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    });
  }),
);

export const attendanceRouter = Router();

attendanceRouter.get(
  "/me",
  requireAuth,
  requireRole(...PERSONAL_EVENT_ACTIVITY_ROLES),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const summary = await getMyAttendanceSummary(auth.userId);
    sendSuccess(res, 200, summary);
  }),
);
