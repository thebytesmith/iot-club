import { beforeAll, describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";
import { buildPaymentStatusEmailContent } from "../src/services/payment-email.service.js";
import { formatMultilineHtml } from "../src/utils/emailLayout.js";

describe("formatMultilineHtml & payment email newlines", () => {
  beforeAll(() => {
    process.env["NODE_ENV"] = "test";
    process.env["CORS_ORIGIN"] = "http://localhost:5173";
    process.env["APP_BASE_URL"] = "http://localhost:5173";
    process.env["MONGODB_URI"] = "mongodb://127.0.0.1:27017/iot-club-test";
    process.env["JWT_ACCESS_SECRET"] =
      "test-access-secret-at-least-32-chars-long-001";
    process.env["JWT_REFRESH_SECRET"] =
      "test-refresh-secret-at-least-32-chars-long-002";
    process.env["QR_SIGNING_SECRET"] =
      "test-qr-signing-secret-at-least-32-chars-long-003";
    process.env["CLOUDINARY_CLOUD_NAME"] = "test-cloud";
    process.env["CLOUDINARY_API_KEY"] = "test-key";
    process.env["CLOUDINARY_API_SECRET"] = "test-secret";
    loadEnv(true);
  });
  it("escapes HTML and converts CRLF/LF newlines to <br />", () => {
    expect(
      formatMultilineHtml("  Line 1 <tag>\r\nLine 2 & more\n\nParagraph 2  "),
    ).toBe("Line 1 &lt;tag&gt;<br />Line 2 &amp; more<br /><br />Paragraph 2");
  });

  it("renders single newlines and blank lines in postRegistrationMessage as <br /> in HTML while keeping raw newlines in text", () => {
    const result = buildPaymentStatusEmailContent({
      status: "confirmed",
      recipientName: "Aarav",
      teamName: "Volt Squad",
      utrNumber: "123456789012",
      target: {
        entityLabel: "hackathon",
        title: "Hack The Things",
        slug: "hack-the-things",
        startsAt: new Date("2027-01-09T03:30:00.000Z"),
        venueOrMode: "IoT Lab",
        feeAmount: 200,
        postRegistrationMessage:
          "Bring:\r\n- Laptop & charger\n- Extension cord\n\nReport by 8:30 AM.",
      },
    });

    expect(result.html).toContain(
      "Bring:<br />- Laptop &amp; charger<br />- Extension cord<br /><br />Report by 8:30 AM.",
    );
    expect(result.text).toContain(
      "Bring:\r\n- Laptop & charger\n- Extension cord\n\nReport by 8:30 AM.",
    );
  });
});
