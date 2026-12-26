import { formatDateTime } from "@iot-club/shared";
import { getEnv } from "../config/env.js";
import { escapeHtml } from "./email.service.js";

interface PaymentEmailContactInfo {
  name?: string | undefined;
  email?: string | undefined;
  phone?: string | undefined;
  socialHandle?: string | undefined;
}

export interface PaymentStatusEmailTarget {
  entityLabel: "event" | "hackathon";
  title: string;
  slug: string;
  startsAt: Date;
  venueOrMode: string;
  feeAmount?: number | null | undefined;
  communityGroupUrl?: string | undefined;
  postRegistrationMessage?: string | undefined;
  contactInfo?: PaymentEmailContactInfo | undefined;
}

/**
 * Builds subject, plain-text, and HTML content for payment status emails
 * shared across Events and Hackathons.
 */
export function buildPaymentStatusEmailContent(params: {
  status: "confirmed" | "rejected" | "flagged_hold";
  recipientName: string;
  target: PaymentStatusEmailTarget;
  teamName?: string | undefined;
  utrNumber?: string | undefined;
  rejectionReason?: string | undefined;
}): { subject: string; text: string; html: string } {
  const { status, recipientName, target, teamName, utrNumber, rejectionReason } =
    params;
  const env = getEnv();
  const baseOrigin = env.allowedCorsOrigins[0] ?? "";
  const pageUrl = `${baseOrigin}/events/${target.slug}`;
  const formattedDate = formatDateTime(target.startsAt, {
    timeZone: "Asia/Kolkata",
  });
  const safeName = escapeHtml(recipientName);
  const safeTitle = escapeHtml(target.title);
  const safeVenue = escapeHtml(target.venueOrMode);
  const safeUtr = utrNumber ? escapeHtml(utrNumber) : "N/A";
  const feeText =
    target.feeAmount != null ? `INR ${target.feeAmount.toFixed(2)}` : "Paid";
  const teamSuffix = teamName ? ` for team "${teamName}"` : "";
  const safeTeamSuffix = teamName
    ? ` for team <strong>${escapeHtml(teamName)}</strong>`
    : "";

  const contactParts: string[] = [];
  const contactHtmlParts: string[] = [];
  if (target.contactInfo?.name) {
    contactParts.push(`Organizer: ${target.contactInfo.name}`);
    contactHtmlParts.push(
      `<li><strong>Organizer:</strong> ${escapeHtml(target.contactInfo.name)}</li>`,
    );
  }
  if (target.contactInfo?.email) {
    contactParts.push(`Email: ${target.contactInfo.email}`);
    contactHtmlParts.push(
      `<li><strong>Email:</strong> ${escapeHtml(target.contactInfo.email)}</li>`,
    );
  }
  if (target.contactInfo?.phone) {
    contactParts.push(`Phone: ${target.contactInfo.phone}`);
    contactHtmlParts.push(
      `<li><strong>Phone:</strong> ${escapeHtml(target.contactInfo.phone)}</li>`,
    );
  }
  if (target.contactInfo?.socialHandle) {
    contactParts.push(`Social: ${target.contactInfo.socialHandle}`);
    contactHtmlParts.push(
      `<li><strong>Social:</strong> ${escapeHtml(target.contactInfo.socialHandle)}</li>`,
    );
  }
  const contactTextBlock =
    contactParts.length > 0
      ? ["", "Organizer Contact:", ...contactParts].join("\n")
      : "";
  const contactHtmlBlock =
    contactHtmlParts.length > 0
      ? `<p><strong>Organizer Contact:</strong></p><ul>${contactHtmlParts.join("")}</ul>`
      : "";

  if (status === "confirmed") {
    const subject = `Payment Confirmed & Registration Verified: ${target.title}`;
    const postMsgText = target.postRegistrationMessage
      ? `\nNote from Organizers: ${target.postRegistrationMessage}\n`
      : "";
    const groupText = target.communityGroupUrl
      ? `Community Group: ${target.communityGroupUrl}`
      : "";
    const pageLabel =
      target.entityLabel === "hackathon" ? "Hackathon Page" : "Event Page";
    const text = [
      `Hi ${recipientName},`,
      "",
      `Your payment (${feeText}, UPI Reference Number: ${utrNumber ?? "N/A"})${teamSuffix} for ${target.title} has been confirmed.`,
      `Date: ${formattedDate}`,
      `Venue / Mode: ${target.venueOrMode}`,
      `${pageLabel}: ${pageUrl}`,
      ...(groupText ? [groupText] : []),
      ...(postMsgText ? [postMsgText] : []),
      ...(contactTextBlock ? [contactTextBlock] : []),
      "",
      "See you there!",
      "IoT Club",
    ].join("\n");
    const html = [
      `<p>Hi ${safeName},</p>`,
      `<p>Your payment (<strong>${escapeHtml(feeText)}</strong>, UPI Reference Number: <code>${safeUtr}</code>)${safeTeamSuffix} for <strong>${safeTitle}</strong> has been confirmed.</p>`,
      `<ul>`,
      `<li><strong>Date:</strong> ${escapeHtml(formattedDate)}</li>`,
      `<li><strong>Venue / Mode:</strong> ${safeVenue}</li>`,
      `<li><strong>${pageLabel}:</strong> <a href="${escapeHtml(pageUrl)}">${escapeHtml(pageUrl)}</a></li>`,
      ...(target.communityGroupUrl
        ? [
            `<li><strong>Community Group:</strong> <a href="${escapeHtml(target.communityGroupUrl)}">${escapeHtml(target.communityGroupUrl)}</a></li>`,
          ]
        : []),
      `</ul>`,
      ...(target.postRegistrationMessage
        ? [
            `<p><strong>Note from Organizers:</strong> ${escapeHtml(target.postRegistrationMessage)}</p>`,
          ]
        : []),
      contactHtmlBlock,
      `<p>See you there!<br/>IoT Club</p>`,
    ].join("");
    return { subject, text, html };
  }

  if (status === "rejected") {
    const reasonText =
      rejectionReason ?? "Payment details could not be verified.";
    const subject = `Payment Rejected: ${target.title}`;
    const text = [
      `Hi ${recipientName},`,
      "",
      `Your payment submission (UPI Reference Number: ${utrNumber ?? "N/A"})${teamSuffix} for ${target.title} was rejected.`,
      `Reason: ${reasonText}`,
      "",
      `Next steps: upload a clear payment screenshot on the ${target.entityLabel} page (${pageUrl}) or contact the organizers.`,
      ...(contactTextBlock ? [contactTextBlock] : []),
      "",
      "IoT Club",
    ].join("\n");
    const html = [
      `<p>Hi ${safeName},</p>`,
      `<p>Your payment submission (UPI Reference Number: <code>${safeUtr}</code>)${safeTeamSuffix} for <strong>${safeTitle}</strong> was rejected.</p>`,
      `<p><strong>Reason:</strong> ${escapeHtml(reasonText)}</p>`,
      `<p><strong>Next steps:</strong> Upload an updated payment screenshot on the <a href="${escapeHtml(pageUrl)}">${target.entityLabel} page</a> or contact the organizers.</p>`,
      contactHtmlBlock,
      `<p>IoT Club</p>`,
    ].join("");
    return { subject, text, html };
  }

  const subject = `Payment On Hold for Secondary Review: ${target.title}`;
  const text = [
    `Hi ${recipientName},`,
    "",
    `Your payment submission (UPI Reference Number: ${utrNumber ?? "N/A"})${teamSuffix} for ${target.title} has been placed on hold for secondary review by our team.`,
    `We will notify you once the review is complete. Page: ${pageUrl}`,
    "",
    "IoT Club",
  ].join("\n");
  const html = [
    `<p>Hi ${safeName},</p>`,
    `<p>Your payment submission (UPI Reference Number: <code>${safeUtr}</code>)${safeTeamSuffix} for <strong>${safeTitle}</strong> has been placed on hold for secondary review.</p>`,
    `<p>We will email you as soon as the review is complete. You can check your status on the <a href="${escapeHtml(pageUrl)}">${target.entityLabel} page</a>.</p>`,
    `<p>IoT Club</p>`,
  ].join("");
  return { subject, text, html };
}
