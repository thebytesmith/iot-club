import { Router } from "express";
import {
  CONTENT_DELETER_ROLES,
  EVENT_HACKATHON_MANAGER_ROLES,
  createHackathonSchema,
  idParamSchema,
  transitionHackathonStatusSchema,
  updateHackathonSchema,
} from "@iot-club/shared";
import { badRequest } from "../lib/errors.js";
import {
  asyncHandler,
  extractRequestMeta,
  sendSuccess,
} from "../lib/response.js";
import { optionalAuth, requireAuth, requireRole } from "../middleware/auth.js";
import {
  getAuthContext,
  requireAuthContext,
} from "../middleware/request-id.js";
import { imageUploadMiddleware } from "../middleware/upload.js";
import { validateRequest } from "../middleware/validate.js";
import {
  createHackathon,
  deleteDraftHackathon,
  getHackathonDetail,
  getHackathonDetailBySlug,
  listHackathons,
  removeHackathonPaymentQr,
  transitionHackathonStatus,
  updateHackathon,
  uploadHackathonPaymentQr,
} from "../services/hackathon.service.js";
import { hackathonsTeamsRouter } from "./hackathons-teams.routes.js";

export const hackathonsRouter = Router();

hackathonsRouter.get(
  "/",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const auth = getAuthContext(req);
    const items = await listHackathons(auth?.role);
    sendSuccess(res, 200, items);
  }),
);

hackathonsRouter.get(
  "/slug/:slug",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const slug = (req.params.slug ?? "").trim().toLowerCase();
    if (!slug) {
      throw badRequest("Invalid hackathon slug");
    }
    const auth = getAuthContext(req);
    const actor = auth ? { userId: auth.userId, role: auth.role } : undefined;
    const detail = await getHackathonDetailBySlug(actor, slug);
    sendSuccess(res, 200, detail);
  }),
);

hackathonsRouter.get(
  "/:id",
  optionalAuth,
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const auth = getAuthContext(req);
    const actor = auth ? { userId: auth.userId, role: auth.role } : undefined;
    const detail = await getHackathonDetail(actor, params.id);
    sendSuccess(res, 200, detail);
  }),
);

hackathonsRouter.post(
  "/",
  requireAuth,
  requireRole(...EVENT_HACKATHON_MANAGER_ROLES),
  validateRequest({ body: createHackathonSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<typeof createHackathonSchema.parse>;
    const created = await createHackathon(
      auth.userId,
      auth.role,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 201, created);
  }),
);

hackathonsRouter.patch(
  "/:id",
  requireAuth,
  requireRole(...EVENT_HACKATHON_MANAGER_ROLES),
  validateRequest({ params: idParamSchema, body: updateHackathonSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof updateHackathonSchema.parse>;
    const updated = await updateHackathon(
      auth.userId,
      auth.role,
      params.id,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

hackathonsRouter.delete(
  "/:id",
  requireAuth,
  requireRole(...CONTENT_DELETER_ROLES),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    await deleteDraftHackathon(
      auth.userId,
      auth.role,
      params.id,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, { deleted: true });
  }),
);

hackathonsRouter.post(
  "/:id/status",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({
    params: idParamSchema,
    body: transitionHackathonStatusSchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<
      typeof transitionHackathonStatusSchema.parse
    >;
    const updated = await transitionHackathonStatus(
      auth.userId,
      auth.role,
      params.id,
      body.status,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

hackathonsRouter.post(
  "/:id/payment-qr",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: idParamSchema }),
  imageUploadMiddleware.single("qr"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    if (!req.file) {
      throw badRequest("Payment QR image file is required");
    }
    const updated = await uploadHackathonPaymentQr(
      auth.userId,
      auth.role,
      params.id,
      req.file.buffer,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

hackathonsRouter.delete(
  "/:id/payment-qr",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const updated = await removeHackathonPaymentQr(
      auth.userId,
      auth.role,
      params.id,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

hackathonsRouter.use("/", hackathonsTeamsRouter);
