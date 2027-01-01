import {
  getEligibilityDisplayLabel,
  type HackathonDto,
  type HackathonStatus,
  type HackathonTeamDto,
  type UserRole,
} from "@iot-club/shared";
import { Calendar, Check, Info, MapPin, Users } from "lucide-react";
import { formatDateTime, formatScheduleRange } from "../../../lib/format-date";
import { formatStatusLabel, statusTone } from "../../../lib/status-tone";
import {
  Button,
  Card,
  Select,
  StatusBadge,
} from "../../../components/ui/Primitives";
import { HackathonMyTeamCard } from "./HackathonMyTeamCard";

type StepperStageKey =
  | "announced"
  | "registration_open"
  | "registration_closed"
  | "in_progress"
  | "judging"
  | "results_published";

const PUBLIC_STAGES: Array<{ key: StepperStageKey; label: string }> = [
  { key: "announced", label: "Announced" },
  { key: "registration_open", label: "Registration Open" },
  { key: "registration_closed", label: "Registration Closed" },
  { key: "in_progress", label: "In Progress" },
  { key: "judging", label: "Judging" },
  { key: "results_published", label: "Results" },
];

function resolveActiveStepperStage(
  hackathon: HackathonDto,
  nowMs: number,
): StepperStageKey | null {
  switch (hackathon.status) {
    case "upcoming":
      return "announced";
    case "registration_open": {
      const regClosesMs = new Date(hackathon.registrationClosesAt).getTime();
      const startsMs = new Date(hackathon.startsAt).getTime();
      if (
        !Number.isNaN(regClosesMs) &&
        !Number.isNaN(startsMs) &&
        nowMs > regClosesMs &&
        nowMs < startsMs
      ) {
        return "registration_closed";
      }
      return "registration_open";
    }
    case "in_progress":
      return "in_progress";
    case "judging":
      return "judging";
    case "results_published":
      return "results_published";
    default:
      return null;
  }
}

const HACKATHON_TRANSITIONS: Record<HackathonStatus, HackathonStatus[]> = {
  draft: ["upcoming", "registration_open", "cancelled", "archived"],
  upcoming: ["registration_open", "cancelled", "archived"],
  registration_open: ["in_progress", "cancelled", "archived"],
  in_progress: ["judging", "cancelled", "archived"],
  judging: ["results_published", "cancelled", "archived"],
  results_published: ["archived"],
  cancelled: ["registration_open"],
  archived: [],
};

interface HackathonHeaderCardProps {
  hackathon: HackathonDto;
  compact?: boolean;
  isStaff: boolean;
  userRole: UserRole | undefined;
  deletePending: boolean;
  onOpenEdit: () => void;
  onOpenDelete: () => void;
  onSelectPhase: (phase: HackathonStatus) => void;
  myTeam: HackathonTeamDto | undefined;
  isRegistrationLocked?: boolean;
  nowMs?: number;
}

function AdminHeaderActions({
  hackathon,
  userRole,
  deletePending,
  onOpenEdit,
  onOpenDelete,
  onSelectPhase,
  compact = false,
}: {
  hackathon: HackathonDto;
  userRole: UserRole | undefined;
  deletePending: boolean;
  onOpenEdit: () => void;
  onOpenDelete: () => void;
  onSelectPhase: (phase: HackathonStatus) => void;
  compact?: boolean;
}) {
  const transitions = HACKATHON_TRANSITIONS[hackathon.status];
  return (
    <div className="flex shrink-0 flex-wrap items-end gap-2">
      {hackathon.status !== "results_published" &&
      hackathon.status !== "archived" ? (
        <Button
          variant="secondary"
          size="sm"
          className="!h-10 !min-h-10"
          onClick={onOpenEdit}
        >
          Edit Hackathon
        </Button>
      ) : null}
      {userRole === "admin" && hackathon.status === "draft" ? (
        <Button
          variant="danger"
          size="sm"
          className="!h-10 !min-h-10"
          loading={deletePending}
          onClick={onOpenDelete}
        >
          Delete Draft
        </Button>
      ) : null}
      <div className={compact ? "w-full sm:w-48" : "w-full sm:w-56"}>
        <Select
          label="Status"
          aria-label="Hackathon status"
          value={hackathon.status}
          disabled={transitions.length === 0}
          className="!h-10 !min-h-10 !py-1.5 text-sm"
          onChange={(e) => {
            const val = e.target.value as HackathonStatus;
            if (val !== hackathon.status) {
              onSelectPhase(val);
            }
          }}
        >
          <option value={hackathon.status}>
            {formatStatusLabel(hackathon.status)}
          </option>
          {transitions.map((s) => (
            <option key={s} value={s}>
              {hackathon.status === "cancelled" && s === "registration_open"
                ? "Republish"
                : formatStatusLabel(s)}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}

export function HackathonHeaderCard({
  hackathon,
  compact = false,
  isStaff,
  userRole,
  deletePending,
  onOpenEdit,
  onOpenDelete,
  onSelectPhase,
  myTeam,
  isRegistrationLocked = false,
  nowMs = Date.now(),
}: HackathonHeaderCardProps) {
  const activeStageKey = resolveActiveStepperStage(hackathon, nowMs);
  const hasPublicStepper = activeStageKey !== null;
  const scheduleRange = formatScheduleRange(
    hackathon.startsAt,
    hackathon.endsAt,
  );

  if (compact) {
    return (
      <>
        <Card className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1">
            <h1 className="truncate text-lg font-semibold tracking-tight text-ink-primary">
              {hackathon.title}
            </h1>
            <p className="text-xs text-ink-secondary tabular-nums">
              Reg. closes {formatDateTime(hackathon.registrationClosesAt)}
            </p>
          </div>
          {isStaff ? (
            <AdminHeaderActions
              hackathon={hackathon}
              userRole={userRole}
              deletePending={deletePending}
              onOpenEdit={onOpenEdit}
              onOpenDelete={onOpenDelete}
              onSelectPhase={onSelectPhase}
              compact
            />
          ) : null}
        </Card>

        {myTeam ? (
          <HackathonMyTeamCard
            team={myTeam}
            requiresPayment={hackathon.requiresPayment}
            postRegistrationMessage={hackathon.postRegistrationMessage}
            rulesUrl={hackathon.rulesUrl}
            isRegistrationLocked={isRegistrationLocked}
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      <Card className="space-y-5">
        {hackathon.banner?.url ? (
          <img
            src={hackathon.banner.url}
            alt={hackathon.banner.alt || hackathon.title}
            loading="lazy"
            className="block aspect-[16/9] max-h-80 w-full rounded-md border border-line object-cover"
          />
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {!hasPublicStepper ? (
            <StatusBadge tone={statusTone(hackathon.status)}>
              {formatStatusLabel(hackathon.status)}
            </StatusBadge>
          ) : null}
          <StatusBadge
            tone={hackathon.eligibility === "open" ? "success" : "info"}
          >
            {getEligibilityDisplayLabel(hackathon)}
          </StatusBadge>
          {hackathon.requiresPayment && hackathon.feeAmount != null ? (
            <StatusBadge tone="accent">
              <span className="tabular-nums">₹{hackathon.feeAmount}</span>
            </StatusBadge>
          ) : (
            <StatusBadge tone="neutral">Free entry</StatusBadge>
          )}
        </div>

        <div className="space-y-3">
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
            {hackathon.title}
          </h1>
          <p className="max-w-3xl whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
            {hackathon.description}
          </p>
          {hackathon.eligibilityNote?.trim() ? (
            <div className="flex items-start gap-2.5 rounded-md border border-line bg-subtle px-3.5 py-2.5 text-xs text-ink-secondary">
              <Info
                className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted"
                aria-hidden="true"
              />
              <p className="whitespace-pre-line leading-relaxed">
                <span className="font-semibold text-ink-primary">
                  Eligibility:{" "}
                </span>
                {hackathon.eligibilityNote.trim()}
              </p>
            </div>
          ) : null}
        </div>

        {(() => {
          const activeIdx = activeStageKey
            ? PUBLIC_STAGES.findIndex((s) => s.key === activeStageKey)
            : -1;
          if (activeIdx === -1) return null;
          return (
            <nav
              aria-label="Hackathon stage progress"
              className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-subtle/60 p-2"
            >
              {PUBLIC_STAGES.map((stage, idx) => {
                const isDone = idx < activeIdx;
                const isCurrent = idx === activeIdx;
                return (
                  <div
                    key={stage.key}
                    className="flex items-center gap-1.5"
                  >
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors ${
                        isCurrent
                          ? "border border-accent bg-accent-soft font-semibold text-accent-text"
                          : isDone
                            ? "font-medium text-ink-secondary"
                            : "text-ink-muted"
                      }`}
                    >
                      {isDone ? (
                        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isCurrent ? "bg-accent" : "bg-ink-muted/50"
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      {stage.label}
                    </span>
                    {idx < PUBLIC_STAGES.length - 1 ? (
                      <span
                        className="text-xs text-ink-muted/50"
                        aria-hidden="true"
                      >
                        &rsaquo;
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </nav>
          );
        })()}

        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-start gap-3 rounded-md border border-line/60 bg-subtle/40 p-3">
            <div className="rounded-md border border-line bg-surface p-2 text-ink-secondary">
              <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Schedule
              </p>
              <p className="mt-0.5 text-xs font-medium text-ink-primary tabular-nums">
                {scheduleRange.primary}
              </p>
              {scheduleRange.secondary ? (
                <p className="text-[11px] text-ink-secondary tabular-nums">
                  {scheduleRange.secondary}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-md border border-line/60 bg-subtle/40 p-3">
            <div className="rounded-md border border-line bg-surface p-2 text-ink-secondary">
              <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Reg. Closes
              </p>
              <p className="mt-0.5 text-xs font-medium text-ink-primary tabular-nums">
                {formatDateTime(hackathon.registrationClosesAt)}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-md border border-line/60 bg-subtle/40 p-3">
            <div className="rounded-md border border-line bg-surface p-2 text-ink-secondary">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Location
              </p>
              <p className="mt-0.5 text-xs font-medium text-ink-primary">
                {hackathon.venue || "TBA"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-md border border-line/60 bg-subtle/40 p-3">
            <div className="rounded-md border border-line bg-surface p-2 text-ink-secondary">
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Team Size
              </p>
              <p className="mt-0.5 text-xs font-medium text-ink-primary tabular-nums">
                {hackathon.minTeamSize}&ndash;{hackathon.maxTeamSize} members
              </p>
            </div>
          </div>
        </div>
      </Card>

      {myTeam ? (
        <HackathonMyTeamCard
          team={myTeam}
          requiresPayment={hackathon.requiresPayment}
          postRegistrationMessage={hackathon.postRegistrationMessage}
          rulesUrl={hackathon.rulesUrl}
          isRegistrationLocked={isRegistrationLocked}
        />
      ) : null}
    </>
  );
}
