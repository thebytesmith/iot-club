import { Router } from "express";
import { updateHomePageConfigSchema } from "@iot-club/shared";
import { badRequest } from "../lib/errors.js";
import {
  asyncHandler,
  extractRequestMeta,
  sendSuccess,
} from "../lib/response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireAuthContext } from "../middleware/request-id.js";
import {
  brandLogoUploadMiddleware,
  imageUploadMiddleware,
} from "../middleware/upload.js";
import { validateRequest } from "../middleware/validate.js";
import {
  getHomePage,
  updateHomePageConfig,
  uploadHomeLogoMedia,
  uploadHomePersonMedia,
} from "../services/home-config.service.js";

export const homeConfigRouter = Router();

homeConfigRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const data = await getHomePage();
    sendSuccess(res, 200, data);
  }),
);

homeConfigRouter.put(
  "/",
  requireAuth,
  requireRole("admin"),
  validateRequest({ body: updateHomePageConfigSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<
      typeof updateHomePageConfigSchema.parse
    >;
    const updated = await updateHomePageConfig(
      auth.userId,
      auth.role,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

homeConfigRouter.post(
  "/media",
  requireAuth,
  requireRole("admin"),
  imageUploadMiddleware.single("image"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    if (!req.file) {
      throw badRequest("Image file is required");
    }
    const uploaded = await uploadHomePersonMedia(auth.role, req.file.buffer);
    sendSuccess(res, 200, uploaded);
  }),
);

homeConfigRouter.post(
  "/logo",
  requireAuth,
  requireRole("admin"),
  brandLogoUploadMiddleware.single("image"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    if (!req.file) {
      throw badRequest("Logo file is required");
    }
    const uploaded = await uploadHomeLogoMedia(auth.role, req.file.buffer);
    sendSuccess(res, 200, uploaded);
  }),
);
