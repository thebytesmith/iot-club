import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { EventRegistrationDto } from "@iot-club/shared";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { formatDateTime } from "../../lib/format-date";
import { statusTone } from "../../lib/status-tone";
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";

export function MyRegistrationsPage() {
  const query = useQuery({
    queryKey: ["registrations", "me"],
    queryFn: async () => {
      const res = await apiRequest<EventRegistrationDto[]>("/registrations/me");
      return res.data;
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          My Registrations
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Your confirmed seats, waitlist positions, and cancellation history.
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
          title="No registrations yet"
          description="You have not registered for a club event yet."
          action={
            <Link
              to="/dashboard/events"
              className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-ink-inverse hover:bg-accent-hover"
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
                    UPI Reference Number: {reg.utrNumber}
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
                  <StatusBadge tone={statusTone(reg.paymentStatus)}>
                    {reg.paymentStatus === "pending_verification"
                      ? "pending verification"
                      : reg.paymentStatus === "rejected"
                        ? "payment rejected"
                        : reg.paymentStatus.replace(/_/g, " ")}
                  </StatusBadge>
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
