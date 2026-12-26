import { Router } from "express";
import {
  CONTENT_DELETER_ROLES,
  EVENT_HACKATHON_MANAGER_ROLES,
  createEventSchema,
  eventListQuerySchema,
  idParamSchema,
  slugParamSchema,
  transitionEventStatusSchema,
  updateEventSchema,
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
  createEvent,
  deleteDraftEvent,
  getEventById,
  getEventBySlug,
  listEvents,
  removeEventBanner,
  removeEventPaymentQr,
  transitionEventStatus,
  updateEvent,
  uploadEventBanner,
  uploadEventPaymentQr,
  uploadEventSponsorLogo,
} from "../services/event.service.js";
import { eventsParticipationRouter } from "./events-participation.routes.js";

export const eventsRouter = Router();

eventsRouter.get(
  "/",
  optionalAuth,
  validateRequest({ query: eventListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as ReturnType<
      typeof eventListQuerySchema.parse
    >;
    const auth = getAuthContext(req);
    const actor = auth ? { userId: auth.userId, role: auth.role } : undefined;
    const result = await listEvents(actor, query);
    sendSuccess(res, 200, result.items, {
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    });
  }),
);

eventsRouter.get(
  "/slug/:slug",
  optionalAuth,
  validateRequest({ params: slugParamSchema }),
  asyncHandler(async (req, res) => {
    const params = req.params as ReturnType<typeof slugParamSchema.parse>;
    const auth = getAuthContext(req);
    const actor = auth ? { userId: auth.userId, role: auth.role } : undefined;
    const event = await getEventBySlug(actor, params.slug);
    sendSuccess(res, 200, event);
  }),
);

eventsRouter.get(
  "/:id",
  optionalAuth,
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const auth = getAuthContext(req);
    const actor = auth ? { userId: auth.userId, role: auth.role } : undefined;
    const event = await getEventById(actor, params.id);
    sendSuccess(res, 200, event);
  }),
);

eventsRouter.post(
  "/",
  requireAuth,
  requireRole(...EVENT_HACKATHON_MANAGER_ROLES),
  validateRequest({ body: createEventSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<typeof createEventSchema.parse>;
    const created = await createEvent(
      auth.userId,
      auth.role,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 201, created);
  }),
);

eventsRouter.patch(
  "/:id",
  requireAuth,
  requireRole(...EVENT_HACKATHON_MANAGER_ROLES),
  validateRequest({ params: idParamSchema, body: updateEventSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof updateEventSchema.parse>;
    const updated = await updateEvent(
      auth.userId,
      auth.role,
      params.id,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

eventsRouter.post(
  "/:id/banner",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: idParamSchema }),
  imageUploadMiddleware.single("banner"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    if (!req.file) {
      throw badRequest("Banner image file is required");
    }
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const alt =
      typeof req.body === "object" && req.body !== null && "alt" in req.body
        ? (req.body as { alt?: unknown }).alt
        : undefined;
    const updated = await uploadEventBanner(
      auth.userId,
      auth.role,
      params.id,
      req.file.buffer,
      extractRequestMeta(req),
      alt,
    );
    sendSuccess(res, 200, updated);
  }),
);

eventsRouter.delete(
  "/:id/banner",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const updated = await removeEventBanner(
      auth.userId,
      auth.role,
      params.id,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

eventsRouter.post(
  "/:id/payment-qr",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: idParamSchema }),
  imageUploadMiddleware.single("qr"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    if (!req.file) {
      throw badRequest("Payment QR image file is required");
    }
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const updated = await uploadEventPaymentQr(
      auth.userId,
      auth.role,
      params.id,
      req.file.buffer,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

eventsRouter.delete(
  "/:id/payment-qr",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const updated = await removeEventPaymentQr(
      auth.userId,
      auth.role,
      params.id,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

eventsRouter.post(
  "/:id/sponsor-logo",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: idParamSchema }),
  imageUploadMiddleware.single("logo"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    if (!req.file) {
      throw badRequest("Sponsor logo image file is required");
    }
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const uploaded = await uploadEventSponsorLogo(
      auth.userId,
      auth.role,
      params.id,
      req.file.buffer,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, uploaded);
  }),
);

eventsRouter.post(
  "/:id/status",
  requireAuth,
  validateRequest({ params: idParamSchema, body: transitionEventStatusSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<
      typeof transitionEventStatusSchema.parse
    >;
    const updated = await transitionEventStatus(
      auth.userId,
      auth.role,
      params.id,
      body.status,
      body.reason,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

eventsRouter.delete(
  "/:id",
  requireAuth,
  requireRole(...CONTENT_DELETER_ROLES),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    await deleteDraftEvent(
      auth.userId,
      auth.role,
      params.id,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, { deleted: true });
  }),
);

eventsRouter.use("/", eventsParticipationRouter);
