import { describe, expect, it } from "vitest";
import { formatCompactCountdown, resolveActiveStage } from "./utils/hero-stage.js";

describe("resolveActiveStage", () => {
  const now = new Date("2026-12-28T12:00:00.000Z");

  it("prioritizes explicit custom stageEndsAt when in the future", () => {
    const result = resolveActiveStage(
      {
        targetType: "event",
        status: "published",
        registrationClosesAt: "2027-01-05T18:29:00.000Z",
        stageLabel: "Submissions close",
        stageEndsAt: "2027-01-02T12:00:00.000Z",
      },
      now,
    );

    expect(result).not.toBeNull();
    expect(result?.label).toBe("Submissions close");
    expect(result?.endsAt.toISOString()).toBe("2027-01-02T12:00:00.000Z");
  });

  it("defaults custom stage label when stageEndsAt is set without label", () => {
    const result = resolveActiveStage(
      {
        stageEndsAt: "2027-01-02T12:00:00.000Z",
      },
      now,
    );

    expect(result?.label).toBe("Current stage ends");
  });

  it("auto-derives Registration closes for open events and hackathons", () => {
    const result = resolveActiveStage(
      {
        targetType: "hackathon",
        status: "registration_open",
        registrationOpensAt: "2026-12-20T00:00:00.000Z",
        registrationClosesAt: "2027-01-05T18:29:00.000Z",
        startsAt: "2027-01-09T03:30:00.000Z",
        endsAt: "2027-01-09T12:30:00.000Z",
      },
      now,
    );

    expect(result?.label).toBe("Registration closes");
    expect(result?.endsAt.toISOString()).toBe("2027-01-05T18:29:00.000Z");
  });

  it("switches to Starts after registration closes before start", () => {
    const result = resolveActiveStage(
      {
        targetType: "event",
        status: "published",
        registrationOpensAt: "2026-12-10T00:00:00.000Z",
        registrationClosesAt: "2026-12-27T00:00:00.000Z",
        startsAt: "2027-01-09T03:30:00.000Z",
        endsAt: "2027-01-09T12:30:00.000Z",
      },
      now,
    );

    expect(result?.label).toBe("Starts");
    expect(result?.endsAt.toISOString()).toBe("2027-01-09T03:30:00.000Z");
  });

  it("returns null for ended or non-time-based items", () => {
    expect(
      resolveActiveStage(
        {
          targetType: "event",
          status: "completed",
          startsAt: "2026-12-01T00:00:00.000Z",
          endsAt: "2026-12-02T00:00:00.000Z",
        },
        now,
      ),
    ).toBeNull();

    expect(resolveActiveStage({}, now)).toBeNull();
  });
});

describe("formatCompactCountdown", () => {
  const nowMs = new Date("2026-12-28T12:00:00.000Z").getTime();

  it("formats days/hours, hours/mins, and < 1m left without negative output", () => {
    expect(
      formatCompactCountdown("2026-12-30T16:00:00.000Z", nowMs),
    ).toBe("2d 4h left");
    expect(
      formatCompactCountdown("2026-12-30T12:55:00.000Z", nowMs),
    ).toBe("2d 1h left");
    expect(
      formatCompactCountdown("2026-12-30T12:10:00.000Z", nowMs),
    ).toBe("2d left");
    expect(
      formatCompactCountdown("2026-12-28T16:18:00.000Z", nowMs),
    ).toBe("4h 18m left");
    expect(
      formatCompactCountdown("2026-12-28T16:00:00.000Z", nowMs),
    ).toBe("4h left");
    expect(
      formatCompactCountdown("2026-12-28T12:00:30.000Z", nowMs),
    ).toBe("< 1m left");
    expect(
      formatCompactCountdown("2026-12-28T11:59:00.000Z", nowMs),
    ).toBeNull();
  });
});
