import { Router } from "express";
import { maintenanceSchema } from "@iot-club/shared";
import {
  asyncHandler,
  extractRequestMeta,
  sendSuccess,
} from "../lib/response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireAuthContext } from "../middleware/request-id.js";
import { validateRequest } from "../middleware/validate.js";
import {
  getPublicSiteStatus,
  updateMaintenanceConfig,
} from "../services/home-config.service.js";

export const sitePublicRouter = Router();
export const siteAdminRouter = Router();

sitePublicRouter.get(
  "/status",
  asyncHandler(async (_req, res) => {
    const status = await getPublicSiteStatus();
    sendSuccess(res, 200, status);
  }),
);

siteAdminRouter.patch(
  "/maintenance",
  requireAuth,
  requireRole("admin"),
  validateRequest({ body: maintenanceSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<typeof maintenanceSchema.parse>;
    const updated = await updateMaintenanceConfig(
      auth.userId,
      auth.role,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);
