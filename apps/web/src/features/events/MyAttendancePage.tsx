import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { AttendanceDto } from "@iot-club/shared";
import { ClipboardCheck } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { formatDateTime } from "../../lib/format-date";
import { buttonClasses } from "../../components/ui/button-classes";
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";

interface AttendanceSummaryResponse {
  records: AttendanceDto[];
  presentCount: number;
  completedRegistrationsCount: number;
  attendancePercentage: number | null;
}

export function MyAttendancePage() {
  const query = useQuery({
    queryKey: ["attendance", "me"],
    queryFn: async () => {
      const res = await apiRequest<AttendanceSummaryResponse>("/attendance/me");
      return res.data;
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          My Attendance
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Verified check-in history and attendance rate across completed events.
        </p>
      </div>

      {query.isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : query.isError ? (
        <ErrorBanner
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : "Failed to load attendance."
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
      ) : !query.data ? null : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                Attendance Rate
              </p>
              <p className="mt-2 text-3xl font-semibold text-ink-primary tabular-nums">
                {query.data.attendancePercentage === null
                  ? "N/A"
                  : `${query.data.attendancePercentage}%`}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {query.data.completedRegistrationsCount === 0
                  ? "No completed events yet"
                  : "Across completed events"}
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                Events Attended
              </p>
              <p className="mt-2 text-3xl font-semibold text-ink-primary tabular-nums">
                {query.data.presentCount}
              </p>
              <p className="mt-1 text-xs text-ink-muted">Verified check-ins</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                Completed Registrations
              </p>
              <p className="mt-2 text-3xl font-semibold text-ink-primary tabular-nums">
                {query.data.completedRegistrationsCount}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Completed event sign-ups
              </p>
            </Card>
          </div>

          {query.data.records.length === 0 ? (
            <EmptyState
              variant="card"
              icon={ClipboardCheck}
              title="No attendance records yet"
              description="Checked-in sessions and workshops will appear here once organizers mark your attendance."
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
              {query.data.records.map((rec) => (
                <Card
                  key={rec.id}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <Link
                      to={`/events/${rec.eventId}`}
                      className="font-semibold text-ink-primary hover:text-accent-text hover:underline"
                    >
                      {rec.event?.title ?? rec.eventId}
                    </Link>
                    <p className="text-xs text-ink-muted tabular-nums">
                      Marked: {formatDateTime(rec.markedAt)}
                    </p>
                    {rec.revokeReason ? (
                      <p className="mt-1 text-xs text-danger-text">
                        Revoke reason: {rec.revokeReason}
                      </p>
                    ) : null}
                  </div>
                  <StatusBadge
                    tone={rec.status === "present" ? "success" : "danger"}
                  >
                    {rec.status}
                  </StatusBadge>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
