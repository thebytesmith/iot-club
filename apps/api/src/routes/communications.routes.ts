import { Router } from "express";
import {
  createAnnouncementSchema,
  idParamSchema,
  notificationQuerySchema,
  updateNotificationPreferencesSchema,
} from "@iot-club/shared";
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
import { validateRequest } from "../middleware/validate.js";
import {
  createAnnouncement,
  getMyNotificationPreferences,
  listAnnouncements,
  listMyNotifications,
  markNotificationRead,
  updateMyNotificationPreferences,
} from "../services/communications.service.js";

export const announcementsRouter = Router();

announcementsRouter.get(
  "/",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const auth = getAuthContext(req);
    const items = await listAnnouncements(auth?.role);
    sendSuccess(res, 200, items);
  }),
);

announcementsRouter.post(
  "/",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ body: createAnnouncementSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<typeof createAnnouncementSchema.parse>;
    const created = await createAnnouncement(
      auth.userId,
      auth.role,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 201, created);
  }),
);

export const notificationsRouter = Router();

notificationsRouter.get(
  "/",
  requireAuth,
  validateRequest({ query: notificationQuerySchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const query = req.query as unknown as ReturnType<
      typeof notificationQuerySchema.parse
    >;
    const result = await listMyNotifications(auth.userId, query);
    sendSuccess(res, 200, result.items, {
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    });
  }),
);

notificationsRouter.post(
  "/:id/read",
  requireAuth,
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const updated = await markNotificationRead(auth.userId, params.id);
    sendSuccess(res, 200, updated);
  }),
);

notificationsRouter.get(
  "/preferences",
  requireAuth,
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const prefs = await getMyNotificationPreferences(auth.userId);
    sendSuccess(res, 200, prefs);
  }),
);

notificationsRouter.put(
  "/preferences",
  requireAuth,
  validateRequest({ body: updateNotificationPreferencesSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<
      typeof updateNotificationPreferencesSchema.parse
    >;
    const prefs = await updateMyNotificationPreferences(auth.userId, body);
    sendSuccess(res, 200, prefs);
  }),
);
