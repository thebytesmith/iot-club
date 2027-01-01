import { Trophy } from "lucide-react";
import type { LeaderboardEntryDto } from "@iot-club/shared";
import { toApiErrorState } from "../../../lib/api-client";
import {
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
} from "../../../components/ui/Primitives";

export function LeaderboardTable({
  entries,
  isLoading,
  isError,
  error,
  onRetry,
}: {
  entries: LeaderboardEntryDto[] | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const errState = isError
    ? toApiErrorState(error, "Failed to load leaderboard.")
    : null;

  return (
    <Card className="lg:col-span-2">
      <div className="mb-4 flex items-center gap-2">
        <Trophy className="h-5 w-5 text-accent-text" aria-hidden="true" />
        <h2 className="text-base font-semibold text-ink-primary">
          Leaderboard
        </h2>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : errState ? (
        <ErrorBanner
          message={errState.message}
          requestId={errState.requestId}
          onRetry={onRetry}
        />
      ) : !entries || entries.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No leaderboard standings yet"
          description="Points earned from attended events and club contributions will rank active members here."
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-line">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-subtle text-xs font-semibold uppercase text-ink-secondary">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3 text-right">Events</th>
                <th className="px-4 py-3 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/15 dark:divide-white/15">
              {entries.map((entry) => (
                <tr key={entry.userId} className="hover:bg-subtle/60">
                  <td className="px-4 py-3 font-mono font-semibold text-ink-primary tabular-nums">
                    #{entry.rank}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink-primary">
                      {entry.fullName}
                    </div>
                    {entry.department ? (
                      <div className="text-xs text-ink-muted">
                        {entry.department}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right text-ink-secondary tabular-nums">
                    {entry.eventsAttended}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-ink-primary tabular-nums">
                    {entry.totalPoints}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
