import mongoose, { type ClientSession, type Document } from "mongoose";
import type { PaymentStatus, UserRole } from "@iot-club/shared";
import { getLogger } from "../../config/logger.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import { emailService } from "../email.service.js";
import {
  buildPaymentStatusEmailContent,
  type PaymentStatusEmailTarget,
} from "../payment-email.service.js";

export type PaymentVerificationAction = "confirm" | "reject" | "flag_hold";
export type PaymentEmailStatus = "confirmed" | "rejected" | "flagged_hold";

export interface VerifiablePaymentDoc extends Document {
  _id: mongoose.Types.ObjectId;
  paymentStatus: PaymentStatus;
  verifiedAt?: Date;
  verifiedBy?: mongoose.Types.ObjectId;
  rejectionReason?: string;
  adminNote?: string;
}

const ACTION_MAP: Record<
  PaymentVerificationAction,
  { nextStatus: PaymentEmailStatus; auditSuffix: string }
> = {
  confirm: { nextStatus: "confirmed", auditSuffix: "CONFIRMED" },
  reject: { nextStatus: "rejected", auditSuffix: "REJECTED" },
  flag_hold: { nextStatus: "flagged_hold", auditSuffix: "FLAGGED_HOLD" },
};

/**
 * Applies payment verification state transitions to an EventRegistration or
 * HackathonTeam document, persists it inside `session`, and records an audit log.
 */
export async function applyPaymentVerificationTransition(params: {
  doc: VerifiablePaymentDoc;
  action: PaymentVerificationAction;
  actorId: string;
  actorRole: UserRole;
  targetType: "EventRegistration" | "HackathonTeam";
  auditPrefix: "EVENT_PAYMENT" | "HACKATHON_PAYMENT";
  rejectionReason?: string | undefined;
  adminNote?: string | undefined;
  meta: RequestMeta;
  session: ClientSession;
}): Promise<PaymentEmailStatus> {
  const {
    doc,
    action,
    actorId,
    actorRole,
    targetType,
    auditPrefix,
    rejectionReason,
    adminNote,
    meta,
    session,
  } = params;

  const previousStatus = doc.paymentStatus;
  const { nextStatus, auditSuffix } = ACTION_MAP[action];

  doc.paymentStatus = nextStatus;
  doc.verifiedAt = new Date();
  doc.verifiedBy = new mongoose.Types.ObjectId(actorId);

  if (action === "reject" && rejectionReason) {
    doc.rejectionReason = rejectionReason.trim();
  } else {
    doc.set("rejectionReason", undefined);
  }

  if (adminNote?.trim()) {
    doc.adminNote = adminNote.trim();
  } else if (action === "flag_hold") {
    doc.set("adminNote", undefined);
  }

  await doc.save({ session });

  await recordAuditLog(
    {
      actorId,
      actorRole,
      action: `${auditPrefix}_${auditSuffix}`,
      targetType,
      targetId: doc._id.toString(),
      before: { paymentStatus: previousStatus },
      after: {
        paymentStatus: nextStatus,
        ...(doc.rejectionReason
          ? { rejectionReason: doc.rejectionReason }
          : {}),
        ...(doc.adminNote ? { adminNote: doc.adminNote } : {}),
      },
      ...(rejectionReason ? { reason: rejectionReason.trim() } : {}),
      requestId: meta.requestId,
      ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
      ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
    },
    session,
  );

  return nextStatus;
}

/**
 * Dispatches a payment status email post-commit and records idempotency flags
 * via `markSent`. Swallows transport errors with structured logging.
 */
export async function dispatchPaymentStatusEmail(params: {
  entityId: string;
  status: PaymentEmailStatus;
  recipientEmail: string;
  recipientName: string;
  target: PaymentStatusEmailTarget;
  teamName?: string;
  utrNumber?: string;
  rejectionReason?: string;
  requestId: string;
  markSent: (sentAt: Date) => Promise<void>;
}): Promise<Date | null> {
  const { subject, text, html } = buildPaymentStatusEmailContent({
    status: params.status,
    recipientName: params.recipientName,
    ...(params.teamName ? { teamName: params.teamName } : {}),
    target: params.target,
    ...(params.utrNumber ? { utrNumber: params.utrNumber } : {}),
    ...(params.rejectionReason
      ? { rejectionReason: params.rejectionReason }
      : {}),
  });

  try {
    await emailService.sendMail({
      to: params.recipientEmail,
      toName: params.recipientName,
      subject,
      text,
      html,
      requestId: params.requestId,
    });
    const sentAt = new Date();
    await params.markSent(sentAt);
    return sentAt;
  } catch (err) {
    getLogger().error(
      {
        err,
        requestId: params.requestId,
        entityLabel: params.target.entityLabel,
        entityId: params.entityId,
        status: params.status,
      },
      "Post-commit payment status email failed",
    );
    return null;
  }
}
