import { ExternalLink } from "lucide-react";
import type {
  EventSubmissionRequirementsDto,
  HackathonStatus,
  HackathonSubmissionDto,
  HackathonTeamDto,
} from "@iot-club/shared";
import {
  Button,
  Card,
  EmptyState,
  Input,
  StatusBadge,
  Textarea,
} from "../../../components/ui/Primitives";

export function HackathonSubmissionsPanel({
  hackathonStatus,
  submissionRequirements,
  submissions,
  myTeam,
  isJudge,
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
  submissionRequirements?: EventSubmissionRequirementsDto | undefined;
  submissions: HackathonSubmissionDto[];
  myTeam: HackathonTeamDto | undefined;
  isJudge: boolean;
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
  return (
    <Card className="space-y-4">
      <h2 className="text-base font-semibold text-ink-primary">
        Submissions &amp; Judging
      </h2>
      {myTeam &&
      myTeam.status === "registered" &&
      (hackathonStatus === "in_progress" ||
        hackathonStatus === "registration_open") ? (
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
          title="No submissions yet"
          description="Team prototypes and scores will appear here."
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
                {isJudge && hackathonStatus === "judging" ? (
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
