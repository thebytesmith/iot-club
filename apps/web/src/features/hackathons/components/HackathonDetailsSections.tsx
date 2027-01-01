import { useEffect, useState } from "react";
import type {
  HackathonDto,
  HackathonPrizeItemDto,
  ProblemStatementsReleaseMode,
} from "@iot-club/shared";
import {
  Award,
  CalendarClock,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Contact,
  ExternalLink,
  Mail,
  Phone,
  Tag,
} from "lucide-react";
import { Card } from "../../../components/ui/Primitives";
import { formatRelativeCountdown } from "../../../lib/countdown";
import {
  fromIstDateTimeInput,
  toIstDateTimeInput,
} from "../../../lib/date-input";
import { formatDateTime } from "../../../lib/format-date";
import { ProblemStatementsReleaseControl } from "./ProblemStatementsReleaseControl";

function renderPrizes(prizes: string | HackathonPrizeItemDto[]) {
  if (typeof prizes === "string") {
    return (
      <p className="whitespace-pre-line text-sm text-ink-secondary">
        {prizes}
      </p>
    );
  }
  return (
    <ul className="space-y-1.5 text-sm text-ink-secondary">
      {prizes.map((p, idx) => (
        <li key={idx} className="flex items-center justify-between gap-2">
          <span className="font-medium text-ink-primary">{p.place}</span>
          <span>{p.reward}</span>
        </li>
      ))}
    </ul>
  );
}

export function HackathonManageProblemStatementsCard({
  hackathon,
  savingReleaseControl = false,
  onSaveReleaseControl,
}: {
  hackathon: HackathonDto;
  savingReleaseControl?: boolean;
  onSaveReleaseControl: (payload: {
    problemStatementsReleaseMode: ProblemStatementsReleaseMode;
    problemStatementsReleaseAt: string | null;
  }) => void;
}) {
  const initialMode: ProblemStatementsReleaseMode =
    hackathon.problemStatementsReleaseMode ??
    hackathon.problemStatementsMeta?.releaseMode ??
    "scheduled";
  const initialInput = toIstDateTimeInput(hackathon.problemStatementsReleaseAt);

  const [releaseMode, setReleaseMode] =
    useState<ProblemStatementsReleaseMode>(initialMode);
  const [releaseAtInput, setReleaseAtInput] = useState(initialInput);

  useEffect(() => {
    setReleaseMode(
      hackathon.problemStatementsReleaseMode ??
        hackathon.problemStatementsMeta?.releaseMode ??
        "scheduled",
    );
    setReleaseAtInput(toIstDateTimeInput(hackathon.problemStatementsReleaseAt));
  }, [
    hackathon.id,
    hackathon.problemStatementsReleaseMode,
    hackathon.problemStatementsMeta?.releaseMode,
    hackathon.problemStatementsReleaseAt,
  ]);

  const isReleaseDirty =
    releaseMode !== initialMode ||
    (releaseMode === "scheduled" && releaseAtInput !== initialInput);
  const hasProblems = Boolean(
    hackathon.problemStatements && hackathon.problemStatements.length > 0,
  );

  return (
    <Card className="space-y-3">
      <h2 className="text-base font-semibold text-ink-primary">
        Problem Statements Release
      </h2>
      <ProblemStatementsReleaseControl
        mode={releaseMode}
        onModeChange={setReleaseMode}
        releaseAtInput={releaseAtInput}
        onReleaseAtInputChange={setReleaseAtInput}
        startsAtIso={hackathon.startsAt}
        hasDrafts={hasProblems}
        isDirty={isReleaseDirty}
        saving={savingReleaseControl}
        onSave={() => {
          onSaveReleaseControl({
            problemStatementsReleaseMode: releaseMode,
            problemStatementsReleaseAt:
              releaseMode === "scheduled"
                ? fromIstDateTimeInput(releaseAtInput)
                : null,
          });
        }}
      />
    </Card>
  );
}

export function HackathonDetailsSections({
  hackathon,
  isStaff = false,
  showReleaseControl = true,
  savingReleaseControl = false,
  onSaveReleaseControl,
  nowMs = Date.now(),
}: {
  hackathon: HackathonDto;
  isStaff?: boolean;
  showReleaseControl?: boolean;
  savingReleaseControl?: boolean;
  onSaveReleaseControl?: (payload: {
    problemStatementsReleaseMode: ProblemStatementsReleaseMode;
    problemStatementsReleaseAt: string | null;
  }) => void;
  nowMs?: number;
}) {
  const initialMode: ProblemStatementsReleaseMode =
    hackathon.problemStatementsReleaseMode ??
    hackathon.problemStatementsMeta?.releaseMode ??
    "scheduled";
  const initialInput = toIstDateTimeInput(hackathon.problemStatementsReleaseAt);

  const [releaseMode, setReleaseMode] =
    useState<ProblemStatementsReleaseMode>(initialMode);
  const [releaseAtInput, setReleaseAtInput] = useState(initialInput);

  useEffect(() => {
    setReleaseMode(
      hackathon.problemStatementsReleaseMode ??
        hackathon.problemStatementsMeta?.releaseMode ??
        "scheduled",
    );
    setReleaseAtInput(toIstDateTimeInput(hackathon.problemStatementsReleaseAt));
  }, [
    hackathon.id,
    hackathon.problemStatementsReleaseMode,
    hackathon.problemStatementsMeta?.releaseMode,
    hackathon.problemStatementsReleaseAt,
  ]);

  const isReleaseDirty =
    releaseMode !== initialMode ||
    (releaseMode === "scheduled" && releaseAtInput !== initialInput);

  const hasTracks = Boolean(hackathon.tracks && hackathon.tracks.length > 0);
  const hasSchedule = Boolean(
    hackathon.schedule && hackathon.schedule.length > 0,
  );
  const hasProblems = Boolean(
    hackathon.problemStatements && hackathon.problemStatements.length > 0,
  );
  const showProblemsPanel =
    hasProblems ||
    (showReleaseControl && isStaff && Boolean(onSaveReleaseControl));
  const hasPrizes = Boolean(
    hackathon.prizes &&
      (typeof hackathon.prizes === "string"
        ? hackathon.prizes.trim().length > 0
        : hackathon.prizes.length > 0),
  );
  const hasContact = Boolean(
    hackathon.contactInfo &&
      (hackathon.contactInfo.name ||
        hackathon.contactInfo.email ||
        hackathon.contactInfo.phone ||
        hackathon.contactInfo.socialHandle),
  );
  const hasRules = Boolean(
    hackathon.rulesUrl || hackathon.submissionRequirements,
  );
  const singleColCount = [
    hasTracks,
    hasPrizes,
    hasRules,
    hasContact,
  ].filter(Boolean).length;
  const spanContact = hasContact && singleColCount % 2 === 1;

  const timelineMilestones = [
    {
      key: "reg-open",
      label: "Registration Opens",
      at: hackathon.registrationOpensAt,
    },
    {
      key: "reg-close",
      label: "Registration Closes",
      at: hackathon.registrationClosesAt,
    },
    ...(hackathon.problemStatementsMeta?.releaseAt ||
    hackathon.problemStatementsReleaseAt
      ? [
          {
            key: "ps-release",
            label: "Problem Statements Release",
            at: (hackathon.problemStatementsMeta?.releaseAt ??
              hackathon.problemStatementsReleaseAt) as string,
          },
        ]
      : []),
    {
      key: "starts",
      label: "Hackathon Starts",
      at: hackathon.startsAt,
    },
    ...(hackathon.submissionWindowMeta?.unlocksAt
      ? [
          {
            key: "sub-unlock",
            label: "Submissions & Judging Unlock",
            at: hackathon.submissionWindowMeta.unlocksAt,
          },
        ]
      : []),
    {
      key: "sub-deadline",
      label: "Submission Deadline",
      at: hackathon.submissionDeadline,
    },
    {
      key: "ends",
      label: "Hackathon Ends",
      at: hackathon.endsAt,
    },
  ]
    .map((m) => ({
      ...m,
      ms: new Date(m.at).getTime(),
    }))
    .filter((m) => !Number.isNaN(m.ms))
    .sort((a, b) => a.ms - b.ms);

  const nextMilestoneIndex = timelineMilestones.findIndex(
    (m) => m.ms > nowMs,
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {timelineMilestones.length > 0 ? (
        <Card className="space-y-3 lg:col-span-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <CalendarClock
              className="h-4 w-4 text-ink-secondary"
              aria-hidden="true"
            />
            Hackathon Timeline
          </h2>
          <ol className="flex flex-col gap-0 lg:flex-row lg:items-stretch">
            {timelineMilestones.map((item, idx) => {
              const isPast = item.ms <= nowMs;
              const isNext = idx === nextMilestoneIndex;
              const isLast = idx === timelineMilestones.length - 1;
              const isLeadingToNext = idx + 1 === nextMilestoneIndex;
              const isCompletedConnector = isPast && !isLeadingToNext;
              const isInProgressConnector = isPast && isLeadingToNext;
              const formatted = formatDateTime(item.at);
              const commaIdx = formatted.indexOf(", ");
              const datePart =
                commaIdx >= 0 ? formatted.slice(0, commaIdx) : formatted;
              const timePart =
                commaIdx >= 0 ? formatted.slice(commaIdx + 2) : null;
              return (
                <li
                  key={item.key}
                  className="relative flex flex-1 gap-3 pb-4 last:pb-0 lg:flex-col lg:items-center lg:gap-2 lg:px-1.5 lg:pb-0"
                >
                  {!isLast ? (
                    <>
                      <span
                        aria-hidden="true"
                        className={`absolute top-5 left-[9px] h-[calc(100%-20px)] lg:hidden ${
                          isInProgressConnector
                            ? "w-0 border-l-[1.5px] border-dashed border-emerald-600/75 dark:border-l dark:border-accent/70"
                            : isCompletedConnector
                              ? "w-px bg-emerald-600 dark:bg-emerald-400/50"
                              : "w-px bg-black/20 dark:bg-line"
                        }`}
                      />
                      <span
                        aria-hidden="true"
                        className={`hidden lg:block lg:absolute lg:top-[9px] lg:left-1/2 lg:w-full ${
                          isInProgressConnector
                            ? "h-0 border-t-[1.5px] border-dashed border-emerald-600/75 dark:border-t dark:border-accent/70"
                            : isCompletedConnector
                              ? "h-px bg-emerald-600 dark:bg-emerald-400/50"
                              : "h-px bg-black/20 dark:bg-line"
                        }`}
                      />
                    </>
                  ) : null}
                  <div className="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface">
                    {isPast ? (
                      <CheckCircle2
                        className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : isNext ? (
                      <span
                        className="flex h-4 w-4 items-center justify-center rounded-full border-2 border-emerald-700 bg-surface ring-4 ring-emerald-600/15 dark:border-accent dark:bg-accent-soft dark:ring-0"
                        aria-hidden="true"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-700 dark:bg-accent" />
                      </span>
                    ) : (
                      <Circle
                        className="h-4 w-4 text-ink-muted"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div
                    className={`flex min-w-0 flex-1 flex-col justify-between rounded-md border p-2.5 lg:w-full ${
                      isNext
                        ? "border-[1.5px] border-line-strong bg-accent-soft shadow-none dark:border dark:border-accent"
                        : isPast
                          ? "border-line bg-subtle/70"
                          : "border-line bg-subtle"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <p
                        className={`text-xs font-semibold leading-snug ${
                          isNext ? "text-accent-text" : "text-ink-primary"
                        }`}
                      >
                        {item.label}
                      </p>
                      {isNext ? (
                        <span className="shrink-0 rounded border border-emerald-800/30 bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-inverse dark:border-transparent">
                          Next
                          {(() => {
                            const rel = formatRelativeCountdown(item.at, nowMs);
                            return rel ? ` · ${rel}` : "";
                          })()}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1.5 text-xs text-ink-secondary tabular-nums">
                      <p>{datePart}</p>
                      {timePart ? (
                        <p className="whitespace-nowrap">{timePart}</p>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      ) : null}
      {hasTracks ? (
        <Card className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <Tag className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            Tracks
          </h2>
          <div className="flex flex-wrap gap-2">
            {(hackathon.tracks ?? []).map((track) => (
              <span
                key={track}
                className="rounded-md border border-line bg-subtle px-2.5 py-1 text-xs font-medium text-ink-primary"
              >
                {track}
              </span>
            ))}
          </div>
        </Card>
      ) : null}

      {hasPrizes ? (
        <Card className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <Award className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            Prizes
          </h2>
          {hackathon.prizes ? renderPrizes(hackathon.prizes) : null}
        </Card>
      ) : null}

      {hasSchedule ? (
        <Card className="space-y-3 lg:col-span-2">
          <h2 className="text-sm font-semibold text-ink-primary">Schedule</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {(hackathon.schedule ?? []).map((slot, idx) => (
              <div
                key={`${slot.time}-${idx}`}
                className="rounded-md border border-line bg-subtle p-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-accent-text tabular-nums">
                  {slot.time}
                </p>
                <p className="mt-0.5 font-semibold text-ink-primary">
                  {slot.title}
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-ink-secondary">
                  {slot.detail}
                </p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {showProblemsPanel ? (
        <Card className="space-y-3 lg:col-span-2">
          <h2 className="text-sm font-semibold text-ink-primary">
            Problem Statements
          </h2>
          {showReleaseControl && isStaff && onSaveReleaseControl ? (
            <ProblemStatementsReleaseControl
              mode={releaseMode}
              onModeChange={setReleaseMode}
              releaseAtInput={releaseAtInput}
              onReleaseAtInputChange={setReleaseAtInput}
              startsAtIso={hackathon.startsAt}
              hasDrafts={hasProblems}
              isDirty={isReleaseDirty}
              saving={savingReleaseControl}
              onSave={() => {
                onSaveReleaseControl({
                  problemStatementsReleaseMode: releaseMode,
                  problemStatementsReleaseAt:
                    releaseMode === "scheduled"
                      ? fromIstDateTimeInput(releaseAtInput)
                      : null,
                });
              }}
            />
          ) : null}
          {hasProblems ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {(hackathon.problemStatements ?? []).map((ps, idx) => (
                <div
                  key={idx}
                  className="rounded-md border border-line bg-subtle p-3"
                >
                  <span className="text-xs font-medium uppercase tracking-wide text-accent-text">
                    {ps.track}
                  </span>
                  <p className="mt-0.5 font-semibold text-ink-primary">
                    {ps.title}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm text-ink-secondary">
                    {ps.description}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              No problem statements drafted yet.
            </p>
          )}
        </Card>
      ) : null}

      {hackathon.rulesUrl || hackathon.submissionRequirements ? (
        <Card className="space-y-3">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <ClipboardCheck
              className="h-4 w-4 text-ink-secondary"
              aria-hidden="true"
            />
            {hackathon.rulesUrl
              ? "Rules & Submission Requirements"
              : "Submission Requirements"}
          </h2>
          {hackathon.submissionRequirements ? (
            <ul className="divide-y divide-line rounded-md border border-line bg-subtle/40 text-xs">
              {[
                {
                  label: "Repository URL",
                  required: hackathon.submissionRequirements.requireRepoUrl,
                },
                {
                  label: "Demo URL",
                  required: hackathon.submissionRequirements.requireDemoUrl,
                },
                {
                  label: "Pitch Deck URL",
                  required:
                    hackathon.submissionRequirements.requirePitchDeckUrl,
                },
              ].map((req) => (
                <li
                  key={req.label}
                  className="flex items-center justify-between gap-3 px-3 py-2"
                >
                  <span className="font-medium text-ink-primary">
                    {req.label}
                  </span>
                  <span
                    className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium leading-none ${
                      req.required
                        ? "border-accent/40 bg-accent-soft text-accent-text"
                        : "border-line bg-surface text-ink-secondary"
                    }`}
                  >
                    {req.required ? "Required" : "Optional"}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {hackathon.rulesUrl ? (
            <a
              href={hackathon.rulesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-text hover:underline"
            >
              Read Official Rules
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </Card>
      ) : null}

      {hasContact ? (
        <Card className={`space-y-2 ${spanContact ? "lg:col-span-2" : ""}`}>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <Contact
              className="h-4 w-4 text-ink-secondary"
              aria-hidden="true"
            />
            Organizer Contact
          </h2>
          <div
            className={
              spanContact
                ? "flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-secondary"
                : "space-y-1.5 text-sm text-ink-secondary"
            }
          >
            {hackathon.contactInfo?.name ? (
              <p className="font-medium text-ink-primary">
                {hackathon.contactInfo.name}
              </p>
            ) : null}
            {hackathon.contactInfo?.email ? (
              <p className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <a
                  href={`mailto:${hackathon.contactInfo.email}`}
                  className="hover:text-ink-primary hover:underline"
                >
                  {hackathon.contactInfo.email}
                </a>
              </p>
            ) : null}
            {hackathon.contactInfo?.phone ? (
              <p className="flex items-center gap-1.5 tabular-nums">
                <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <a
                  href={`tel:${hackathon.contactInfo.phone.replace(/\s+/g, "")}`}
                  className="hover:text-ink-primary hover:underline"
                >
                  {hackathon.contactInfo.phone}
                </a>
              </p>
            ) : null}
            {hackathon.contactInfo?.socialHandle ? (
              hackathon.contactInfo.socialHandle.trim().startsWith("@") ? (
                <p className="flex items-center gap-1.5">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      fill="currentColor"
                      d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7Zm5 3.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 0 1 12 7.5Zm0 2A2.5 2.5 0 1 0 14.5 12 2.5 2.5 0 0 0 12 9.5Zm4.75-3.25a1 1 0 1 1-1 1 1 1 0 0 1 1-1Z"
                    />
                  </svg>
                  <a
                    href={`https://instagram.com/${hackathon.contactInfo.socialHandle.trim().slice(1)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-ink-primary hover:underline"
                  >
                    {hackathon.contactInfo.socialHandle.trim()}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </p>
              ) : (
                <p>{hackathon.contactInfo.socialHandle}</p>
              )
            ) : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
