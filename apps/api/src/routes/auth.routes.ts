import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  participantRegisterSchema,
  registerSchema,
  resetPasswordSchema,
} from "@iot-club/shared";
import { clearRefreshCookie, setRefreshCookie } from "../lib/cookies.js";
import { unauthorized } from "../lib/errors.js";
import {
  asyncHandler,
  extractRequestMeta,
  sendSuccess,
} from "../lib/response.js";
import { requireAuth, requireSameOrigin } from "../middleware/auth.js";
import { requireAuthContext } from "../middleware/request-id.js";
import { validateRequest } from "../middleware/validate.js";
import {
  changePassword,
  getMembershipInviteDetails,
  loginUser,
  logoutSession,
  refreshUserSession,
  registerParticipantUser,
  registerUser,
  requestPasswordReset,
  resetPasswordWithToken,
} from "../services/auth.service.js";

export const authRouter = Router();

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: true,
  legacyHeaders: false,
});

function createStrictAuthRateLimiter(limit = 20) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
  });
}

const inviteQuerySchema = z
  .object({
    token: z.string().trim().min(16).max(1024),
  })
  .strict();

authRouter.get(
  "/invite-details",
  authRateLimiter,
  validateRequest({ query: inviteQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as ReturnType<
      typeof inviteQuerySchema.parse
    >;
    const details = await getMembershipInviteDetails(query.token);
    sendSuccess(res, 200, details);
  }),
);

authRouter.post(
  "/register",
  authRateLimiter,
  validateRequest({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as ReturnType<typeof registerSchema.parse>;
    const bundle = await registerUser(body, extractRequestMeta(req));
    setRefreshCookie(res, bundle.refreshToken, bundle.refreshExpiresAt);
    sendSuccess(res, 201, {
      accessToken: bundle.accessToken,
      user: bundle.user,
    });
  }),
);

authRouter.post(
  "/register-participant",
  authRateLimiter,
  validateRequest({ body: participantRegisterSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as ReturnType<typeof participantRegisterSchema.parse>;
    const bundle = await registerParticipantUser(body, extractRequestMeta(req));
    setRefreshCookie(res, bundle.refreshToken, bundle.refreshExpiresAt);
    sendSuccess(res, 201, {
      accessToken: bundle.accessToken,
      user: bundle.user,
    });
  }),
);

authRouter.post(
  "/login",
  createStrictAuthRateLimiter(150),
  validateRequest({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as ReturnType<typeof loginSchema.parse>;
    const bundle = await loginUser(body, extractRequestMeta(req));
    setRefreshCookie(res, bundle.refreshToken, bundle.refreshExpiresAt);
    sendSuccess(res, 200, {
      accessToken: bundle.accessToken,
      user: bundle.user,
    });
  }),
);

authRouter.post(
  "/refresh",
  authRateLimiter,
  requireSameOrigin,
  asyncHandler(async (req, res) => {
    const rawCookie = (req.cookies as Record<string, string | undefined>)[
      "refreshToken"
    ];
    if (!rawCookie) {
      throw unauthorized("Refresh token cookie missing");
    }
    const bundle = await refreshUserSession(rawCookie, extractRequestMeta(req));
    setRefreshCookie(res, bundle.refreshToken, bundle.refreshExpiresAt);
    sendSuccess(res, 200, {
      accessToken: bundle.accessToken,
      user: bundle.user,
    });
  }),
);

authRouter.post(
  "/logout",
  requireSameOrigin,
  asyncHandler(async (req, res) => {
    const rawCookie = (req.cookies as Record<string, string | undefined>)[
      "refreshToken"
    ];
    await logoutSession(rawCookie);
    clearRefreshCookie(res);
    sendSuccess(res, 200, { loggedOut: true });
  }),
);

authRouter.post(
  "/forgot-password",
  createStrictAuthRateLimiter(),
  validateRequest({ body: forgotPasswordSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as ReturnType<typeof forgotPasswordSchema.parse>;
    await requestPasswordReset(body.email, extractRequestMeta(req));
    sendSuccess(res, 202, {
      accepted: true,
      message:
        "If an active account exists for that email, a reset link has been sent.",
    });
  }),
);

authRouter.post(
  "/reset-password",
  authRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as ReturnType<typeof resetPasswordSchema.parse>;
    await resetPasswordWithToken(
      body.token,
      body.newPassword,
      extractRequestMeta(req),
    );
    clearRefreshCookie(res);
    sendSuccess(res, 200, { reset: true });
  }),
);

authRouter.post(
  "/change-password",
  createStrictAuthRateLimiter(),
  requireAuth,
  validateRequest({ body: changePasswordSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<typeof changePasswordSchema.parse>;
    await changePassword(
      auth.userId,
      body.currentPassword,
      body.newPassword,
      extractRequestMeta(req),
    );
    clearRefreshCookie(res);
    sendSuccess(res, 200, { changed: true });
  }),
);
