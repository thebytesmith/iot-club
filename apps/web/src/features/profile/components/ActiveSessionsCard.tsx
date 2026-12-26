import { Laptop, Trash2 } from "lucide-react";
import type { UserSessionDto } from "@iot-club/shared";
import { toApiErrorState } from "../../../lib/api-client";
import { formatDateTime } from "../../../lib/format-date";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../../components/ui/Primitives";

export function ActiveSessionsCard({
  sessions,
  isLoading,
  isError,
  error,
  revoking,
  onRetry,
  onRevoke,
}: {
  sessions: UserSessionDto[] | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  revoking: boolean;
  onRetry: () => void;
  onRevoke: (sessionId: string) => void;
}) {
  const errState = isError
    ? toApiErrorState(error, "Failed to load sessions.")
    : null;

  return (
    <Card>
      <h2 className="mb-4 text-base font-semibold text-ink-primary">
        Active Sessions
      </h2>
      {isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : errState ? (
        <ErrorBanner
          message={errState.message}
          requestId={errState.requestId}
          onRetry={onRetry}
        />
      ) : !sessions || sessions.length === 0 ? (
        <EmptyState
          title="No active sessions"
          description="No active refresh sessions were found for your account."
        />
      ) : (
        <div className="divide-y divide-line">
          {sessions.map((session) => (
            <div
              key={session.id}
              className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <Laptop
                  className="mt-0.5 h-5 w-5 shrink-0 text-ink-secondary"
                  aria-hidden="true"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink-primary">
                      {session.deviceLabel ?? "Web Session"}
                    </span>
                    {session.isCurrent ? (
                      <StatusBadge tone="success">Current</StatusBadge>
                    ) : null}
                  </div>
                  <p className="text-xs text-ink-muted">
                    {session.ipAddress ?? "Unknown IP"} &middot; Last used{" "}
                    <span className="tabular-nums">
                      {formatDateTime(session.lastUsedAt)}
                    </span>
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={session.isCurrent || revoking}
                onClick={() => {
                  onRevoke(session.id);
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Revoke
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
