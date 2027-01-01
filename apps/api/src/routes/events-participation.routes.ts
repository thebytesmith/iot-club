import { Router } from "express";
import {
  MEMBER_PARTICIPATION_ROLES,
  cancelRegistrationSchema,
  eventRegistrationParamSchema,
  idParamSchema,
  markAttendanceSchema,
  participateInEventSchema,
  qrCheckInSchema,
  registerForEventSchema,
  revokeAttendanceSchema,
  verifyPaymentSchema,
  walkInAttendanceSchema,
} from "@iot-club/shared";
import { setRefreshCookie } from "../lib/cookies.js";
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
import {
  imageUploadMiddleware,
  parseMultipartPayload,
} from "../middleware/upload.js";
import { validateRequest } from "../middleware/validate.js";
import {
  exportEventAttendanceCsv,
  listEventAttendance,
  markAttendance,
  revokeAttendance,
  walkInAttendance,
} from "../services/attendance.service.js";
import {
  checkInWithQrToken,
  issueEventQrTicket,
} from "../services/qr-checkin.service.js";
import {
  cancelMyRegistration,
  listEventRegistrations,
  participateInEvent,
  registerForEvent,
} from "../services/registration.service.js";
import {
  resendPaymentConfirmationEmail,
  uploadPaymentScreenshot,
  verifyRegistrationPayment,
} from "../services/registration-payment.service.js";

export const eventsParticipationRouter = Router();

eventsParticipationRouter.post(
  "/:id/register",
  requireAuth,
  requireRole(...MEMBER_PARTICIPATION_ROLES),
  imageUploadMiddleware.single("screenshot"),
  parseMultipartPayload,
  validateRequest({ params: idParamSchema, body: registerForEventSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof registerForEventSchema.parse>;
    const registration = await registerForEvent(
      auth.userId,
      auth.role,
      params.id,
      extractRequestMeta(req),
      body.utrNumber,
      body.nonRefundableAccepted,
      body.customAnswers,
      req.file?.buffer,
      body.eligibilityConfirmed,
      body.department,
      {
        ...(body.college ? { college: body.college } : {}),
        ...(body.department ? { department: body.department } : {}),
        ...(body.branch ? { branch: body.branch } : {}),
        ...(body.year != null ? { year: body.year } : {}),
        ...(body.enrollmentNumber
          ? { enrollmentNumber: body.enrollmentNumber }
          : {}),
        ...(body.phone ? { phone: body.phone } : {}),
      },
    );
    sendSuccess(res, 201, registration);
  }),
);

eventsParticipationRouter.post(
  "/:id/participate",
  optionalAuth,
  imageUploadMiddleware.single("screenshot"),
  parseMultipartPayload,
  validateRequest({ params: idParamSchema, body: participateInEventSchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuthContext(req);
    const actor = auth ? { userId: auth.userId, role: auth.role } : undefined;
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof participateInEventSchema.parse>;
    const result = await participateInEvent(
      actor,
      params.id,
      body,
      extractRequestMeta(req),
      req.file?.buffer,
    );

    if (result.authBundle) {
      setRefreshCookie(
        res,
        result.authBundle.refreshToken,
        result.authBundle.refreshExpiresAt,
      );
    }

    sendSuccess(res, 201, {
      registration: result.registration,
      ...(result.authBundle
        ? {
            accessToken: result.authBundle.accessToken,
            user: result.authBundle.user,
          }
        : {}),
    });
  }),
);

eventsParticipationRouter.post(
  "/:id/cancel",
  requireAuth,
  requireRole(...MEMBER_PARTICIPATION_ROLES),
  validateRequest({ params: idParamSchema, body: cancelRegistrationSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof cancelRegistrationSchema.parse>;
    const registration = await cancelMyRegistration(
      auth.userId,
      params.id,
      body.reason,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, registration);
  }),
);

eventsParticipationRouter.get(
  "/:id/registrations",
  requireAuth,
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const roster = await listEventRegistrations(
      auth.userId,
      auth.role,
      params.id,
    );
    sendSuccess(res, 200, roster);
  }),
);

eventsParticipationRouter.post(
  "/:id/registrations/:registrationId/payment-screenshot",
  requireAuth,
  validateRequest({ params: eventRegistrationParamSchema }),
  imageUploadMiddleware.single("screenshot"),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    if (!req.file) {
      throw badRequest("Payment screenshot image file is required");
    }
    const params = req.params as ReturnType<
      typeof eventRegistrationParamSchema.parse
    >;
    const updated = await uploadPaymentScreenshot(
      auth.userId,
      params.id,
      params.registrationId,
      req.file.buffer,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

eventsParticipationRouter.post(
  "/:id/registrations/:registrationId/verify-payment",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({
    params: eventRegistrationParamSchema,
    body: verifyPaymentSchema,
  }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<
      typeof eventRegistrationParamSchema.parse
    >;
    const body = req.body as ReturnType<typeof verifyPaymentSchema.parse>;
    const updated = await verifyRegistrationPayment(
      auth.userId,
      auth.role,
      params.id,
      params.registrationId,
      body,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

eventsParticipationRouter.post(
  "/:id/registrations/:registrationId/resend-confirmation",
  requireAuth,
  requireRole("core", "admin"),
  validateRequest({ params: eventRegistrationParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<
      typeof eventRegistrationParamSchema.parse
    >;
    const updated = await resendPaymentConfirmationEmail(
      auth.userId,
      auth.role,
      params.id,
      params.registrationId,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

eventsParticipationRouter.get(
  "/:id/attendance",
  requireAuth,
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const records = await listEventAttendance(
      auth.userId,
      auth.role,
      params.id,
    );
    sendSuccess(res, 200, records);
  }),
);

eventsParticipationRouter.get(
  "/:id/attendance/export",
  requireAuth,
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const csv = await exportEventAttendanceCsv(
      auth.userId,
      auth.role,
      params.id,
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="event-${params.id}-attendance.csv"`,
    );
    res.status(200).send(csv);
  }),
);

eventsParticipationRouter.post(
  "/:id/attendance/mark",
  requireAuth,
  validateRequest({ params: idParamSchema, body: markAttendanceSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof markAttendanceSchema.parse>;
    const result = await markAttendance(
      auth.userId,
      auth.role,
      params.id,
      body.userId,
      body.reason,
      extractRequestMeta(req),
    );
    sendSuccess(res, result.alreadyPresent ? 200 : 201, result.attendance);
  }),
);

eventsParticipationRouter.post(
  "/:id/attendance/walk-in",
  requireAuth,
  validateRequest({ params: idParamSchema, body: walkInAttendanceSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof walkInAttendanceSchema.parse>;
    const result = await walkInAttendance(
      auth.userId,
      auth.role,
      params.id,
      body.userId,
      body.reason,
      extractRequestMeta(req),
    );
    sendSuccess(res, result.alreadyPresent ? 200 : 201, result.attendance);
  }),
);

eventsParticipationRouter.post(
  "/:id/attendance/revoke",
  requireAuth,
  validateRequest({ params: idParamSchema, body: revokeAttendanceSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof revokeAttendanceSchema.parse>;
    const updated = await revokeAttendance(
      auth.userId,
      auth.role,
      params.id,
      body.userId,
      body.reason,
      extractRequestMeta(req),
    );
    sendSuccess(res, 200, updated);
  }),
);

eventsParticipationRouter.get(
  "/:id/qr-ticket",
  requireAuth,
  validateRequest({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const ticket = await issueEventQrTicket(auth.userId, auth.role, params.id);
    sendSuccess(res, 200, ticket);
  }),
);

eventsParticipationRouter.post(
  "/:id/attendance/qr-checkin",
  requireAuth,
  validateRequest({ params: idParamSchema, body: qrCheckInSchema }),
  asyncHandler(async (req, res) => {
    const auth = requireAuthContext(req);
    const params = req.params as ReturnType<typeof idParamSchema.parse>;
    const body = req.body as ReturnType<typeof qrCheckInSchema.parse>;
    const attendance = await checkInWithQrToken(
      auth.userId,
      auth.role,
      params.id,
      body.qrToken,
      body.reason,
      extractRequestMeta(req),
    );
    sendSuccess(res, 201, attendance);
  }),
);
