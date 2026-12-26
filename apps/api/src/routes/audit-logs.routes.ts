import { Router } from "express";
import { auditLogQuerySchema } from "@iot-club/shared";
import { asyncHandler, sendSuccess } from "../lib/response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validateRequest } from "../middleware/validate.js";
import { listAuditLogs } from "../services/audit.service.js";

export const auditLogsRouter = Router();

auditLogsRouter.get(
  "/",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: auditLogQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as ReturnType<
      typeof auditLogQuerySchema.parse
    >;
    const result = await listAuditLogs(query);
    sendSuccess(res, 200, result.items, {
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    });
  }),
);
