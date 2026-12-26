import { getEnv } from "../config/env.js";
import { getLogger } from "../config/logger.js";

const BREVO_SMTP_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const BREVO_TIMEOUT_MS = 10_000;

export interface OutboundEmail {
  to: string;
  toName?: string;
  subject: string;
  text: string;
  html: string;
  requestId?: string;
}

export interface BrevoEmailPayload {
  sender: {
    name: string;
    email: string;
  };
  to: Array<{
    email: string;
    name: string;
  }>;
  subject: string;
  htmlContent: string;
  textContent: string;
}

export interface EmailTransportAdapter {
  sendMail(payload: OutboundEmail): Promise<void>;
}

export type BrevoTestCaptureHandler = (
  payload: BrevoEmailPayload,
  headers: Record<string, string>,
) => Promise<void> | void;

let testCaptureHandler: BrevoTestCaptureHandler | null = null;

/** Registers a test-only capture handler when NODE_ENV === "test". */
export function setEmailTestTransport(
  handler: BrevoTestCaptureHandler | null,
): void {
  const env = getEnv();
  if (env.NODE_ENV !== "test") {
    throw new Error(
      "setEmailTestTransport can only be used in test environment",
    );
  }
  testCaptureHandler = handler;
}

/** Escapes user-supplied strings before interpolating into HTML email bodies. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildBrevoPayload(input: {
  senderName: string;
  senderEmail: string;
  to: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  textContent: string;
}): BrevoEmailPayload {
  return {
    sender: {
      name: input.senderName,
      email: input.senderEmail,
    },
    to: [
      {
        email: input.to,
        name: input.toName?.trim() || input.to,
      },
    ],
    subject: input.subject,
    htmlContent: input.htmlContent,
    textContent: input.textContent,
  };
}

export const emailService: EmailTransportAdapter = {
  async sendMail(payload: OutboundEmail): Promise<void> {
    const env = getEnv();
    const senderName = env.EMAIL_FROM_NAME;
    const senderEmail = env.EMAIL_FROM_ADDRESS ?? "noreply@iotclub.local";

    const brevoPayload = buildBrevoPayload({
      senderName,
      senderEmail,
      to: payload.to,
      ...(payload.toName ? { toName: payload.toName } : {}),
      subject: payload.subject,
      htmlContent: payload.html,
      textContent: payload.text,
    });

    if (env.NODE_ENV === "test" && testCaptureHandler) {
      await testCaptureHandler(brevoPayload, {
        "api-key": env.BREVO_API_KEY ?? "",
        "content-type": "application/json",
        accept: "application/json",
      });
      return;
    }

    if (!env.EMAIL_ENABLED) {
      getLogger().info(
        {
          requestId: payload.requestId,
          to: payload.to,
          subject: payload.subject,
        },
        "Transactional email skipped because EMAIL_ENABLED=false",
      );
      return;
    }

    const apiKey = env.BREVO_API_KEY;
    if (!apiKey || !env.EMAIL_FROM_ADDRESS) {
      throw new Error(
        "BREVO_API_KEY and EMAIL_FROM_ADDRESS must be configured when EMAIL_ENABLED=true",
      );
    }

    const response = await fetch(BREVO_SMTP_ENDPOINT, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(brevoPayload),
      signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      getLogger().error(
        {
          status: response.status,
          requestId: payload.requestId,
          to: payload.to,
          subject: payload.subject,
          responseBody: errorText.slice(0, 300),
        },
        "Brevo transactional email request failed",
      );
      throw new Error(
        `Brevo email delivery failed with status ${response.status}`,
      );
    }
  },
};
