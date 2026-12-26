import { Router } from "express";
import { z } from "zod";
import {
  CONTENT_DELETER_ROLES,
  PROJECT_PROPOSER_ROLES,
  createProjectSchema,
  createProjectUpdateSchema,
  idParamSchema,
  inviteProjectMemberSchema,
  objectIdSchema,
  projectImageParamSchema,
  projectListQuerySchema,
  reviewProjectJoinRequestSchema,
  reviewProjectSchema,
  transferProjectLeadershipSchema,
  updateProjectSchema,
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
import { projectImagesUploadMiddleware } from "../middleware/upload.js";
import { validateRequest } from "../middleware/validate.js";
import {
  acceptProjectInvite,
  createProject,
  declineProjectInvite,
  deleteDraftProject,
  deleteProjectImage,
  getProjectDetail,
  inviteProjectMember,
  leaveProject,
  listMyProjectInvites,
  listProjects,
  postProjectUpdate,
  requestToJoinProject,
  reviewOrTransitionProject,
  reviewProjectJoinRequest,
  setProjectCoverImage,
  transferProjectLeadership,
  updateProject,
  uploadProjectImages,
} from "../services/projects.service.js";

const requestReviewParamsSchema = z
  .object({
    id: objectIdSchema,
    membershipId: objectIdSchema,
  })
  .strict();

export const projectsRouter = Router();

projectsRouter.get(
  "/",
  optionalAuth,
  validateRequest({ query: projectListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as ReturnType<
      typeof projectListQuerySchema.parse
    >;
    const auth = getAuthContext(req);
    const actor = auth ? { userId: auth.userId, role: auth.role } : undefined;
    const result = await listProjects(actor, query);
    sendSuccess(res, 200, result.items, {
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    });
  }),
);

projectsRouter.get(
  "/invites/me",
  requireAuth,
  requireRole(...PROJECT_PROPOSER_ROLES),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const invites = await listMyProjectInvites(auth.userId, auth.role);
    sendSuccess(res, 200, invites);
  }),
);

projectsRouter.get(
  "/:id",
  optionalAuth,
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const auth = getAuthContext(req);
    const actor = auth ? { userId: auth.userId, role: auth.role } : undefined;
    const detail = await getProjectDetail(actor, params.id);
    sendSuccess(res, 200, detail);
  }),
);

projectsRouter.post(
  "/",
  requireAuth,
  requireRole("member"),
  validateRequest({ body: createProjectSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const body = req.body as ReturnType<typeof createProjectSchema.parse>;
    const project = await createProject(
      auth.userId,
      auth.role,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 201, project);
  }),
);

projectsRouter.patch(
  "/:id",
  requireAuth,
  validateRequest({ params: idParamSchema, body: updateProjectSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof updateProjectSchema.parse>;
    const updated = await updateProject(
      auth.userId,
      auth.role,
      params.id,
      body,
    );
    sendSuccess(res, 200, updated);
  }),
);

projectsRouter.post(
  "/:id/review",
  requireAuth,
  validateRequest({ params: idParamSchema, body: reviewProjectSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof reviewProjectSchema.parse>;
    const updated = await reviewOrTransitionProject(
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

projectsRouter.post(
  "/:id/invite",
  requireAuth,
  requireRole("member"),
  validateRequest({ params: idParamSchema, body: inviteProjectMemberSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof inviteProjectMemberSchema.parse>;
    await inviteProjectMember(
      auth.userId,
      auth.role,
      params.id,
      body.userId,
      body.role,
    );
    sendSuccess(res, 201, { invited: true });
  }),
);

projectsRouter.post(
  "/:id/accept",
  requireAuth,
  requireRole("member"),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    await acceptProjectInvite(auth.userId, auth.role, params.id);
    sendSuccess(res, 200, { joined: true });
  }),
);

projectsRouter.post(
  "/:id/decline",
  requireAuth,
  requireRole("member"),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    await declineProjectInvite(auth.userId, auth.role, params.id);
    sendSuccess(res, 200, { declined: true });
  }),
);

projectsRouter.post(
  "/:id/request-join",
  requireAuth,
  requireRole("member"),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    await requestToJoinProject(auth.userId, auth.role, params.id);
    sendSuccess(res, 201, { requested: true });
  }),
);

projectsRouter.post(
  "/:id/requests/:membershipId/review",
  requireAuth,
  validateRequest({
    params: requestReviewParamsSchema,
    body: reviewProjectJoinRequestSchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<
      typeof requestReviewParamsSchema.parse
    >;
    const body = req.body as ReturnType<
      typeof reviewProjectJoinRequestSchema.parse
    >;
    await reviewProjectJoinRequest(
      auth.userId,
      auth.role,
      params.id,
      params.membershipId,
      body.action,
    );
    sendSuccess(res, 200, { reviewed: true, action: body.action });
  }),
);

projectsRouter.post(
  "/:id/leave",
  requireAuth,
  requireRole("member"),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    await leaveProject(auth.userId, params.id);
    sendSuccess(res, 200, { left: true });
  }),
);

projectsRouter.post(
  "/:id/transfer-leadership",
  requireAuth,
  validateRequest({
    params: idParamSchema,
    body: transferProjectLeadershipSchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<
      typeof transferProjectLeadershipSchema.parse
    >;
    await transferProjectLeadership(
      auth.userId,
      auth.role,
      params.id,
      body.newLeaderUserId,
    );
    sendSuccess(res, 200, { transferred: true });
  }),
);

projectsRouter.post(
  "/:id/updates",
  requireAuth,
  validateRequest({ params: idParamSchema, body: createProjectUpdateSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof createProjectUpdateSchema.parse>;
    const update = await postProjectUpdate(
      auth.userId,
      auth.role,
      params.id,
      body,
    );
    sendSuccess(res, 201, update);
  }),
);

function parseAltList(body: unknown): Array<string | undefined> {
  if (typeof body !== "object" || body === null) return [];
  const rawAlts = (body as { alts?: unknown; alt?: unknown }).alts;
  if (Array.isArray(rawAlts)) {
    return rawAlts.map((v) => (typeof v === "string" ? v : undefined));
  }
  if (typeof rawAlts === "string") {
    try {
      const parsed: unknown = JSON.parse(rawAlts);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => (typeof v === "string" ? v : undefined));
      }
    } catch {
      return [rawAlts];
    }
  }
  const singleAlt = (body as { alt?: unknown }).alt;
  return typeof singleAlt === "string" ? [singleAlt] : [];
}

projectsRouter.post(
  "/:id/images",
  requireAuth,
  validateRequest({ params: idParamSchema }),
  projectImagesUploadMiddleware.array("images", 10),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      throw badRequest(
        "At least one image file is required under field 'images'",
      );
    }
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const alts = parseAltList(req.body);
    const updated = await uploadProjectImages(
      auth.userId,
      auth.role,
      params.id,
      files.map((file, idx) => ({
        buffer: file.buffer,
        alt: alts[idx],
      })),
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

projectsRouter.patch(
  "/:id/images/:imageId/cover",
  requireAuth,
  validateRequest({ params: projectImageParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<
      typeof projectImageParamSchema.parse
    >;
    const updated = await setProjectCoverImage(
      auth.userId,
      auth.role,
      params.id,
      params.imageId,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

projectsRouter.delete(
  "/:id/images/:imageId",
  requireAuth,
  validateRequest({ params: projectImageParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<
      typeof projectImageParamSchema.parse
    >;
    const updated = await deleteProjectImage(
      auth.userId,
      auth.role,
      params.id,
      params.imageId,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

projectsRouter.delete(
  "/:id",
  requireAuth,
  requireRole(...CONTENT_DELETER_ROLES),
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    await deleteDraftProject(
      auth.userId,
      auth.role,
      params.id,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, { deleted: true });
  }),
);
