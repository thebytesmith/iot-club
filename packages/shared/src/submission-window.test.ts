import { describe, expect, it } from "vitest";
import { computeSubmissionWindowMeta } from "./utils/submission-window.js";

describe("computeSubmissionWindowMeta", () => {
  const deadline = new Date("2027-02-01T18:00:00.000Z");

  it("locks submissions and judging before X hours prior to deadline", () => {
    const now = new Date("2027-02-01T14:00:00.000Z"); // 4h before
    const meta = computeSubmissionWindowMeta({
      submissionDeadline: deadline,
      submissionOpenHoursBefore: 2,
      allowSubmissions: true,
      now,
    });
    expect(meta.isSubmissionUnlocked).toBe(false);
    expect(meta.isJudgingUnlocked).toBe(false);
    expect(meta.lockReason).toBe("before_window");
    expect(meta.unlocksAt).toBe("2027-02-01T16:00:00.000Z");
    expect(meta.isPastDeadline).toBe(false);
  });

  it("unlocks submissions and judging once within X hours of deadline", () => {
    const now = new Date("2027-02-01T16:30:00.000Z"); // 1.5h before
    const meta = computeSubmissionWindowMeta({
      submissionDeadline: deadline,
      submissionOpenHoursBefore: 2,
      allowSubmissions: true,
      now,
    });
    expect(meta.isSubmissionUnlocked).toBe(true);
    expect(meta.isJudgingUnlocked).toBe(true);
    expect(meta.lockReason).toBeNull();
    expect(meta.isPastDeadline).toBe(false);
  });

  it("locks submissions when allowSubmissions toggle is false", () => {
    const now = new Date("2027-02-01T17:00:00.000Z");
    const meta = computeSubmissionWindowMeta({
      submissionDeadline: deadline,
      submissionOpenHoursBefore: 2,
      allowSubmissions: false,
      now,
    });
    expect(meta.isSubmissionUnlocked).toBe(false);
    expect(meta.isJudgingUnlocked).toBe(true);
    expect(meta.lockReason).toBe("disabled");
  });

  it("flags isPastDeadline after submissionDeadline", () => {
    const now = new Date("2027-02-01T18:05:00.000Z");
    const meta = computeSubmissionWindowMeta({
      submissionDeadline: deadline,
      submissionOpenHoursBefore: 2,
      allowSubmissions: true,
      now,
    });
    expect(meta.isPastDeadline).toBe(true);
    expect(meta.isSubmissionUnlocked).toBe(true);
    expect(meta.isJudgingUnlocked).toBe(true);
  });
});
