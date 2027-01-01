import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Download, Upload, Zap } from "lucide-react";
import {
  formatHackathonProjectType,
  type HackathonTeamDto,
} from "@iot-club/shared";
import { formatStatusLabel, statusTone } from "../../../lib/status-tone";
import { getPaymentStatusDisplay } from "../../../utils/paymentStatus";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import {
  Button,
  EmptyState,
  Input,
  Select,
  StatusBadge,
} from "../../../components/ui/Primitives";

export function TeamScreenshotPicker({
  fileName,
  compressing = false,
  onFileChange,
}: {
  fileName?: string | null;
  compressing?: boolean;
  onFileChange: (file: File | null) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-ink-primary">
        Payment Screenshot *
      </span>
      <label className="inline-flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md border border-line bg-subtle px-3 py-2 text-sm text-ink-primary transition-colors hover:bg-surface">
        <span className="inline-flex min-w-0 items-center gap-2">
          <Upload
            className="h-4 w-4 shrink-0 text-ink-secondary"
            aria-hidden="true"
          />
          <span className="truncate font-medium">
            {compressing
              ? "Uploading…"
              : (fileName ?? "Upload screenshot (JPG, PNG, WebP)")}
          </span>
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={compressing}
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            onFileChange(file);
          }}
        />
      </label>
    </div>
  );
}

export function HackathonTeamRosterList({
  teams,
  tracks = [],
  myTeamId,
  isAdmin,
  checkingInMemberId,
  onCheckInMember,
  onAdminEditTeam,
}: {
  teams: HackathonTeamDto[];
  tracks?: string[];
  myTeamId: string | undefined;
  isAdmin: boolean;
  checkingInMemberId: string | null;
  onCheckInMember: (
    teamId: string,
    memberId: string,
    checkedIn: boolean,
  ) => void;
  onAdminEditTeam?: ((team: HackathonTeamDto) => void) | undefined;
}) {
  const [teamSearch, setTeamSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "registered" | "forming" | "cancelled"
  >("all");
  const [trackFilter, setTrackFilter] = useState<string>("all");
  const [powerFilter, setPowerFilter] = useState<"all" | "yes" | "no">("all");
  const [checkInFilter, setCheckInFilter] = useState<
    "all" | "incomplete" | "complete"
  >("all");
  const [expandedTeamIds, setExpandedTeamIds] = useState<Record<string, boolean>>({});
  const [pendingBulkCheckInTeam, setPendingBulkCheckInTeam] =
    useState<HackathonTeamDto | null>(null);

  const toggleTeamExpand = (teamId: string) => {
    setExpandedTeamIds((prev) => ({ ...prev, [teamId]: !prev[teamId] }));
  };

  const availableTracks = useMemo(() => {
    const set = new Set<string>(tracks);
    for (const t of teams) {
      if (t.track) set.add(t.track);
    }
    return Array.from(set);
  }, [tracks, teams]);

  const summary = useMemo(() => {
    let registered = 0;
    let forming = 0;
    let cancelled = 0;
    let powerSockets = 0;
    let checkedIn = 0;
    let totalMembers = 0;
    for (const t of teams) {
      if (t.status === "registered") registered += 1;
      else if (t.status === "forming") forming += 1;
      else if (t.status === "cancelled") cancelled += 1;
      if (t.needsPowerSocket) powerSockets += 1;
      if (t.status === "registered") {
        const members =
          t.roster.length > 0
            ? t.roster
            : t.members.filter((m) => m.status === "active");
        totalMembers += members.length;
        checkedIn += members.filter((m) => Boolean(m.checkedIn)).length;
      }
    }
    return {
      registered,
      forming,
      cancelled,
      powerSockets,
      checkedIn,
      totalMembers,
    };
  }, [teams]);

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return teams.filter((team) => {
      if (statusFilter !== "all" && team.status !== statusFilter) {
        return false;
      }
      if (trackFilter !== "all" && team.track !== trackFilter) {
        return false;
      }
      if (powerFilter === "yes" && !team.needsPowerSocket) {
        return false;
      }
      if (powerFilter === "no" && team.needsPowerSocket) {
        return false;
      }
      if (checkInFilter !== "all") {
        const members =
          team.roster.length > 0
            ? team.roster
            : team.members.filter((m) => m.status === "active");
        const allPresent =
          members.length > 0 && members.every((m) => Boolean(m.checkedIn));
        if (checkInFilter === "complete" && !allPresent) return false;
        if (checkInFilter === "incomplete" && allPresent) return false;
      }
      if (!q) return true;
      return (
        team.name.toLowerCase().includes(q) ||
        team.track.toLowerCase().includes(q) ||
        (team.leader?.fullName ?? "").toLowerCase().includes(q) ||
        (team.leader?.email ?? "").toLowerCase().includes(q) ||
        team.roster.some(
          (m) =>
            m.fullName.toLowerCase().includes(q) ||
            (m.enrollmentNumber ?? "").toLowerCase().includes(q),
        )
      );
    });
  }, [
    teams,
    teamSearch,
    statusFilter,
    trackFilter,
    powerFilter,
    checkInFilter,
  ]);

  const handleExportTeamsCsv = () => {
    const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const headers = [
      "Team Name",
      "Status",
      "Track",
      "Project Type",
      "Power Socket",
      "Leader",
      "Leader Email",
      "Members",
      "Checked In",
      "Payment Status",
    ];
    const rows = filteredTeams.map((t) => {
      const members =
        t.roster.length > 0
          ? t.roster
          : t.members.filter((m) => m.status === "active");
      const presentCount = members.filter((m) => Boolean(m.checkedIn)).length;
      return [
        t.name,
        t.status,
        t.track,
        t.projectType ?? "",
        t.needsPowerSocket ? "Yes" : "No",
        t.leader?.fullName ?? "",
        t.leader?.email ?? "",
        String(members.length),
        `${presentCount}/${members.length}`,
        t.paymentStatus ?? "not_required",
      ]
        .map(escape)
        .join(",");
    });
    const csv = [headers.map(escape).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "hackathon-teams.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  if (teams.length === 0) {
    return (
      <EmptyState
        title="No teams formed yet"
        description="Registered hackathon teams will appear here."
      />
    );
  }

  return (
    <div className="space-y-4">
      {isAdmin ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink-primary">Teams</h2>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={handleExportTeamsCsv}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Teams CSV
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="rounded-md border border-line bg-subtle px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-muted">
                Registered
              </p>
              <p className="mt-0.5 text-base font-semibold text-[var(--kpi-success-text)] tabular-nums">
                {summary.registered}
              </p>
            </div>
            <div className="rounded-md border border-line bg-subtle px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-muted">Forming</p>
              <p className="mt-0.5 text-base font-semibold text-[var(--kpi-warning-text)] tabular-nums">
                {summary.forming}
              </p>
            </div>
            <div className="rounded-md border border-line bg-subtle px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-muted">
                Cancelled
              </p>
              <p className="mt-0.5 text-base font-semibold text-[var(--kpi-danger-text)] tabular-nums">
                {summary.cancelled}
              </p>
            </div>
            <div className="rounded-md border border-line bg-subtle px-3 py-2.5">
              <p className="text-[11px] font-medium text-ink-muted">
                Power Sockets
              </p>
              <p className="mt-0.5 text-base font-semibold text-ink-primary tabular-nums">
                {summary.powerSockets}
              </p>
            </div>
            <div className="col-span-2 rounded-md border border-line bg-subtle px-3 py-2.5 sm:col-span-1">
              <p className="text-[11px] font-medium text-ink-muted">
                Checked In
              </p>
              <p className="mt-0.5 text-base font-semibold text-ink-primary tabular-nums">
                {summary.checkedIn}/{summary.totalMembers}
              </p>
            </div>
          </div>
        </>
      ) : null}

      <div
        className={`grid grid-cols-1 items-end gap-3 ${
          isAdmin
            ? "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(200px,1.4fr)_185px_160px_160px_160px]"
            : "sm:grid-cols-4"
        }`}
      >
        <div className={isAdmin ? "" : "sm:col-span-3"}>
          <Input
            label="Search Teams"
            placeholder="Search team, track, leader, or member..."
            className="!h-10 !min-h-10"
            value={teamSearch}
            onChange={(e) => {
              setTeamSearch(e.target.value);
            }}
          />
        </div>
        <Select
          label="Status Filter"
          className="!h-10 !min-h-10"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(
              e.target.value as "all" | "registered" | "forming" | "cancelled",
            );
          }}
        >
          <option value="all">All statuses ({teams.length})</option>
          <option value="registered">Registered</option>
          <option value="forming">Forming</option>
          <option value="cancelled">Cancelled</option>
        </Select>
        {isAdmin ? (
          <>
            <Select
              label="Track Filter"
              className="!h-10 !min-h-10"
              value={trackFilter}
              onChange={(e) => {
                setTrackFilter(e.target.value);
              }}
            >
              <option value="all">All tracks</option>
              {availableTracks.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
            <Select
              label="Power Socket"
              className="!h-10 !min-h-10"
              value={powerFilter}
              onChange={(e) => {
                setPowerFilter(e.target.value as "all" | "yes" | "no");
              }}
            >
              <option value="all">All</option>
              <option value="yes">Needs Power Socket</option>
              <option value="no">No Power Socket</option>
            </Select>
            <Select
              label="Check-In Filter"
              className="!h-10 !min-h-10"
              value={checkInFilter}
              onChange={(e) => {
                setCheckInFilter(
                  e.target.value as "all" | "incomplete" | "complete",
                );
              }}
            >
              <option value="all">All check-ins</option>
              <option value="incomplete">Not checked in</option>
              <option value="complete">All present</option>
            </Select>
          </>
        ) : null}
      </div>

      {filteredTeams.length === 0 ? (
        <EmptyState
          title="No matching teams"
          description="Try a different search term or filter."
        />
      ) : (
        <div className="divide-y divide-line">
          {filteredTeams.map((team) => {
            const displayMembers: Array<{
              id: string;
              role: string;
              fullName: string;
              enrollmentNumber?: string;
              phone?: string;
              checkedIn: boolean;
            }> =
              team.roster.length > 0
                ? team.roster
                : team.members
                    .filter((m) => m.status === "active")
                    .map((m) => ({
                      id: m.id,
                      role: m.role,
                      fullName: m.user?.fullName ?? m.userId,
                      checkedIn: Boolean(m.checkedIn),
                    }));
            const showMembers =
              (isAdmin || team.id === myTeamId) && displayMembers.length > 0;
            const checkedInCount = displayMembers.filter(
              (m) => m.checkedIn,
            ).length;
            const isExpanded = isAdmin
              ? Boolean(expandedTeamIds[team.id])
              : true;
            const checkInDisabled =
              team.status === "cancelled" || team.status === "forming";
            const checkInDisabledReason =
              team.status === "cancelled"
                ? "Check-in disabled for cancelled teams"
                : team.status === "forming"
                  ? "Check-in disabled until team finishes registration"
                  : undefined;

            const paymentDisplay =
              isAdmin &&
              team.paymentStatus &&
              team.paymentStatus !== "not_required"
                ? getPaymentStatusDisplay(team.paymentStatus, {
                    utrNumber: team.utrNumber,
                    paymentScreenshotUrl: team.paymentScreenshotUrl,
                  })
                : null;

            const isCancelledPaymentConflict =
              team.status === "cancelled" &&
              team.paymentStatus === "confirmed";

            return (
              <div key={team.id} className="space-y-2 py-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      {isAdmin && showMembers ? (
                        <button
                          type="button"
                          onClick={() => {
                            toggleTeamExpand(team.id);
                          }}
                          aria-expanded={isExpanded}
                          className="inline-flex items-baseline gap-2 text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <span className="font-semibold text-ink-primary">
                            {team.name}
                          </span>
                          <span className="font-mono text-xs text-ink-muted tabular-nums">
                            {team.memberCount} member
                            {team.memberCount === 1 ? "" : "s"}
                          </span>
                        </button>
                      ) : (
                        <>
                          <span className="font-semibold text-ink-primary">
                            {team.name}
                          </span>
                          <span className="font-mono text-xs text-ink-muted tabular-nums">
                            {team.memberCount} member
                            {team.memberCount === 1 ? "" : "s"}
                          </span>
                        </>
                      )}
                    </div>
                    {isAdmin && team.leader ? (
                      <p className="truncate text-xs text-ink-secondary">
                        Leader: {team.leader.fullName}
                        {team.leader.email ? ` · ${team.leader.email}` : ""}
                      </p>
                    ) : null}
                    {team.track ||
                    team.projectType ||
                    (team.needsPowerSocket &&
                      (isAdmin || team.id === myTeamId)) ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {team.track ? (
                          <StatusBadge tone="neutral">{team.track}</StatusBadge>
                        ) : null}
                        {team.projectType ? (
                          <StatusBadge tone="neutral">
                            {formatHackathonProjectType(team.projectType)}
                          </StatusBadge>
                        ) : null}
                        {team.needsPowerSocket &&
                        (isAdmin || team.id === myTeamId) ? (
                          <StatusBadge tone="neutral">
                            <span className="inline-flex items-center gap-1">
                              <Zap className="h-3 w-3" aria-hidden="true" />
                              Power Socket
                            </span>
                          </StatusBadge>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5 lg:flex-nowrap lg:justify-end">
                    <StatusBadge tone={statusTone(team.status)}>
                      {formatStatusLabel(team.status)}
                    </StatusBadge>
                    {isCancelledPaymentConflict ? (
                      <StatusBadge tone="warning">
                        Refund Needed · Payment: Confirmed
                      </StatusBadge>
                    ) : paymentDisplay ? (
                      <StatusBadge
                        tone={
                          team.status === "cancelled"
                            ? "neutral"
                            : paymentDisplay.tone
                        }
                      >
                        {team.status === "cancelled"
                          ? `Payment: ${paymentDisplay.label}`
                          : paymentDisplay.label}
                      </StatusBadge>
                    ) : null}
                    {isAdmin && showMembers ? (
                      <span title={checkInDisabledReason}>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={checkInDisabled}
                          onClick={() => {
                            toggleTeamExpand(team.id);
                          }}
                        >
                          Check-In ({checkedInCount}/{displayMembers.length})
                          {isExpanded ? (
                            <ChevronUp
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronDown
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                        </Button>
                      </span>
                    ) : null}
                    {isAdmin && onAdminEditTeam ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          onAdminEditTeam(team);
                        }}
                      >
                        Edit
                      </Button>
                    ) : null}
                  </div>
                </div>
                {showMembers && isExpanded ? (
                  <div className="space-y-2 rounded-md border border-line bg-subtle p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-ink-secondary">
                        {isAdmin ? "Team Roster & Check-In" : "Team Members"}
                      </p>
                      {isAdmin ? (
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                            {checkedInCount}/{displayMembers.length} present
                          </span>
                          {!checkInDisabled &&
                          checkedInCount < displayMembers.length ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setPendingBulkCheckInTeam(team);
                              }}
                            >
                              Mark All Present
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                      {displayMembers.map((member) => (
                        <div
                          key={member.id}
                          className="flex items-center justify-between gap-2 rounded border border-line/60 bg-surface px-2.5 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink-primary">
                              {member.fullName}{" "}
                              <span className="font-normal text-ink-muted">
                                ({member.role})
                              </span>
                            </p>
                            {member.enrollmentNumber || member.phone ? (
                              <p className="truncate font-mono text-[11px] text-ink-secondary tabular-nums">
                                {[member.enrollmentNumber, member.phone]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            ) : null}
                          </div>
                          {isAdmin ? (
                            <span title={checkInDisabledReason}>
                              <Button
                                size="sm"
                                variant={
                                  member.checkedIn ? "secondary" : "primary"
                                }
                                disabled={checkInDisabled}
                                loading={checkingInMemberId === member.id}
                                onClick={() => {
                                  onCheckInMember(
                                    team.id,
                                    member.id,
                                    !member.checkedIn,
                                  );
                                }}
                              >
                                {member.checkedIn ? "Present" : "Mark Present"}
                              </Button>
                            </span>
                          ) : member.checkedIn ? (
                            <StatusBadge tone="success">Present</StatusBadge>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingBulkCheckInTeam)}
        title="Mark All Members Present?"
        description={`Mark all remaining members of "${pendingBulkCheckInTeam?.name ?? ""}" as checked in?`}
        confirmLabel="Mark All Present"
        tone="default"
        onConfirm={() => {
          if (!pendingBulkCheckInTeam) return;
          const members =
            pendingBulkCheckInTeam.roster.length > 0
              ? pendingBulkCheckInTeam.roster
              : pendingBulkCheckInTeam.members.filter(
                  (m) => m.status === "active",
                );
          for (const m of members) {
            if (!m.checkedIn) {
              onCheckInMember(pendingBulkCheckInTeam.id, m.id, true);
            }
          }
          setPendingBulkCheckInTeam(null);
        }}
        onCancel={() => {
          setPendingBulkCheckInTeam(null);
        }}
      />
    </div>
  );
}
