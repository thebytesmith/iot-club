import { AlertTriangle, ExternalLink, Lock } from "lucide-react";
import {
  computeSubmissionWindowMeta,
  type EventSubmissionRequirementsDto,
  type HackathonStatus,
  type HackathonSubmissionDto,
  type HackathonTeamDto,
  type SubmissionWindowMeta,
} from "@iot-club/shared";
import { formatRelativeCountdown } from "../../../lib/countdown";
import { formatDateTime } from "../../../lib/format-date";
import {
  Button,
  Card,
  EmptyState,
  Input,
  StatusBadge,
  Textarea,
} from "../../../components/ui/Primitives";

  // Submission unlock countdown uses shared formatRelativeCountdown helper

export function HackathonSubmissionsPanel({
  hackathonStatus,
  submissionDeadline,
  submissionOpenHoursBefore,
  allowSubmissions = true,
  submissionWindowMeta,
  submissionRequirements,
  submissions,
  myTeam,
  isJudge,
  isStaff = false,
  togglingSubmissions = false,
  onToggleAllowSubmissions,
  subTitle,
  setSubTitle,
  subSummary,
  setSubSummary,
  subRepo,
  setSubRepo,
  subDemo,
  setSubDemo,
  subPitchDeck,
  setSubPitchDeck,
  submitting,
  onSubmitProject,
  onOpenEvaluate,
}: {
  hackathonStatus: HackathonStatus;
  submissionDeadline?: string | undefined;
  submissionOpenHoursBefore?: number | null | undefined;
  allowSubmissions?: boolean | undefined;
  submissionWindowMeta?: SubmissionWindowMeta | undefined;
  submissionRequirements?: EventSubmissionRequirementsDto | undefined;
  submissions: HackathonSubmissionDto[];
  myTeam: HackathonTeamDto | undefined;
  isJudge: boolean;
  isStaff?: boolean | undefined;
  togglingSubmissions?: boolean | undefined;
  onToggleAllowSubmissions?: ((next: boolean) => void) | undefined;
  subTitle: string;
  setSubTitle: (v: string) => void;
  subSummary: string;
  setSubSummary: (v: string) => void;
  subRepo: string;
  setSubRepo: (v: string) => void;
  subDemo: string;
  setSubDemo: (v: string) => void;
  subPitchDeck: string;
  setSubPitchDeck: (v: string) => void;
  submitting: boolean;
  onSubmitProject: (teamId: string) => void;
  onOpenEvaluate: (sub: HackathonSubmissionDto) => void;
}) {
  const reqs = submissionRequirements ?? {
    requireRepoUrl: true,
    requireDemoUrl: false,
    requirePitchDeckUrl: false,
  };
  const windowMeta =
    submissionWindowMeta ??
    (submissionDeadline
      ? computeSubmissionWindowMeta({
          submissionDeadline,
          submissionOpenHoursBefore,
          allowSubmissions,
        })
      : {
          isSubmissionUnlocked: allowSubmissions,
          isJudgingUnlocked: true,
          unlocksAt: null,
          isPastDeadline: false,
          lockReason: allowSubmissions ? null : ("disabled" as const),
        });
  const mySubmission = myTeam
    ? submissions.find((s) => s.teamId === myTeam.id)
    : undefined;
  const isTeamLate = Boolean(
    myTeam &&
      myTeam.status === "registered" &&
      windowMeta.isPastDeadline &&
      (!mySubmission || mySubmission.isDraft),
  );
  const canParticipantSubmit =
    Boolean(myTeam) &&
    myTeam?.status === "registered" &&
    (hackathonStatus === "in_progress" ||
      hackathonStatus === "registration_open") &&
    windowMeta.isSubmissionUnlocked;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink-primary">
          {isStaff || isJudge ? "Submissions & Judging" : "Submissions"}
        </h2>
        {isStaff && onToggleAllowSubmissions ? (
          <Button
            size="sm"
            variant={allowSubmissions ? "secondary" : "primary"}
            loading={togglingSubmissions}
            onClick={() => {
              onToggleAllowSubmissions(!allowSubmissions);
            }}
          >
            {allowSubmissions ? "Disable Submissions" : "Allow Submissions"}
          </Button>
        ) : null}
      </div>

      {isTeamLate ? (
        <div className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-bg px-3 py-2.5 text-xs text-danger-text">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">You are late</p>
            <p>
              The submission deadline has passed and your team has not submitted
              a final project yet.
            </p>
          </div>
        </div>
      ) : null}

      {!windowMeta.isSubmissionUnlocked ? (
        <div className="flex items-start gap-2 rounded-md border border-line bg-subtle px-3 py-2.5 text-xs text-ink-secondary">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            {windowMeta.lockReason === "disabled" ? (
              <p>Submissions are currently disabled by the organizers.</p>
            ) : (
              <p>
                Submissions and judging are locked until{" "}
                <span className="font-medium text-ink-primary">
                  {windowMeta.unlocksAt
                    ? formatDateTime(windowMeta.unlocksAt)
                    : `${submissionOpenHoursBefore}h before the deadline`}
                </span>
                {submissionOpenHoursBefore != null
                  ? ` (${submissionOpenHoursBefore}h before submission deadline`
                  : ""}
                {(() => {
                  const countdown = formatRelativeCountdown(windowMeta.unlocksAt);
                  if (submissionOpenHoursBefore != null) {
                    return countdown ? `, unlocks ${countdown}).` : ").";
                  }
                  return countdown ? ` (unlocks ${countdown}).` : ".";
                })()}
              </p>
            )}
          </div>
        </div>
      ) : null}

      {canParticipantSubmit ? (
        <div className="space-y-3 rounded-md border border-line bg-subtle p-3">
          <Input
            label="Project Title"
            value={subTitle}
            onChange={(e) => {
              setSubTitle(e.target.value);
            }}
          />
          <Textarea
            label="Summary"
            value={subSummary}
            onChange={(e) => {
              setSubSummary(e.target.value);
            }}
          />
          <Input
            label={`Repository URL (https://${reqs.requireRepoUrl ? ", required" : ", optional"})`}
            value={subRepo}
            onChange={(e) => {
              setSubRepo(e.target.value);
            }}
          />
          <Input
            label={`Demo URL (https://${reqs.requireDemoUrl ? ", required" : ", optional"})`}
            value={subDemo}
            onChange={(e) => {
              setSubDemo(e.target.value);
            }}
          />
          <Input
            label={`Pitch Deck URL (https://${reqs.requirePitchDeckUrl ? ", required" : ", optional"})`}
            value={subPitchDeck}
            onChange={(e) => {
              setSubPitchDeck(e.target.value);
            }}
          />
          <Button
            size="sm"
            loading={submitting}
            onClick={() => {
              onSubmitProject(myTeam.id);
            }}
          >
            Submit Project
          </Button>
        </div>
      ) : null}

      {submissions.length === 0 ? (
        <EmptyState
          title={isStaff || isJudge ? "No submissions yet" : "No submission yet"}
          description={
            isStaff || isJudge
              ? "Team prototypes and scores will appear here."
              : "Submit your project once the submission window opens."
          }
        />
      ) : (
        <div className="space-y-3">
          {submissions.map((sub) => (
            <div
              key={sub.id}
              className="rounded-md border border-line bg-surface p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-ink-primary">
                    {sub.projectTitle}
                  </p>
                  {sub.teamName ? (
                    <p className="text-xs text-ink-muted">
                      Team: {sub.teamName}
                    </p>
                  ) : null}
                </div>
                {sub.averageScore !== undefined && sub.averageScore !== null ? (
                  <StatusBadge tone="success">
                    <span className="tabular-nums">
                      {sub.averageScore} / 100
                    </span>
                  </StatusBadge>
                ) : null}
              </div>
              <p className="mt-2 text-sm text-ink-secondary">{sub.summary}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  {sub.repositoryUrl ? (
                    <a
                      href={sub.repositoryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
                    >
                      Repository{" "}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : null}
                  {sub.demoUrl ? (
                    <a
                      href={sub.demoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
                    >
                      Demo{" "}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : null}
                  {sub.pitchDeckUrl ? (
                    <a
                      href={sub.pitchDeckUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
                    >
                      Pitch Deck{" "}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
                {isJudge &&
                hackathonStatus === "judging" &&
                windowMeta.isJudgingUnlocked ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      onOpenEvaluate(sub);
                    }}
                  >
                    Score Submission
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
