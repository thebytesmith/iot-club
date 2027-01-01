import mongoose from "mongoose";
import {
  UPI_REFERENCE_ERROR,
  UPI_REFERENCE_REGEX,
  type HackathonTeamDto,
  type UserRole,
} from "@iot-club/shared";
import { withTransaction } from "../../db/connection.js";
import {
  HackathonModel,
  HackathonTeamModel,
  type IHackathon,
} from "../../db/models/hackathon.model.js";
import { UserModel } from "../../db/models/user.model.js";
import {
  mediaStorage,
  safeDeleteCloudinaryAsset,
} from "../../lib/cloudinary.js";
import {
  conflict,
  forbidden,
  notFound,
  validationError,
} from "../../lib/errors.js";
import { assertValidRasterImage } from "../../lib/image-validation.js";
import { recordAuditLog } from "../audit.service.js";
import type { RequestMeta } from "../auth.service.js";
import {
  applyPaymentVerificationTransition,
  dispatchPaymentStatusEmail,
} from "../shared/payment-verification.helper.js";
import { notifyCoreTeamPaymentPending } from "../shared/core-payment-notification.service.js";
import { buildHackathonTeamDtos } from "./hackathon-payment-queue.service.js";

export {
  exportHackathonPaymentsCsv,
  listHackathonPaymentQueue,
} from "./hackathon-payment-queue.service.js";

export async function uploadHackathonTeamPaymentScreenshot(
  actorId: string,
  hackathonId: string,
  teamId: string,
  fileBuffer: Buffer,
  meta: RequestMeta,
  utrNumber?: string,
): Promise<{
  paymentScreenshotUrl: string;
  paymentStatus: string;
  utrNumber?: string;
}> {
  assertValidRasterImage(fileBuffer);
  const [hackathon, team] = await Promise.all([
    HackathonModel.findById(hackathonId),
    HackathonTeamModel.findOne({
      _id: new mongoose.Types.ObjectId(teamId),
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
    }),
  ]);
  if (!hackathon || !team) {
    throw notFound("Hackathon team not found");
  }
  if (team.createdBy.toString() !== actorId) {
    throw forbidden("Only the team leader can upload the payment screenshot");
  }
  if (!hackathon.requiresPayment) {
    throw conflict("This hackathon does not require payment");
  }
  if (team.paymentStatus === "confirmed") {
    throw conflict("Confirmed payments cannot be modified");
  }

  const trimmedUtr = utrNumber?.trim();
  if (trimmedUtr !== undefined) {
    if (!UPI_REFERENCE_REGEX.test(trimmedUtr)) {
      throw validationError(UPI_REFERENCE_ERROR);
    }
    const duplicateUtr = await HackathonTeamModel.findOne({
      hackathonId: hackathon._id,
      _id: { $ne: team._id },
      status: { $in: ["forming", "registered"] },
      utrNumber: trimmedUtr,
      paymentStatus: {
        $in: ["awaiting_screenshot", "pending_verification", "confirmed"],
      },
    }).lean();
    if (duplicateUtr) {
      throw conflict("This UPI Transaction ID has already been used.");
    }
  }

  const previousPublicId = team.paymentScreenshot?.publicId;
  const uploaded = await mediaStorage.uploadImage(fileBuffer, "payments");

  let transitionedToPending = false;
  try {
    team.paymentScreenshot = {
      url: uploaded.url,
      publicId: uploaded.publicId,
    };
    if (trimmedUtr) {
      team.utrNumber = trimmedUtr;
    }
    if (
      team.paymentStatus === "awaiting_screenshot" ||
      team.paymentStatus === "rejected" ||
      team.paymentStatus === "flagged_hold"
    ) {
      team.paymentStatus = "pending_verification";
      team.set("rejectionReason", undefined);
      transitionedToPending = true;
    }
    await team.save();
  } catch (err) {
    await safeDeleteCloudinaryAsset(uploaded.publicId, meta.requestId);
    throw err;
  }
  if (previousPublicId && previousPublicId !== uploaded.publicId) {
    await safeDeleteCloudinaryAsset(previousPublicId, meta.requestId);
  }
  if (transitionedToPending) {
    const leader = await UserModel.findById(team.createdBy)
      .select("fullName email")
      .lean();
    await notifyCoreTeamPaymentPending({
      entityType: "hackathon",
      entityId: hackathon._id.toString(),
      recordId: team._id.toString(),
      title: hackathon.title,
      teamName: team.name,
      track: team.track,
      participantName: leader?.fullName ?? "Team Leader",
      participantEmail: leader?.email ?? "",
      utrNumber: team.utrNumber,
      feeAmount: hackathon.feeAmount,
      requestId: meta.requestId,
    });
  }
  return {
    paymentScreenshotUrl: uploaded.url,
    paymentStatus: team.paymentStatus,
    ...(team.utrNumber ? { utrNumber: team.utrNumber } : {}),
  };
}

async function sendHackathonPaymentStatusEmail(params: {
  teamId: string;
  teamName: string;
  status: "confirmed" | "rejected" | "flagged_hold";
  leaderEmail: string;
  leaderName: string;
  hackathon: IHackathon;
  utrNumber?: string;
  rejectionReason?: string;
  requestId: string;
}): Promise<Date | null> {
  return dispatchPaymentStatusEmail({
    entityId: params.teamId,
    status: params.status,
    recipientEmail: params.leaderEmail,
    recipientName: params.leaderName,
    teamName: params.teamName,
    target: {
      entityLabel: "hackathon",
      title: params.hackathon.title,
      slug: params.hackathon.slug,
      startsAt: params.hackathon.startsAt,
      venueOrMode: "Hackathon",
      feeAmount: params.hackathon.feeAmount,
      confirmationLink: params.hackathon.confirmationLink,
      confirmationLinkLabel: params.hackathon.confirmationLinkLabel,
      postRegistrationMessage: params.hackathon.postRegistrationMessage,
      contactInfo: params.hackathon.contactInfo,
    },
    ...(params.utrNumber ? { utrNumber: params.utrNumber } : {}),
    ...(params.rejectionReason
      ? { rejectionReason: params.rejectionReason }
      : {}),
    requestId: params.requestId,
    markSent: async (sentAt) => {
      await HackathonTeamModel.updateOne(
        { _id: new mongoose.Types.ObjectId(params.teamId) },
        {
          $addToSet: { statusEmailsSent: params.status },
          ...(params.status === "confirmed"
            ? { $set: { confirmationEmailSentAt: sentAt } }
            : {}),
        },
      );
    },
  });
}

export async function verifyHackathonTeamPayment(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  input: {
    action: "confirm" | "reject" | "flag_hold";
    rejectionReason?: string | undefined;
    adminNote?: string | undefined;
  },
  meta: RequestMeta,
): Promise<HackathonTeamDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden("Only core or admin staff can verify hackathon payments");
  }

  const result = await withTransaction(async (session) => {
    const hackathon = await HackathonModel.findById(hackathonId).session(
      session,
    );
    if (!hackathon) {
      throw notFound("Hackathon not found");
    }
    const team = await HackathonTeamModel.findOne({
      _id: new mongoose.Types.ObjectId(teamId),
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
    }).session(session);
    if (!team) {
      throw notFound("Hackathon team not found");
    }
    if (team.paymentStatus === "not_required") {
      throw conflict("This team does not require payment verification");
    }
    if (input.action === "confirm" && !team.paymentScreenshot?.url) {
      throw conflict(
        "Payment screenshot must be uploaded before confirming team payment",
      );
    }

    const nextStatus = await applyPaymentVerificationTransition({
      doc: team,
      action: input.action,
      actorId,
      actorRole,
      targetType: "HackathonTeam",
      auditPrefix: "HACKATHON_PAYMENT",
      rejectionReason: input.rejectionReason,
      adminNote: input.adminNote,
      meta,
      session,
    });

    const leader = await UserModel.findById(team.createdBy)
      .select("_id fullName email")
      .session(session)
      .lean();

    return { team, hackathon, leader, nextStatus };
  });

  const alreadySent = result.team.statusEmailsSent.includes(result.nextStatus);
  if (!alreadySent && result.leader?.email) {
    const sentAt = await sendHackathonPaymentStatusEmail({
      teamId: result.team._id.toString(),
      teamName: result.team.name,
      status: result.nextStatus,
      leaderEmail: result.leader.email,
      leaderName: result.leader.fullName,
      hackathon: result.hackathon,
      ...(result.team.utrNumber ? { utrNumber: result.team.utrNumber } : {}),
      ...(result.team.rejectionReason
        ? { rejectionReason: result.team.rejectionReason }
        : {}),
      requestId: meta.requestId,
    });
    if (sentAt) {
      result.team.statusEmailsSent = [
        ...result.team.statusEmailsSent,
        result.nextStatus,
      ];
      if (result.nextStatus === "confirmed") {
        result.team.confirmationEmailSentAt = sentAt;
      }
    }
  }

  const [dto] = await buildHackathonTeamDtos([result.team], {
    includePrivateForAll: true,
  });
  if (!dto) {
    throw notFound("Hackathon team not found");
  }
  return dto;
}

export async function resendHackathonPaymentConfirmationEmail(
  actorId: string,
  actorRole: UserRole,
  hackathonId: string,
  teamId: string,
  meta: RequestMeta,
): Promise<HackathonTeamDto> {
  if (actorRole !== "core" && actorRole !== "admin") {
    throw forbidden(
      "Only core or admin staff can resend hackathon confirmation emails",
    );
  }
  const [hackathon, team] = await Promise.all([
    HackathonModel.findById(hackathonId),
    HackathonTeamModel.findOne({
      _id: new mongoose.Types.ObjectId(teamId),
      hackathonId: new mongoose.Types.ObjectId(hackathonId),
    }),
  ]);
  if (!hackathon || !team) {
    throw notFound("Hackathon team not found");
  }
  if (team.paymentStatus !== "confirmed") {
    throw conflict(
      "Confirmation emails can only be resent for confirmed payments",
    );
  }

  const leader = await UserModel.findById(team.createdBy)
    .select("_id fullName email")
    .lean();
  if (leader?.email) {
    await sendHackathonPaymentStatusEmail({
      teamId: team._id.toString(),
      teamName: team.name,
      status: "confirmed",
      leaderEmail: leader.email,
      leaderName: leader.fullName,
      hackathon,
      ...(team.utrNumber ? { utrNumber: team.utrNumber } : {}),
      requestId: meta.requestId,
    });
  }

  await recordAuditLog({
    actorId,
    actorRole,
    action: "HACKATHON_PAYMENT_CONFIRMATION_RESENT",
    targetType: "HackathonTeam",
    targetId: team._id.toString(),
    requestId: meta.requestId,
    ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
    ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
  });

  const refreshed = await HackathonTeamModel.findById(team._id);
  const [dto] = await buildHackathonTeamDtos(refreshed ? [refreshed] : [team], {
    includePrivateForAll: true,
  });
  if (!dto) {
    throw notFound("Hackathon team not found");
  }
  return dto;
}
