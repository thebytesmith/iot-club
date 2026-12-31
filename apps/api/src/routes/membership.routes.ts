import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  addWhitelistEmailSchema,
  createMembershipApplicationSchema,
  idParamSchema,
  membershipApplicationListQuerySchema,
  reviewMembershipApplicationSchema,
  whitelistListQuerySchema,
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
  addWhitelistedEmail,
  listMembershipApplications,
  listWhitelistedEmails,
  removeWhitelistedEmail,
  reviewMembershipApplication,
  submitMembershipApplication,
} from "../services/membership.service.js";

export const membershipRouter = Router();

const applicationRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 150,
  standardHeaders: true,
  legacyHeaders: false,
});

membershipRouter.post(
  "/applications",
  applicationRateLimiter,
  validateRequest({ body: createMembershipApplicationSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as ReturnType<
      typeof createMembershipApplicationSchema.parse
    >;
    const created = await submitMembershipApplication(body);
    sendSuccess(res, 201, created);
  }),
);

membershipRouter.get(
  "/applications",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: membershipApplicationListQuerySchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const query = req.query as unknown as ReturnType<
      typeof membershipApplicationListQuerySchema.parse
    >;
    const result = await listMembershipApplications(auth.role, query);
    sendSuccess(res, 200, result.items, {
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    });
  }),
);

membershipRouter.post(
  "/applications/:id/review",
  requireAuth,
  requireRole("admin"),
  validateRequest({
    params: idParamSchema,
    body: reviewMembershipApplicationSchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<
      typeof reviewMembershipApplicationSchema.parse
    >;
    const updated = await reviewMembershipApplication(
      auth.userId,
      auth.role,
      params.id,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

membershipRouter.get(
  "/whitelist",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: whitelistListQuerySchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const query = req.query as unknown as ReturnType<
      typeof whitelistListQuerySchema.parse
    >;
    const result = await listWhitelistedEmails(auth.role, query);
    sendSuccess(res, 200, result.items, {
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    });
  }),
);

membershipRouter.post(
  "/whitelist",
  requireAuth,
  requireRole("admin"),
  validateRequest({ body: addWhitelistEmailSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<typeof addWhitelistEmailSchema.parse>;
    const created = await addWhitelistedEmail(
      auth.userId,
      auth.role,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 201, created);
  }),
);

membershipRouter.delete(
  "/whitelist/:id",
  requireAuth,
  requireRole("admin"),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    await removeWhitelistedEmail(
      auth.userId,
      auth.role,
      params.id,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, { deleted: true });
  }),
);
