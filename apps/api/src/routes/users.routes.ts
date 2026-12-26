import { Router } from "express";
import { z } from "zod";
import {
  USER_ROLES,
  adminUpdateUserSchema,
  idParamSchema,
  updateProfileSchema,
  userListQuerySchema,
} from "@iot-club/shared";
import { badRequest } from "../lib/errors.js";
import {
  asyncHandler,
  extractRequestMeta,
  sendSuccess,
} from "../lib/response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireAuthContext } from "../middleware/request-id.js";
import { imageUploadMiddleware } from "../middleware/upload.js";
import { validateRequest } from "../middleware/validate.js";
import {
  adminUpdateUser,
  deleteMyAvatar,
  getUserProfile,
  listMySessions,
  listUsersDirectory,
  lookupActiveMembers,
  revokeMySession,
  updateMyAvatar,
  updateMyProfile,
} from "../services/user.service.js";

export const usersRouter = Router();

usersRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const user = await getUserProfile(auth.userId);
    sendSuccess(res, 200, user);
  }),
);

usersRouter.patch(
  "/me",
  requireAuth,
  validateRequest({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<typeof updateProfileSchema.parse>;
    const user = await updateMyProfile(auth.userId, body);
    sendSuccess(res, 200, user);
  }),
);

usersRouter.post(
  "/me/avatar",
  requireAuth,
  requireRole("member", "core", "admin"),
  imageUploadMiddleware.single("avatar"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    if (!req.file) {
      throw badRequest("Avatar image file is required");
    }
    const user = await updateMyAvatar(auth.userId, req.file.buffer);
    sendSuccess(res, 200, user);
  }),
);

usersRouter.delete(
  "/me/avatar",
  requireAuth,
  requireRole("member", "core", "admin"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const user = await deleteMyAvatar(auth.userId);
    sendSuccess(res, 200, user);
  }),
);

usersRouter.get(
  "/me/sessions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const sessions = await listMySessions(auth.userId, auth.sessionId);
    sendSuccess(res, 200, sessions);
  }),
);

usersRouter.delete(
  "/me/sessions/:id",
  requireAuth,
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    await revokeMySession(auth.userId, params.id);
    sendSuccess(res, 200, { revoked: true });
  }),
);

const lookupQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .min(2, "Query must be at least 2 characters")
      .max(100)
      .optional(),
    search: z.string().trim().max(100).optional(),
    scope: z.enum(["members", "hackathon_team"]).optional(),
    limit: z.coerce.number().int().min(1).max(25).default(20),
    role: z.enum(USER_ROLES).optional(),
  })
  .strict();

usersRouter.get(
  "/lookup",
  requireAuth,
  validateRequest({ query: lookupQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as ReturnType<
      typeof lookupQuerySchema.parse
    >;
    const members = await lookupActiveMembers(
      query.q ?? query.search,
      query.scope,
      query.limit,
      query.role,
    );
    sendSuccess(res, 200, members);
  }),
);

usersRouter.get(
  "/",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ query: userListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as ReturnType<
      typeof userListQuerySchema.parse
    >;
    const result = await listUsersDirectory(query);
    sendSuccess(res, 200, result.items, {
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    });
  }),
);

usersRouter.patch(
  "/:id",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: idParamSchema, body: adminUpdateUserSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof adminUpdateUserSchema.parse>;
    const updated = await adminUpdateUser(
      auth.userId,
      auth.role,
      params.id,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);
