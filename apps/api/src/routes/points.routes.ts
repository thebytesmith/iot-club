import { Router } from "express";
import {
  awardBadgeSchema,
  createBadgeSchema,
  leaderboardQuerySchema,
  manualPointAdjustmentSchema,
} from "@iot-club/shared";
import {
  asyncHandler,
  extractRequestMeta,
  sendSuccess,
} from "../lib/response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireAuthContext } from "../middleware/request-id.js";
import { validateRequest } from "../middleware/validate.js";
import {
  awardBadge,
  createBadge,
  exportLeaderboardCsv,
  getLeaderboard,
  getMyPoints,
  listBadges,
  listMyBadges,
  manualAdjustPoints,
} from "../services/points.service.js";

export const pointsRouter = Router();

pointsRouter.get(
  "/me",
  requireAuth,
  requireRole("member"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const data = await getMyPoints(auth.userId);
    sendSuccess(res, 200, data);
  }),
);

pointsRouter.get(
  "/leaderboard",
  requireAuth,
  requireRole("member", "core", "admin"),
  validateRequest({ query: leaderboardQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as ReturnType<
      typeof leaderboardQuerySchema.parse
    >;
    const data = await getLeaderboard(query);
    sendSuccess(res, 200, data);
  }),
);

pointsRouter.post(
  "/adjust",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ body: manualPointAdjustmentSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<
      typeof manualPointAdjustmentSchema.parse
    >;
    const tx = await manualAdjustPoints(
      auth.userId,
      auth.role,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 201, tx);
  }),
);

export const badgesRouter = Router();

badgesRouter.get(
  "/",
  requireAuth,
  requireRole("member", "core", "admin"),
  asyncHandler(async (_req, res) => {
    const items = await listBadges();
    sendSuccess(res, 200, items);
  }),
);

badgesRouter.get(
  "/me",
  requireAuth,
  requireRole("member"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const items = await listMyBadges(auth.userId);
    sendSuccess(res, 200, items);
  }),
);

badgesRouter.post(
  "/",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ body: createBadgeSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<typeof createBadgeSchema.parse>;
    const badge = await createBadge(
      auth.userId,
      auth.role,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 201, badge);
  }),
);

badgesRouter.post(
  "/award",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ body: awardBadgeSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<typeof awardBadgeSchema.parse>;
    const awarded = await awardBadge(
      auth.userId,
      auth.role,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 201, awarded);
  }),
);

export const leaderboardRouter = Router();

leaderboardRouter.get(
  "/export",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ query: leaderboardQuerySchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const query = req.query as unknown as ReturnType<
      typeof leaderboardQuerySchema.parse
    >;
    const csv = await exportLeaderboardCsv(auth.role, query.range);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="leaderboard-${query.range}.csv"`,
    );
    res.status(200).send(csv);
  }),
);
