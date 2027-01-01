import { useState } from "react";
import { Link } from "react-router-dom";
import type {
  HackathonTeamDto,
  HackathonTeamRosterEntryDto,
} from "@iot-club/shared";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Users,
} from "lucide-react";
import { formatDateTime } from "../../../lib/format-date";
import { statusTone } from "../../../lib/status-tone";
import { useToast } from "../../../components/ui/toast-context";
import { buttonClasses } from "../../../components/ui/button-classes";
import { CopyButton } from "../../../components/ui/CopyButton";
import { Card, StatusBadge } from "../../../components/ui/Primitives";
import { getPaymentStatusDisplay } from "../../../utils/paymentStatus";

export function HackathonMyTeamCard({
  team,
  requiresPayment = false,
  postRegistrationMessage,
  rulesUrl,
  isRegistrationLocked = false,
  editTo,
  editLabel = "Edit Team",
  actionTo,
  actionLabel = "Open Team Hub",
  showDashboardCta = true,
  variant = "dashboard",
}: {
  team: HackathonTeamDto;
  requiresPayment?: boolean;
  postRegistrationMessage?: string | undefined;
  rulesUrl?: string | undefined;
  isRegistrationLocked?: boolean;
  editTo?: string | undefined;
  editLabel?: string;
  actionTo?: string | undefined;
  actionLabel?: string;
  showDashboardCta?: boolean;
  variant?: "dashboard" | "portal";
}) {
  const { showSuccessToast } = useToast();
  const isPortal = variant === "portal";
  const [rosterOpen, setRosterOpen] = useState(isPortal);
  const teamStatusLabel =
    requiresPayment && team.paymentStatus !== "confirmed"
      ? team.status === "registered"
        ? "Submitted"
        : "Forming"
      : team.status === "registered"
        ? "Registered"
        : "Forming";
  const paymentDisplay =
    requiresPayment &&
    team.paymentStatus &&
    team.paymentStatus !== "not_required"
      ? getPaymentStatusDisplay(team.paymentStatus, {
          utrNumber: team.utrNumber,
          paymentScreenshotUrl: team.paymentScreenshotUrl,
        })
      : null;

  const roster: HackathonTeamRosterEntryDto[] =
    team.roster.length > 0
      ? team.roster
      : [
          ...(team.leader
            ? [
                {
                  id: team.leader.id,
                  role: "leader" as const,
                  fullName: team.leader.fullName,
                  ...(team.leader.email ? { email: team.leader.email } : {}),
                  ...(team.leader.enrollmentNumber
                    ? { enrollmentNumber: team.leader.enrollmentNumber }
                    : {}),
                  checkedIn: false,
                },
              ]
            : []),
          ...team.members
            .filter((m) => m.role !== "leader" && m.status === "active")
            .map((m) => ({
              id: m.id,
              role: "member" as const,
              fullName: m.user?.fullName ?? m.userId,
              ...(m.user?.email ? { email: m.user.email } : {}),
              checkedIn: Boolean(m.checkedIn),
            })),
        ];

  const cardBody = (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Users
                className="h-4 w-4 shrink-0 text-ink-secondary"
                aria-hidden="true"
              />
              <h2
                className={
                  isPortal
                    ? "font-mono text-base font-bold text-ink-primary"
                    : "text-sm font-semibold text-ink-primary"
                }
              >
                My Team: {team.name}
              </h2>
            </div>
            {team.hackathonTitle ? (
              <p className="pl-6 text-xs text-ink-secondary">
                {team.hackathonTitle}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isPortal ? (
              <>
                <span className="brutal-pill brutal-pill--yellow whitespace-nowrap shrink-0">
                  {teamStatusLabel}
                </span>
                {paymentDisplay ? (
                  <span className="brutal-pill whitespace-nowrap shrink-0">
                    {paymentDisplay.label}
                  </span>
                ) : null}
                {team.track ? (
                  <span className="brutal-pill whitespace-nowrap shrink-0">
                    {team.track}
                  </span>
                ) : null}
                {team.projectType ? (
                  <span className="brutal-pill whitespace-nowrap shrink-0">
                    {team.projectType}
                  </span>
                ) : null}
                {team.needsPowerSocket ? (
                  <span className="brutal-pill whitespace-nowrap shrink-0">
                    Power Socket
                  </span>
                ) : null}
              </>
            ) : (
              <>
                <StatusBadge tone={statusTone(team.status)}>
                  {teamStatusLabel}
                </StatusBadge>
                {paymentDisplay ? (
                  <StatusBadge tone={paymentDisplay.tone}>
                    {paymentDisplay.label}
                  </StatusBadge>
                ) : null}
                {team.track ? (
                  <StatusBadge tone="neutral">{team.track}</StatusBadge>
                ) : null}
                {team.projectType ? (
                  <StatusBadge tone="neutral">{team.projectType}</StatusBadge>
                ) : null}
                {team.needsPowerSocket ? (
                  <StatusBadge tone="neutral">Power Socket</StatusBadge>
                ) : null}
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {rulesUrl ? (
            <a
              href={rulesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="whitespace-nowrap shrink-0 font-mono text-xs font-bold text-accent-text hover:underline"
            >
              Review Official Rules
            </a>
          ) : null}
          {editTo &&
          !isRegistrationLocked &&
          team.paymentStatus !== "confirmed" ? (
            <Link
              to={editTo}
              className={
                isPortal
                  ? "brutal-btn brutal-btn--secondary whitespace-nowrap shrink-0"
                  : buttonClasses({ variant: "secondary", size: "sm" })
              }
            >
              {editLabel}
            </Link>
          ) : null}
          {showDashboardCta && actionTo ? (
            <Link
              to={actionTo}
              className={
                isPortal
                  ? "brutal-btn whitespace-nowrap shrink-0"
                  : buttonClasses({ variant: "primary", size: "sm" })
              }
            >
              {actionLabel}
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>

      {team.status === "registered" &&
      team.hasSubmitted === false &&
      team.submissionDeadline &&
      Date.now() > new Date(team.submissionDeadline).getTime() ? (
        <div
          className={`flex items-center gap-2 px-3 py-2 text-xs text-danger-text ${
            isPortal
              ? "border-2 border-dark bg-danger-bg font-mono"
              : "rounded border border-danger-border bg-danger-bg"
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            You are late: the submission deadline has passed and your team has
            not submitted.
          </span>
        </div>
      ) : null}

      {isRegistrationLocked ? (
        <div
          className={`flex items-center gap-2 px-3 py-2 text-xs text-ink-secondary ${
            isPortal
              ? "border-2 border-dark bg-surface font-mono"
              : "rounded border border-line bg-subtle"
          }`}
        >
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Registration is closed. Team details can no longer be edited.
          </span>
        </div>
      ) : null}

      {requiresPayment && team.utrNumber ? (
        <div
          className={`flex flex-wrap items-center gap-2 font-mono text-xs text-ink-primary tabular-nums ${
            isPortal ? "border-2 border-dark bg-surface px-3 py-2" : ""
          }`}
        >
          <span className="font-bold">UPI Reference Number:</span>
          <span>{team.utrNumber}</span>
          <CopyButton
            value={team.utrNumber}
            label="Copy UPI Reference Number"
            className={isPortal ? "rounded-none border-2 border-dark" : ""}
            onCopied={() => {
              showSuccessToast("UPI Reference Number copied.");
            }}
          />
        </div>
      ) : null}

      {requiresPayment &&
      team.paymentStatus === "rejected" &&
      team.rejectionReason ? (
        <p className="text-xs text-danger-text">
          Rejection reason: {team.rejectionReason}
        </p>
      ) : null}

      {team.status === "registered" ? (
        <p className="text-xs text-ink-secondary">
          {requiresPayment
            ? team.paymentStatus === "confirmed"
              ? "Your team payment is confirmed. Submit your project before the submission deadline."
              : team.paymentStatus === "rejected"
                ? "Your payment proof was rejected. Open the Teams tab to resubmit."
                : "Your team payment is under verification."
            : "Your team is confirmed. Submit your project before the submission deadline."}
        </p>
      ) : (
        <p className="text-xs text-ink-secondary">
          {team.registrationClosesAt
            ? `Draft saved — complete your roster and payment before ${formatDateTime(team.registrationClosesAt)}.`
            : "Draft saved — complete your roster and payment before registration closes."}
        </p>
      )}

      {postRegistrationMessage &&
      team.status === "registered" &&
      (!requiresPayment || team.paymentStatus === "confirmed") ? (
        <p className="whitespace-pre-line text-xs font-medium text-ink-primary">
          {postRegistrationMessage}
        </p>
      ) : null}

      <div
        className={`bg-surface ${
          isPortal ? "border-2 border-dark p-3" : "rounded-md border border-line"
        }`}
      >
        {isPortal ? (
          <p className="mb-1.5 font-mono text-xs font-bold text-ink-primary">
            Team Roster ({roster.length} member{roster.length === 1 ? "" : "s"})
          </p>
        ) : (
          <button
            type="button"
            aria-expanded={rosterOpen}
            onClick={() => {
              setRosterOpen((prev) => !prev);
            }}
            className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-subtle/60"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink-primary">
                Team Roster ({roster.length} member
                {roster.length === 1 ? "" : "s"})
              </p>
              {!rosterOpen && roster.length > 0 ? (
                <p className="truncate text-xs text-ink-muted">
                  {roster.map((m) => m.fullName).join(", ")}
                </p>
              ) : null}
            </div>
            {rosterOpen ? (
              <ChevronUp
                className="h-4 w-4 shrink-0 text-ink-muted"
                aria-hidden="true"
              />
            ) : (
              <ChevronDown
                className="h-4 w-4 shrink-0 text-ink-muted"
                aria-hidden="true"
              />
            )}
          </button>
        )}

        {rosterOpen ? (
          <div
            className={`divide-y divide-line ${
              isPortal ? "" : "border-t border-line px-3"
            }`}
          >
            {roster.map((member) => (
              <div key={member.id} className="space-y-1 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink-primary">
                    {member.fullName}
                  </span>
                  {isPortal ? (
                    <span
                      className={`brutal-pill whitespace-nowrap shrink-0 ${
                        member.role === "leader" ? "brutal-pill--yellow" : ""
                      }`}
                    >
                      {member.role === "leader" ? "Leader" : "Teammate"}
                    </span>
                  ) : (
                    <StatusBadge
                      tone={member.role === "leader" ? "accent" : "neutral"}
                    >
                      {member.role === "leader" ? "Leader" : "Teammate"}
                    </StatusBadge>
                  )}
                  {member.checkedIn ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-success-text">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Checked in
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-ink-secondary">
                  {(() => {
                    const parts: string[] = [];
                    if (member.enrollmentNumber) parts.push(member.enrollmentNumber);
                    if (member.email) parts.push(member.email);
                    if (member.phone) parts.push(member.phone);
                    if (member.branch) parts.push(member.branch);
                    if (member.year != null) parts.push(`Year ${member.year}`);
                    if (parts.length === 0) {
                      return <span>Details on file</span>;
                    }
                    return parts.map((part, idx) => (
                      <span
                        key={`${member.id}-${idx}`}
                        className="inline-flex items-center gap-2"
                      >
                        {idx > 0 ? (
                          <span className="text-ink-muted" aria-hidden="true">
                            &middot;
                          </span>
                        ) : null}
                        <span className="break-all tabular-nums">{part}</span>
                      </span>
                    ));
                  })()}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (isPortal) {
    return (
      <article className="brutal-card brutal-card--white">{cardBody}</article>
    );
  }

  return (
    <Card className="border-success-border bg-success-bg/20">{cardBody}</Card>
  );
}
