import { useEffect, useState, type SyntheticEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { AuditLogDto } from "@iot-club/shared";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { formatDateTime } from "../../lib/format-date";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";

const AUDIT_PAGE_LIMIT = 25;

export function AuditLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const actionFilter = searchParams.get("q") ?? "";
  const targetTypeFilter = searchParams.get("status") ?? "";
  const cursor = searchParams.get("page") ?? "";

  const [draftAction, setDraftAction] = useState(actionFilter);
  const [draftTargetType, setDraftTargetType] = useState(targetTypeFilter);

  useEffect(() => {
    setDraftAction(actionFilter);
    setDraftTargetType(targetTypeFilter);
  }, [actionFilter, targetTypeFilter]);

  const hasActiveFilters = Boolean(
    actionFilter.trim() || targetTypeFilter.trim(),
  );

  const query = useQuery({
    queryKey: ["audit-logs", { actionFilter, targetTypeFilter, cursor }],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set("limit", String(AUDIT_PAGE_LIMIT));
      if (actionFilter.trim()) params.set("action", actionFilter.trim());
      if (targetTypeFilter.trim())
        params.set("targetType", targetTypeFilter.trim());
      if (cursor) params.set("cursor", cursor);
      return apiRequest<AuditLogDto[]>(`/audit-logs?${params.toString()}`);
    },
  });

  const applyFilters = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (draftAction.trim()) next.set("q", draftAction.trim());
    if (draftTargetType.trim()) next.set("status", draftTargetType.trim());
    setSearchParams(next);
  };

  const clearFilters = () => {
    setDraftAction("");
    setDraftTargetType("");
    setSearchParams(new URLSearchParams());
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Immutable Audit Log
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Append-only record of security, administrative, and lifecycle
          mutations.
        </p>
      </div>

      <Card className="p-4">
        <form
          onSubmit={applyFilters}
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <Input
            label="Filter by Action"
            placeholder="e.g., EVENT_CREATED"
            value={draftAction}
            onChange={(e) => {
              setDraftAction(e.target.value);
            }}
          />
          <Input
            label="Filter by Target Type"
            placeholder="e.g., User, Event, Badge"
            value={draftTargetType}
            onChange={(e) => {
              setDraftTargetType(e.target.value);
            }}
          />
          <div className="flex items-end gap-2">
            <Button type="submit" size="sm">
              Apply
            </Button>
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={clearFilters}
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      {query.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : query.isError ? (
        <ErrorBanner
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : "Failed to load audit logs."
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
      ) : !query.data || query.data.data.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            title="No matching audit entries"
            description="No audit log events match your current filters."
            action={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="No audit entries yet"
            description="Security and administrative actions will be recorded here."
          />
        )
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-subtle text-xs font-semibold uppercase text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Request ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {query.data.data.map((entry) => (
                  <tr key={entry.id} className="hover:bg-subtle/60">
                    <td className="px-4 py-3 font-mono text-xs text-ink-secondary tabular-nums">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge tone="neutral">{entry.action}</StatusBadge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-primary">
                      {entry.targetType}
                      {entry.targetId ? `:${entry.targetId.slice(-6)}` : ""}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-secondary">
                      {entry.actorRole ?? "system"}
                      {entry.actorId ? ` (${entry.actorId.slice(-6)})` : ""}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted">
                      {entry.requestId}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between">
            <Button
              variant="secondary"
              size="sm"
              disabled={!cursor}
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete("page");
                setSearchParams(next);
              }}
            >
              Reset to Latest
            </Button>
            {query.data.pagination?.hasMore &&
            query.data.pagination.nextCursor ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.set("page", query.data.pagination?.nextCursor ?? "");
                  setSearchParams(next);
                }}
              >
                Load Older Entries
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
