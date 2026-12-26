import { useEffect, useState, type SyntheticEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  USER_ROLES,
  USER_STATUSES,
  type UserPublicDto,
  type UserRole,
  type UserStatus,
} from "@iot-club/shared";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { statusTone } from "../../lib/status-tone";
import { CopyButton } from "../../components/ui/CopyButton";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  Modal,
  Select,
  StatusBadge,
} from "../../components/ui/Primitives";
import { useToast } from "../../components/ui/toast-context";

const DIRECTORY_PAGE_LIMIT = 25;

export function MembersDirectoryPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const { showErrorToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const search = searchParams.get("q") ?? "";
  const roleFilter = searchParams.get("role") ?? "";
  const statusFilter = searchParams.get("status") ?? "";
  const cursor = searchParams.get("cursor") ?? "";

  const [draftSearch, setDraftSearch] = useState(search);
  const [draftRole, setDraftRole] = useState(roleFilter);
  const [draftStatus, setDraftStatus] = useState(statusFilter);

  useEffect(() => {
    setDraftSearch(search);
    setDraftRole(roleFilter);
    setDraftStatus(statusFilter);
  }, [search, roleFilter, statusFilter]);

  const [editing, setEditing] = useState<UserPublicDto | null>(null);
  const [nextRole, setNextRole] = useState<UserRole>("member");
  const [nextStatus, setNextStatus] = useState<UserStatus>("active");
  const [reason, setReason] = useState("");

  const hasActiveFilters = Boolean(search.trim() || roleFilter || statusFilter);

  const query = useQuery({
    queryKey: [
      "users",
      "directory",
      { search, roleFilter, statusFilter, cursor },
    ],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set("limit", String(DIRECTORY_PAGE_LIMIT));
      if (search.trim()) params.set("search", search.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (cursor) params.set("cursor", cursor);
      return apiRequest<UserPublicDto[]>(`/users?${params.toString()}`);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (targetId: string) => {
      const payload: {
        role?: UserRole;
        status: UserStatus;
        suspensionReason?: string | null;
      } = {
        status: nextStatus,
        ...(currentUser?.role === "admin" ? { role: nextRole } : {}),
        ...(nextStatus === "suspended" && reason.trim()
          ? { suspensionReason: reason.trim() }
          : {}),
      };
      return apiRequest<UserPublicDto>(`/users/${targetId}`, {
        method: "PATCH",
        body: payload,
      });
    },
    onSuccess: () => {
      setEditing(null);
      setReason("");
      void queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (err) => {
      showErrorToast(err, "Update failed.");
    },
  });

  const applyFilters = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (draftSearch.trim()) next.set("q", draftSearch.trim());
    if (draftRole) next.set("role", draftRole);
    if (draftStatus) next.set("status", draftStatus);
    setSearchParams(next);
  };

  const clearFilters = () => {
    setDraftSearch("");
    setDraftRole("");
    setDraftStatus("");
    setSearchParams(new URLSearchParams());
  };

  const openEditor = (member: UserPublicDto) => {
    setEditing(member);
    setNextRole(member.role);
    setNextStatus(member.status);
    setReason(member.suspensionReason ?? "");
  };

  const members = query.data?.data ?? [];
  const pagination = query.data?.pagination;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Member Directory
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Search club members and manage account statuses and roles.
        </p>
      </div>

      <Card className="p-4">
        <form
          onSubmit={applyFilters}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <Input
            label="Search members"
            placeholder="Name, email, or enrollment..."
            value={draftSearch}
            onChange={(e) => {
              setDraftSearch(e.target.value);
            }}
          />
          <Select
            label="Role"
            value={draftRole}
            onChange={(e) => {
              setDraftRole(e.target.value);
            }}
          >
            <option value="">All roles</option>
            {USER_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
          <Select
            label="Status"
            value={draftStatus}
            onChange={(e) => {
              setDraftStatus(e.target.value);
            }}
          >
            <option value="">All statuses</option>
            {USER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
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
              : "Failed to load members."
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
      ) : members.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            title="No matching members"
            description="No accounts match your current search or filter criteria."
            action={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="No members yet"
            description="Approved club members will appear here once accounts are created."
          />
        )
      ) : (
        <div className="space-y-4">
          <div className="space-y-3 md:hidden">
            {members.map((member) => {
              const canManage =
                currentUser?.role === "admin" ||
                (currentUser?.role === "core" && member.role === "member");
              return (
                <Card key={member.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-ink-primary">
                        {member.fullName}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                        <span>{member.email}</span>
                        <CopyButton
                          value={member.email}
                          label="Copy member email"
                        />
                      </div>
                    </div>
                    <StatusBadge tone={statusTone(member.status)}>
                      {member.status.replace(/_/g, " ")}
                    </StatusBadge>
                  </div>
                  <div className="flex items-center justify-between border-t border-line pt-2 text-xs">
                    <div className="flex items-center gap-2">
                      <StatusBadge tone="accent">{member.role}</StatusBadge>
                      <span className="font-mono text-ink-secondary tabular-nums">
                        {member.enrollmentNumber ?? "-"}
                      </span>
                    </div>
                    {canManage ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          openEditor(member);
                        }}
                      >
                        Edit
                      </Button>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-subtle text-xs font-semibold uppercase text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Enrollment</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {members.map((member) => {
                  const canManage =
                    currentUser?.role === "admin" ||
                    (currentUser?.role === "core" && member.role === "member");
                  return (
                    <tr key={member.id} className="hover:bg-subtle/60">
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink-primary">
                          {member.fullName}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                          <span>{member.email}</span>
                          <CopyButton
                            value={member.email}
                            label="Copy member email"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-secondary tabular-nums">
                        {member.enrollmentNumber ?? "-"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone="accent">{member.role}</StatusBadge>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={statusTone(member.status)}>
                          {member.status.replace(/_/g, " ")}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManage ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              openEditor(member);
                            }}
                          >
                            Edit
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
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
                next.delete("cursor");
                setSearchParams(next);
              }}
            >
              First Page
            </Button>
            {pagination?.hasMore && pagination.nextCursor ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.set("cursor", pagination.nextCursor ?? "");
                  setSearchParams(next);
                }}
              >
                Next Page
              </Button>
            ) : null}
          </div>
        </div>
      )}

      <Modal
        open={editing !== null}
        onClose={() => {
          setEditing(null);
        }}
        confirmOnClose
        hasUnsavedChanges={Boolean(
          editing &&
            (nextRole !== editing.role ||
              nextStatus !== editing.status ||
              reason !== (editing.suspensionReason ?? "")),
        )}
        title={`Manage Member: ${editing?.fullName ?? ""}`}
      >
        <div className="space-y-4">
          {currentUser?.role === "admin" ? (
            <Select
              label="Role"
              value={nextRole}
              onChange={(e) => {
                setNextRole(e.target.value as UserRole);
              }}
            >
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          ) : null}
          <Select
            label="Status"
            value={nextStatus}
            onChange={(e) => {
              setNextStatus(e.target.value as UserStatus);
            }}
          >
            {USER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
          {nextStatus === "suspended" ? (
            <div className="space-y-2 rounded border border-danger-border bg-danger-bg/30 p-3">
              <p className="text-xs font-medium text-danger-text">
                Confirm suspension of <strong>{editing?.fullName}</strong> (
                {editing?.email}). Active sessions will be revoked immediately.
              </p>
              <Input
                label="Suspension reason"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                }}
              />
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setEditing(null);
              }}
            >
              Cancel
            </Button>
            <Button
              loading={updateMutation.isPending}
              onClick={() => {
                if (editing) updateMutation.mutate(editing.id);
              }}
            >
              {updateMutation.isPending ? "Saving…" : "Save Changes"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
