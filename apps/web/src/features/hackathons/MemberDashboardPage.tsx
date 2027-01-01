import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { MemberDashboardDto } from "@iot-club/shared";
import {
  ArrowRight,
  Award,
  Calendar,
  CheckSquare,
  FolderGit2,
  Megaphone,
  Terminal,
  Trophy,
  Users,
} from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { formatStatusLabel, statusTone } from "../../lib/status-tone";
import { buttonClasses } from "../../components/ui/button-classes";
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";
import { getPaymentStatusDisplay } from "../../utils/paymentStatus";

export function MemberDashboardPage() {
  const { user } = useAuth();
  const firstName = user?.fullName.trim().split(/\s+/)[0];

  const dashboardQuery = useQuery({
    queryKey: ["member-dashboard"],
    queryFn: async () =>
      (await apiRequest<MemberDashboardDto>("/dashboard/member")).data,
  });

  if (dashboardQuery.isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          {firstName ? `Welcome back, ${firstName}` : "Member Dashboard"}
        </h1>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-4">
              <LoadingSkeleton rows={2} />
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <LoadingSkeleton rows={3} />
          </Card>
          <Card>
            <LoadingSkeleton rows={3} />
          </Card>
        </div>
      </div>
    );
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            {firstName ? `Welcome back, ${firstName}` : "Member Dashboard"}
          </h1>
        </div>
        <ErrorBanner
          message={
            dashboardQuery.error instanceof ApiClientError
              ? dashboardQuery.error.message
              : "Failed to load member dashboard."
          }
          onRetry={() => {
            void dashboardQuery.refetch();
          }}
        />
      </div>
    );
  }

  const {
    kpis,
    hackathons,
    upcomingEvents,
    latestAnnouncements,
    miniLeaderboard,
  } = dashboardQuery.data;

  const hasUnread = kpis.unreadAnnouncementsCount > 0;
  const hasMyTeams = hackathons.myTeams.length > 0;
  const hasOpenHackathons = hackathons.openHackathons.length > 0;
  const hasRegisteredEvents = upcomingEvents.registered.length > 0;
  const hasOpenEvents = upcomingEvents.openSuggestions.length > 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
        {firstName ? `Welcome back, ${firstName}` : "Member Dashboard"}
      </h1>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link
          to="/dashboard/points"
          className="dash-card--interactive group flex flex-col justify-between rounded-lg p-4"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
            <span>Points</span>
            <Award className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-xl font-bold text-ink-primary tabular-nums">
              {kpis.points} pts
            </span>
            <span className="text-xs font-semibold text-ink-secondary tabular-nums">
              {kpis.rank != null ? `#${kpis.rank}` : "—"}
            </span>
          </div>
        </Link>

        <Link
          to="/dashboard/attendance"
          className="dash-card--interactive group flex flex-col justify-between rounded-lg p-4"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
            <span>Attendance</span>
            <CheckSquare
              className="h-4 w-4 text-ink-muted"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-xl font-bold text-ink-primary tabular-nums">
              {kpis.attendance.attendedCount}/{kpis.attendance.totalSessions}
            </span>
            <span className="text-xs font-semibold text-ink-secondary tabular-nums">
              {kpis.attendance.percentage != null
                ? `${kpis.attendance.percentage}%`
                : "—"}
            </span>
          </div>
        </Link>

        <Link
          to="/dashboard/projects"
          className="dash-card--interactive group flex flex-col justify-between rounded-lg p-4"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
            <span>Projects</span>
            <FolderGit2 className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-xl font-bold text-ink-primary tabular-nums">
              {kpis.projectsCount}
            </span>
            <span className="text-xs font-medium text-ink-secondary">
              Active
            </span>
          </div>
        </Link>

        <Link
          to="/dashboard/announcements"
          className={`dash-card--interactive group flex flex-col justify-between rounded-lg p-4 ${
            hasUnread
              ? "border-warning-border bg-warning-bg/30"
              : "bg-surface"
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
            <span className="flex items-center gap-1.5">
              <span>Announcements</span>
              {hasUnread ? (
                <span
                  className="h-2 w-2 rounded-full bg-amber-600 dark:bg-amber-300"
                  aria-hidden="true"
                />
              ) : null}
            </span>
            <Megaphone className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-xl font-bold text-ink-primary tabular-nums">
              {kpis.unreadAnnouncementsCount}
            </span>
            <span className="text-xs font-medium text-ink-secondary">
              {hasUnread ? "Unread" : "Clear"}
            </span>
          </div>
        </Link>
      </div>

      {/* Priority Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
        <Card className="flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-primary">
              {hasMyTeams ? (
                <Users
                  className="h-4 w-4 text-ink-secondary"
                  aria-hidden="true"
                />
              ) : (
                <Terminal
                  className="h-4 w-4 text-ink-secondary"
                  aria-hidden="true"
                />
              )}
              {hasMyTeams ? "Hackathon Team" : "Active Hackathons"}
            </h2>
            <Link
              to="/dashboard/hackathons"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {hasMyTeams ? (
            <div className="space-y-3">
              {hackathons.myTeams.map((team) => {
                const isForming = team.status === "forming";
                const isConfirmed =
                  team.status === "registered" &&
                  (!team.requiresPayment || team.paymentStatus === "confirmed");
                const teamTone = isConfirmed
                  ? "success"
                  : isForming || team.paymentStatus === "pending_verification"
                    ? "warning"
                    : statusTone(team.status);
                const teamStatusLabel = isForming
                  ? "Forming"
                  : team.requiresPayment && team.paymentStatus !== "confirmed"
                    ? "Submitted"
                    : "Registered";
                const paymentDisplay =
                  team.requiresPayment &&
                  team.paymentStatus &&
                  team.paymentStatus !== "not_required"
                    ? getPaymentStatusDisplay(team.paymentStatus)
                    : null;
                const hideRedundantRegisteredChip =
                  paymentDisplay?.label === "Confirmed" &&
                  teamStatusLabel === "Registered";
                const deadlineLine = isConfirmed
                  ? `Due ${formatDateTime(team.submissionDeadline)}`
                  : `Closes ${formatDateTime(team.registrationClosesAt)}`;

                return (
                  <div
                    key={team.teamId}
                    className="space-y-3 rounded-lg border border-line bg-subtle/40 p-3.5"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-0.5">
                        <h3 className="truncate text-sm font-semibold text-ink-primary">
                          {team.teamName}
                        </h3>
                        <p className="text-xs text-ink-secondary">
                          {team.hackathonTitle}
                        </p>
                      </div>

                      <Link
                        to={`/dashboard/hackathons/${team.hackathonId}`}
                        className={buttonClasses({
                          variant: "primary",
                          size: "sm",
                        })}
                      >
                        {isForming ? "Finish Setup" : "Open Hub"}
                        <ArrowRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!hideRedundantRegisteredChip ? (
                        <StatusBadge tone={teamTone}>
                          {teamStatusLabel}
                        </StatusBadge>
                      ) : null}
                      {paymentDisplay ? (
                        <StatusBadge tone={paymentDisplay.tone}>
                          {paymentDisplay.label}
                        </StatusBadge>
                      ) : null}
                      {team.track ? (
                        <StatusBadge tone="neutral">{team.track}</StatusBadge>
                      ) : null}
                      {team.projectType ? (
                        <StatusBadge tone="neutral">
                          {team.projectType}
                        </StatusBadge>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs text-ink-secondary">
                      <span className="tabular-nums">{deadlineLine}</span>
                      <span
                        title={`${team.memberCount} members`}
                        aria-label={`${team.memberCount} team members`}
                        className="inline-flex items-center gap-1 font-medium text-ink-primary tabular-nums"
                      >
                        <Users
                          className="h-3.5 w-3.5 text-ink-muted"
                          aria-hidden="true"
                        />
                        {team.memberCount}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : hasOpenHackathons ? (
            <div className="space-y-3">
              {hackathons.openHackathons.map((hack) => (
                <div
                  key={hack.id}
                  className="flex flex-col gap-3 rounded-lg border border-line p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink-primary">
                        {hack.title}
                      </span>
                      <StatusBadge tone={statusTone(hack.status)}>
                        {formatStatusLabel(hack.status)}
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-ink-secondary tabular-nums">
                      Closes {formatDateTime(hack.registrationClosesAt)}
                    </p>
                  </div>
                  <Link
                    to={`/dashboard/hackathons/${hack.id}`}
                    className={buttonClasses({ variant: "primary", size: "sm" })}
                  >
                    Register Team
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              className="py-6"
              icon={Terminal}
              title="No active hackathons"
            />
          )}
        </Card>

        <Card className="flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-primary">
              <Calendar
                className="h-4 w-4 text-ink-secondary"
                aria-hidden="true"
              />
              Upcoming Events
            </h2>
            <Link
              to={
                hasRegisteredEvents
                  ? "/dashboard/registrations"
                  : "/dashboard/events"
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
            >
              {hasRegisteredEvents ? "View All" : "Browse Events"}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {hasRegisteredEvents ? (
            <div className="space-y-3">
              {upcomingEvents.registered.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col gap-3 rounded-lg border border-line p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/dashboard/events/${ev.id}`}
                        className="font-semibold text-ink-primary hover:underline"
                      >
                        {ev.title}
                      </Link>
                      {ev.registrationStatus ? (
                        <StatusBadge tone={statusTone(ev.registrationStatus)}>
                          {formatStatusLabel(ev.registrationStatus)}
                        </StatusBadge>
                      ) : null}
                    </div>
                    <p className="text-xs text-ink-secondary tabular-nums">
                      {formatDateTime(ev.startsAt)} · {ev.venueOrMode}
                    </p>
                  </div>
                  <Link
                    to={`/dashboard/events/${ev.id}`}
                    className={buttonClasses({
                      variant: "secondary",
                      size: "sm",
                    })}
                  >
                    Ticket
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>
          ) : hasOpenEvents ? (
            <div className="space-y-3">
              {upcomingEvents.openSuggestions.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col gap-3 rounded-lg border border-line p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-semibold text-ink-primary">{ev.title}</p>
                    <p className="flex items-center gap-1.5 text-xs text-ink-secondary tabular-nums">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatDateTime(ev.startsAt)} · {ev.venueOrMode}
                    </p>
                  </div>
                  <Link
                    to={`/dashboard/events/${ev.id}`}
                    className={buttonClasses({ variant: "primary", size: "sm" })}
                  >
                    Register
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              className="py-6"
              icon={Calendar}
              title="No upcoming events"
            />
          )}
        </Card>
      </div>

      {/* Club & Growth Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
        <Card className="flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-primary">
              <Megaphone
                className="h-4 w-4 text-ink-secondary"
                aria-hidden="true"
              />
              Announcements
            </h2>
            <Link
              to="/dashboard/announcements"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {latestAnnouncements.length === 0 ? (
            <EmptyState
              className="py-6"
              icon={Megaphone}
              title="No announcements"
            />
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
              {latestAnnouncements.map((ann) => (
                <Link
                  key={ann.id}
                  to="/dashboard/announcements"
                  className="block bg-surface px-3.5 py-3 transition-colors hover:bg-subtle/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {!ann.isRead ? (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-accent"
                          aria-label="Unread"
                        />
                      ) : null}
                      <span className="truncate text-sm font-semibold text-ink-primary">
                        {ann.title}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
                      {formatDateTime(ann.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-ink-secondary">
                    {ann.preview}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-primary">
              <Trophy
                className="h-4 w-4 text-ink-secondary"
                aria-hidden="true"
              />
              Leaderboard
            </h2>
            <Link
              to="/dashboard/points"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {miniLeaderboard.top3.length === 0 ? (
            <EmptyState
              className="py-6"
              icon={Trophy}
              title="No leaderboard entries"
            />
          ) : (
            <div className="space-y-2">
              {miniLeaderboard.top3.map((row) => (
                <div
                  key={row.userId}
                  className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${
                    row.isCurrentUser
                      ? "border-accent bg-accent-soft/60"
                      : "border-line bg-surface"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-line bg-subtle text-xs font-bold text-ink-primary tabular-nums">
                      #{row.rank}
                    </span>
                    <span className="truncate font-medium text-ink-primary">
                      {row.fullName}
                    </span>
                    {row.isCurrentUser ? (
                      <StatusBadge tone="accent">You</StatusBadge>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-ink-primary tabular-nums">
                    {row.totalPoints} pts
                  </span>
                </div>
              ))}

              {miniLeaderboard.currentUserEntry ? (
                <div className="mt-2 border-t border-line pt-2">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-accent bg-accent-soft/60 px-3.5 py-2.5 text-sm">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-line bg-subtle text-xs font-bold text-ink-primary tabular-nums">
                        #{miniLeaderboard.currentUserEntry.rank}
                      </span>
                      <span className="truncate font-medium text-ink-primary">
                        {miniLeaderboard.currentUserEntry.fullName}
                      </span>
                      <StatusBadge tone="accent">You</StatusBadge>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-ink-primary tabular-nums">
                      {miniLeaderboard.currentUserEntry.totalPoints} pts
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
