import { escapeHtml } from "../services/email.service.js";

type EmailPillTone =
  | "confirmed"
  | "pending"
  | "rejected"
  | "general"
  | "info";

export interface EmailDetailRow {
  label: string;
  value: string;
  mono?: boolean;
}

interface EmailCallout {
  title: string;
  body: string;
  tone?: "default" | "highlight" | "alert";
  cta?: {
    label: string;
    href: string;
    variant?: "primary" | "secondary";
    showRawUrl?: boolean;
  };
}

interface EmailButton {
  label: string;
  href: string;
  variant?: "primary" | "secondary";
  showRawUrl?: boolean;
}

export interface PastelEmailOptions {
  pillLabel: string;
  pillTone: EmailPillTone;
  eyebrow?: string;
  heading: string;
  greeting: string;
  paragraphs: string[];
  details?: EmailDetailRow[];
  callout?: EmailCallout;
  cta?: EmailButton;
  footerNote?: string;
}

const FONT_SANS =
  "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO =
  "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

const PILL_BG: Record<EmailPillTone, string> = {
  confirmed: "#C7E2C8",
  pending: "#F2E2B6",
  rejected: "#EBB9BC",
  general: "#DDD6F3",
  info: "#CFE0F2",
};

function renderButtonHtml(button: EmailButton): string {
  const isSecondary = button.variant === "secondary";
  const bg = isSecondary ? "#F1E8D9" : "#A7C9A6";
  const ink = isSecondary ? "#1C1F26" : "#19211B";
  const safeHref = escapeHtml(button.href);
  const safeLabel = escapeHtml(button.label);

  const fallbackHtml = button.showRawUrl
    ? `<p style="margin:10px 0 0 0;font-family:${FONT_MONO};font-size:12px;line-height:1.5;color:#575D6B;word-break:break-all;">Or open directly: <a href="${safeHref}" style="color:#1C1F26;text-decoration:underline;">${safeHref}</a></p>`
    : "";

  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0;">
      <tr>
        <td align="left" bgcolor="${bg}" style="background-color:${bg};border:1.5px solid #242730;border-right:3px solid #242730;border-bottom:3px solid #242730;border-radius:6px;">
          <a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;font-family:${FONT_SANS};font-size:14px;font-weight:700;line-height:1.2;color:${ink};text-decoration:none;">
            ${safeLabel}
          </a>
        </td>
      </tr>
    </table>
    ${fallbackHtml}
  `.trim();
}

/** Escapes HTML and converts newlines (`\r\n`, `\r`, `\n`) into `<br />` for email clients. */
export function formatMultilineHtml(text: string): string {
  return escapeHtml(text.trim())
    .replace(/\r\n|\r/g, "\n")
    .replace(/\n/g, "<br />");
}

function renderDetailsTable(rows: EmailDetailRow[]): string {
  if (rows.length === 0) return "";
  const bodyRows = rows
    .map((row, idx) => {
      const borderTop =
        idx === 0 ? "" : "border-top:1px solid #D5CFC4;";
      const valueFont = row.mono ? FONT_MONO : FONT_SANS;
      return `
        <tr>
          <td valign="top" style="padding:10px 14px;${borderTop}font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#575D6B;width:36%;">
            ${escapeHtml(row.label)}
          </td>
          <td valign="top" style="padding:10px 14px;${borderTop}font-family:${valueFont};font-size:13px;font-weight:600;line-height:1.45;color:#1C1F26;word-break:break-word;">
            ${formatMultilineHtml(row.value)}
          </td>
        </tr>
      `.trim();
    })
    .join("");

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F3EEE5" style="margin:18px 0 0 0;background-color:#F3EEE5;border:1.5px solid #D5CFC4;border-radius:6px;border-collapse:separate;">
      ${bodyRows}
    </table>
  `.trim();
}

function renderCallout(callout: EmailCallout): string {
  const tone = callout.tone ?? "default";
  const bg = tone === "alert" ? "#F7EAEB" : "#F3EEE5";
  const borderColor = tone === "highlight" ? "#242730" : "#D5CFC4";
  const borderStyle =
    tone === "highlight"
      ? "border:1.5px solid #242730;border-right:3px solid #242730;border-bottom:3px solid #242730;"
      : `border:1.5px solid ${borderColor};`;

  const ctaHtml = callout.cta
    ? `<div style="margin:14px 0 0 0;">${renderButtonHtml(callout.cta)}</div>`
    : "";

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bg}" style="margin:18px 0 0 0;background-color:${bg};${borderStyle}border-radius:6px;">
      <tr>
        <td style="padding:16px 18px;">
          <p style="margin:0 0 6px 0;font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#1C1F26;">
            ${escapeHtml(callout.title)}
          </p>
          <p style="margin:0;font-family:${FONT_SANS};font-size:14px;line-height:1.55;color:#1C1F26;">
            ${formatMultilineHtml(callout.body)}
          </p>
          ${ctaHtml}
        </td>
      </tr>
    </table>
  `.trim();
}

export function renderPastelEmailHtml(options: PastelEmailOptions): string {
  const pillBg = PILL_BG[options.pillTone];
  const eyebrowHtml = options.eyebrow
    ? `<p style="margin:0 0 6px 0;font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#575D6B;">${escapeHtml(options.eyebrow)}</p>`
    : "";
  const paragraphsHtml = options.paragraphs
    .map(
      (p) =>
        `<p style="margin:12px 0 0 0;font-family:${FONT_SANS};font-size:15px;line-height:1.6;color:#1C1F26;">${formatMultilineHtml(p)}</p>`,
    )
    .join("");
  const detailsHtml = options.details
    ? renderDetailsTable(options.details)
    : "";
  const calloutHtml = options.callout ? renderCallout(options.callout) : "";
  const ctaHtml = options.cta
    ? `<div style="margin:20px 0 0 0;">${renderButtonHtml(options.cta)}</div>`
    : "";
  const footerNote =
    options.footerNote ??
    "Need help? Reply to this email or reach out to the event organizers.";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(options.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1ECE3;color:#1C1F26;font-family:${FONT_SANS};-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F1ECE3" style="background-color:#F1ECE3;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FAF7F2" style="max-width:580px;width:100%;background-color:#FAF7F2;border:2px solid #242730;border-right:4px solid #242730;border-bottom:4px solid #242730;box-shadow:4px 4px 0 #242730;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="padding:16px 22px;border-bottom:1.5px solid #242730;background-color:#FAF7F2;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle" align="left">
                    <p style="margin:0;font-family:${FONT_SANS};font-size:15px;font-weight:800;line-height:1.2;color:#1C1F26;">IoT Club</p>
                    <p style="margin:2px 0 0 0;font-family:${FONT_MONO};font-size:11px;line-height:1.3;color:#575D6B;">School of Instrumentation, DAVV</p>
                  </td>
                  <td valign="middle" align="right">
                    <span style="display:inline-block;padding:5px 10px;background-color:${pillBg};border:1px solid #242730;border-radius:4px;font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#1C1F26;">
                      ${escapeHtml(options.pillLabel)}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 22px 26px 22px;">
              ${eyebrowHtml}
              <h1 style="margin:0;font-family:${FONT_SANS};font-size:21px;font-weight:800;line-height:1.25;color:#1C1F26;">
                ${escapeHtml(options.heading)}
              </h1>
              <p style="margin:16px 0 0 0;font-family:${FONT_SANS};font-size:15px;font-weight:600;line-height:1.5;color:#1C1F26;">
                ${escapeHtml(options.greeting)}
              </p>
              ${paragraphsHtml}
              ${detailsHtml}
              ${calloutHtml}
              ${ctaHtml}
            </td>
          </tr>
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;width:100%;">
          <tr>
            <td align="center" style="padding:16px 12px 4px 12px;">
              <p style="margin:0;font-family:${FONT_MONO};font-size:11px;line-height:1.5;color:#575D6B;">
                IoT Club &bull; School of Instrumentation, DAVV
              </p>
              <p style="margin:4px 0 0 0;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:#575D6B;">
                ${escapeHtml(footerNote)}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
