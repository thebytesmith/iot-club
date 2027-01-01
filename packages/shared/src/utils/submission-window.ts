export interface SubmissionWindowMeta {
  isSubmissionUnlocked: boolean;
  isJudgingUnlocked: boolean;
  unlocksAt: string | null;
  isPastDeadline: boolean;
  lockReason: "disabled" | "before_window" | null;
}

/**
 * Computes whether hackathon submissions and judging are unlocked based on
 * the configured pre-deadline hour window and the organizer submission toggle.
 */
export function computeSubmissionWindowMeta(params: {
  submissionDeadline: Date | string;
  submissionOpenHoursBefore?: number | null | undefined;
  allowSubmissions?: boolean | undefined;
  now?: Date | undefined;
}): SubmissionWindowMeta {
  const now = params.now ?? new Date();
  const deadline =
    params.submissionDeadline instanceof Date
      ? params.submissionDeadline
      : new Date(params.submissionDeadline);
  const hours = params.submissionOpenHoursBefore;
  const allowSubmissions = params.allowSubmissions ?? true;

  const hasValidDeadline = !Number.isNaN(deadline.getTime());
  const unlocksAtDate =
    hasValidDeadline && hours != null && Number.isFinite(hours)
      ? new Date(deadline.getTime() - hours * 3_600_000)
      : null;

  const isBeforeWindow =
    unlocksAtDate !== null && now.getTime() < unlocksAtDate.getTime();
  const isPastDeadline =
    hasValidDeadline && now.getTime() > deadline.getTime();

  const isJudgingUnlocked = !isBeforeWindow;
  const isSubmissionUnlocked = allowSubmissions && !isBeforeWindow;
  const lockReason: SubmissionWindowMeta["lockReason"] = !allowSubmissions
    ? "disabled"
    : isBeforeWindow
      ? "before_window"
      : null;

  return {
    isSubmissionUnlocked,
    isJudgingUnlocked,
    unlocksAt: unlocksAtDate ? unlocksAtDate.toISOString() : null,
    isPastDeadline,
    lockReason,
  };
}
