import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { EventRegistrationDto, HackathonTeamDto } from "@iot-club/shared";
import { Calendar } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { statusTone } from "../../lib/status-tone";
import { buttonClasses } from "../../components/ui/button-classes";
import { getPaymentStatusDisplay } from "../../utils/paymentStatus";
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";

export function MyRegistrationsPage() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["registrations", "me"],
    queryFn: async () => {
      const res = await apiRequest<EventRegistrationDto[]>("/registrations/me");
      return res.data;
    },
  });

  const teamsQuery = useQuery({
    queryKey: ["hackathons", "teams", "me"],
    queryFn: async () =>
      (await apiRequest<HackathonTeamDto[]>("/hackathons/teams/me")).data,
    enabled: Boolean(user) && user?.role !== "admin" && user?.role !== "core",
  });

  const hasActiveTeams = (teamsQuery.data ?? []).some(
    (t) => t.status !== "cancelled",
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Event Registrations
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Your confirmed event tickets, waitlist positions, and cancellation
          history.{" "}
          {hasActiveTeams ? (
            <>
              Looking for your hackathon team?{" "}
              <Link
                to="/dashboard/hackathons"
                className="font-medium text-accent-text hover:underline"
              >
                View Hackathons &rarr;
              </Link>
            </>
          ) : null}
        </p>
      </div>

      {query.isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : query.isError ? (
        <ErrorBanner
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : "Failed to load registrations."
          }
          requestId={
            query.error instanceof ApiClientError
              ? query.error.requestId
              : undefined
          }
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : !query.data || query.data.length === 0 ? (
        <EmptyState
          variant="card"
          icon={Calendar}
          title="No event registrations yet"
          description="You have not registered for a club event yet. Hackathon teams live under Hackathons."
          action={
            <Link
              to="/dashboard/events"
              className={buttonClasses({ variant: "primary", size: "sm" })}
            >
              Browse Events
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {query.data.map((reg) => (
            <Card
              key={reg.id}
              className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <Link
                  to={`/dashboard/events/${reg.eventId}`}
                  className="text-base font-semibold text-ink-primary hover:text-accent-text hover:underline"
                >
                  {reg.event?.title ?? reg.eventId}
                </Link>
                {reg.event ? (
                  <p className="text-xs text-ink-secondary tabular-nums">
                    {formatDateTime(reg.event.startsAt)} &middot;{" "}
                    {reg.event.venue}
                  </p>
                ) : null}
                {reg.utrNumber ? (
                  <p className="font-mono text-xs text-ink-secondary tabular-nums">
                    UPI Transaction ID: {reg.utrNumber}
                  </p>
                ) : null}
                {reg.paymentStatus === "rejected" && reg.rejectionReason ? (
                  <p className="text-xs font-medium text-danger-text">
                    Rejection reason: {reg.rejectionReason}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {reg.isWalkIn ? (
                  <StatusBadge tone="info">walk-in</StatusBadge>
                ) : null}
                {reg.paymentStatus !== "not_required" ? (
                  (() => {
                    const display = getPaymentStatusDisplay(reg.paymentStatus, {
                      utrNumber: reg.utrNumber,
                      paymentScreenshotUrl: reg.paymentScreenshotUrl,
                    });
                    return (
                      <StatusBadge tone={display.tone}>
                        {display.label}
                      </StatusBadge>
                    );
                  })()
                ) : (
                  <StatusBadge tone={statusTone(reg.status)}>
                    {reg.status.replace(/_/g, " ")}
                  </StatusBadge>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
