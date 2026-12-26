import { describe, expect, it } from "vitest";
import { formatDateTime } from "./utils/format-date.js";

describe("formatDateTime", () => {
  it("formats ISO dates strictly as DD MMM YYYY, hh:mm A with no seconds", () => {
    const formatted = formatDateTime("2026-12-25T12:10:45.000Z", {
      timeZone: "Asia/Kolkata",
    });
    expect(formatted).toBe("25 Dec 2026, 05:40 PM");
  });

  it("handles midnight and noon 12-hour formatting", () => {
    expect(
      formatDateTime("2026-01-05T18:35:59.000Z", { timeZone: "Asia/Kolkata" }),
    ).toBe("06 Jan 2026, 12:05 AM");
    expect(
      formatDateTime("2026-06-15T06:30:12.000Z", { timeZone: "Asia/Kolkata" }),
    ).toBe("15 Jun 2026, 12:00 PM");
  });

  it("returns empty string for invalid or empty values", () => {
    expect(formatDateTime(null)).toBe("");
    expect(formatDateTime(undefined)).toBe("");
    expect(formatDateTime("not-a-date")).toBe("");
  });
});
