import { Router } from "express";
import { z } from "zod";
import {
  MEMBER_PARTICIPATION_ROLES,
  assignJudgeSchema,
  checkInHackathonMemberSchema,
  createHackathonTeamSchema,
  hackathonPaymentsQuerySchema,
  idParamSchema,
  objectIdSchema,
  registerHackathonTeamSchema,
  resubmitHackathonPaymentSchema,
  submitEvaluationSchema,
  updateHackathonTeamSchema,
  upsertSubmissionSchema,
  verifyPaymentSchema,
} from "@iot-club/shared";
import { badRequest } from "../lib/errors.js";
import {
  asyncHandler,
  extractRequestMeta,
  sendSuccess,
} from "../lib/response.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireAuthContext } from "../middleware/request-id.js";
import {
  imageUploadMiddleware,
  parseMultipartPayload,
} from "../middleware/upload.js";
import { validateRequest } from "../middleware/validate.js";
import {
  adminUpdateHackathonTeam,
  assignHackathonJudge,
  cancelHackathonTeam,
  checkInHackathonMember,
  createHackathonTeam,
  deleteHackathonTeam,
  evaluateHackathonSubmission,
  exportHackathonPaymentsCsv,
  finalizeTeamRegistration,
  listHackathonPaymentQueue,
  removeHackathonJudge,
  resendHackathonPaymentConfirmationEmail,
  updateHackathonTeam,
  uploadHackathonTeamPaymentScreenshot,
  upsertHackathonSubmission,
  verifyHackathonTeamPayment,
} from "../services/hackathon.service.js";

const teamParamsSchema = z
  .object({ id: objectIdSchema, teamId: objectIdSchema })
  .strict();

const teamMemberParamsSchema = z
  .object({
    id: objectIdSchema,
    teamId: objectIdSchema,
    memberId: objectIdSchema,
  })
  .strict();

const submissionParamsSchema = z
  .object({ id: objectIdSchema, submissionId: objectIdSchema })
  .strict();

export const hackathonsTeamsRouter = Router();

hackathonsTeamsRouter.post(
  "/:id/teams",
  requireAuth,
  requireRole(...MEMBER_PARTICIPATION_ROLES),
  validateRequest({ params: idParamSchema, body: createHackathonTeamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof createHackathonTeamSchema.parse>;
    const team = await createHackathonTeam(
      auth.userId,
      auth.role,
      params.id,
      body,
    );
    sendSuccess(res, 201, team);
  }),
);

hackathonsTeamsRouter.patch(
  "/:id/teams/:teamId",
  requireAuth,
  requireRole(...MEMBER_PARTICIPATION_ROLES),
  validateRequest({
    params: teamParamsSchema,
    body: updateHackathonTeamSchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof teamParamsSchema.parse>;
    const body = req.body as ReturnType<typeof updateHackathonTeamSchema.parse>;
    const updated = await updateHackathonTeam(
      auth.userId,
      auth.role,
      params.id,
      params.teamId,
      body,
    );
    sendSuccess(res, 200, updated);
  }),
);

hackathonsTeamsRouter.patch(
  "/:id/teams/:teamId/admin",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({
    params: teamParamsSchema,
    body: updateHackathonTeamSchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof teamParamsSchema.parse>;
    const body = req.body as ReturnType<typeof updateHackathonTeamSchema.parse>;
    const updated = await adminUpdateHackathonTeam(
      auth.userId,
      auth.role,
      params.id,
      params.teamId,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

hackathonsTeamsRouter.post(
  "/:id/teams/:teamId/cancel",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: teamParamsSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof teamParamsSchema.parse>;
    const cancelled = await cancelHackathonTeam(
      auth.userId,
      auth.role,
      params.id,
      params.teamId,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, cancelled);
  }),
);

hackathonsTeamsRouter.delete(
  "/:id/teams/:teamId",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: teamParamsSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof teamParamsSchema.parse>;
    await deleteHackathonTeam(
      auth.userId,
      auth.role,
      params.id,
      params.teamId,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, { deleted: true });
  }),
);

hackathonsTeamsRouter.post(
  "/:id/teams/:teamId/register",
  requireAuth,
  requireRole(...MEMBER_PARTICIPATION_ROLES),
  imageUploadMiddleware.single("screenshot"),
  parseMultipartPayload,
  validateRequest({
    params: teamParamsSchema,
    body: registerHackathonTeamSchema.optional(),
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof teamParamsSchema.parse>;
    const body = (req.body ?? {}) as ReturnType<
      typeof registerHackathonTeamSchema.parse
    >;
    const meta = extractRequestMeta(req);
    await finalizeTeamRegistration(
      auth.userId,
      auth.role,
      params.id,
      params.teamId,
      {
        ...body,
        ...(req.file ? { screenshotBuffer: req.file.buffer } : {}),
        requestId: meta.requestId,
      },
    );
    sendSuccess(res, 200, { registered: true });
  }),
);

hackathonsTeamsRouter.post(
  "/:id/teams/:teamId/payment-screenshot",
  requireAuth,
  requireRole(...MEMBER_PARTICIPATION_ROLES),
  imageUploadMiddleware.single("screenshot"),
  parseMultipartPayload,
  validateRequest({
    params: teamParamsSchema,
    body: resubmitHackathonPaymentSchema.optional(),
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof teamParamsSchema.parse>;
    const body = (req.body ?? {}) as ReturnType<
      typeof resubmitHackathonPaymentSchema.parse
    >;
    if (!req.file) {
      throw badRequest("Payment screenshot image file is required");
    }
    const result = await uploadHackathonTeamPaymentScreenshot(
      auth.userId,
      params.id,
      params.teamId,
      req.file.buffer,
      extractRequestMeta(req),
      body.utrNumber,
    );
    sendSuccess(res, 200, result);
  }),
);

hackathonsTeamsRouter.post(
  "/:id/teams/:teamId/members/:memberId/check-in",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({
    params: teamMemberParamsSchema,
    body: checkInHackathonMemberSchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<
      typeof teamMemberParamsSchema.parse
    >;
    const body = req.body as ReturnType<
      typeof checkInHackathonMemberSchema.parse
    >;
    const updated = await checkInHackathonMember(
      auth.userId,
      auth.role,
      params.id,
      params.teamId,
      params.memberId,
      body.checkedIn,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

hackathonsTeamsRouter.get(
  "/:id/payments",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({
    params: idParamSchema,
    query: hackathonPaymentsQuerySchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const query = req.query as unknown as ReturnType<
      typeof hackathonPaymentsQuerySchema.parse
    >;
    const result = await listHackathonPaymentQueue(
      auth.role,
      params.id,
      query,
    );
    sendSuccess(res, 200, result);
  }),
);

hackathonsTeamsRouter.get(
  "/:id/payments/export",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({
    params: idParamSchema,
    query: hackathonPaymentsQuerySchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const query = req.query as unknown as ReturnType<
      typeof hackathonPaymentsQuerySchema.parse
    >;
    const csv = await exportHackathonPaymentsCsv(auth.role, params.id, query);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="hackathon-${params.id}-payments.csv"`,
    );
    res.status(200).send(csv);
  }),
);

hackathonsTeamsRouter.post(
  "/:id/teams/:teamId/payment/verify",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: teamParamsSchema, body: verifyPaymentSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof teamParamsSchema.parse>;
    const body = req.body as ReturnType<typeof verifyPaymentSchema.parse>;
    const updated = await verifyHackathonTeamPayment(
      auth.userId,
      auth.role,
      params.id,
      params.teamId,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

hackathonsTeamsRouter.post(
  "/:id/teams/:teamId/payment/resend-confirmation",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: teamParamsSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof teamParamsSchema.parse>;
    const updated = await resendHackathonPaymentConfirmationEmail(
      auth.userId,
      auth.role,
      params.id,
      params.teamId,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

hackathonsTeamsRouter.put(
  "/:id/teams/:teamId/submission",
  requireAuth,
  requireRole(...MEMBER_PARTICIPATION_ROLES),
  validateRequest({ params: teamParamsSchema, body: upsertSubmissionSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof teamParamsSchema.parse>;
    const body = req.body as ReturnType<typeof upsertSubmissionSchema.parse>;
    const sub = await upsertHackathonSubmission(
      auth.userId,
      auth.role,
      params.id,
      params.teamId,
      body,
    );
    sendSuccess(res, 200, sub);
  }),
);

hackathonsTeamsRouter.post(
  "/:id/judges",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: idParamSchema, body: assignJudgeSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof assignJudgeSchema.parse>;
    await assignHackathonJudge(
      auth.userId,
      auth.role,
      params.id,
      body.userId,
      extractRequestMeta(req),
      body.assignedTracks,
    );
    sendSuccess(res, 201, { assigned: true });
  }),
);

const judgeParamsSchema = z.object({
  id: objectIdSchema,
  userId: objectIdSchema,
});

hackathonsTeamsRouter.delete(
  "/:id/judges/:userId",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: judgeParamsSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof judgeParamsSchema.parse>;
    await removeHackathonJudge(
      auth.userId,
      auth.role,
      params.id,
      params.userId,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, { removed: true });
  }),
);

hackathonsTeamsRouter.post(
  "/:id/submissions/:submissionId/evaluate",
  requireAuth,
  validateRequest({
    params: submissionParamsSchema,
    body: submitEvaluationSchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<
      typeof submissionParamsSchema.parse
    >;
    const body = req.body as ReturnType<typeof submitEvaluationSchema.parse>;
    const result = await evaluateHackathonSubmission(
      auth.userId,
      params.id,
      params.submissionId,
      body,
    );
    sendSuccess(res, 200, result);
  }),
);
