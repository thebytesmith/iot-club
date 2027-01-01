import { Router } from "express";
import { asyncHandler, sendSuccess } from "../lib/response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireAuthContext } from "../middleware/request-id.js";
import { getMemberDashboard } from "../services/dashboard.service.js";

export const dashboardRouter = Router();

dashboardRouter.get(
  "/member",
  requireAuth,
  requireRole("member"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const data = await getMemberDashboard(auth.userId);
    sendSuccess(res, 200, data);
  }),
);
