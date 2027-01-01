import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ANNOUNCEMENT_TARGET_ROLES,
  type AnnouncementDto,
  type AnnouncementTargetRole,
  type NotificationDto,
  type NotificationPreferenceDto,
  type ProjectInviteDto,
} from "@iot-club/shared";
import { Bell, Check, Megaphone, Pin, Plus, SlidersHorizontal } from "lucide-react";
import {
  ApiClientError,
  apiRequest,
  toApiErrorState,
  type ApiErrorState,
} from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import {
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  Modal,
  Select,
  StatusBadge,
  Textarea,
} from "../../components/ui/Primitives";

export function AnnouncementsNotificationsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = user?.role === "core" || user?.role === "admin";

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [targetRole, setTargetRole] = useState<AnnouncementTargetRole>("all");
  const [isPinned, setIsPinned] = useState(false);
  const [sendNotification, setSendNotification] = useState(true);
  const [error, setError] = useState<{
    message: string;
    requestId?: string;
  } | null>(null);
  const [actionError, setActionError] = useState<ApiErrorState | null>(null);

  const announcementsQuery = useQuery({
    queryKey: ["announcements"],
    queryFn: async () =>
      (await apiRequest<AnnouncementDto[]>("/announcements")).data,
  });

  const notificationsQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: async () =>
      (await apiRequest<NotificationDto[]>("/notifications")).data,
    enabled: user !== null,
  });

  const canHoldProjectInvites = user?.role === "member";

  const projectInvitesQuery = useQuery({
    queryKey: ["project-invites", "me"],
    queryFn: async () =>
      (await apiRequest<ProjectInviteDto[]>("/projects/invites/me")).data,
    enabled: canHoldProjectInvites,
  });

  const respondInviteMutation = useMutation({
    mutationFn: (payload: {
      projectId: string;
      action: "accept" | "decline";
    }) =>
      apiRequest(`/projects/${payload.projectId}/${payload.action}`, {
        method: "POST",
      }),
    onSuccess: (_res, variables) => {
      setActionError(null);
      void queryClient.invalidateQueries({
        queryKey: ["project-invites", "me"],
      });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({
        queryKey: ["project", variables.projectId],
      });
    },
    onError: (err) => {
      setActionError(
        toApiErrorState(err, "Failed to respond to project invitation."),
      );
    },
  });

  const prefsQuery = useQuery({
    queryKey: ["notifications", "preferences"],
    queryFn: async () =>
      (
        await apiRequest<NotificationPreferenceDto>(
          "/notifications/preferences",
        )
      ).data,
    enabled: user !== null,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<AnnouncementDto>("/announcements", {
        method: "POST",
        body: {
          title,
          body,
          targetRole,
          isPinned,
          sendNotification,
        },
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setError(null);
      setTitle("");
      setBody("");
      void queryClient.invalidateQueries({ queryKey: ["announcements"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        setError({ message: err.message, requestId: err.requestId });
      } else {
        setError({ message: "Failed to publish announcement." });
      }
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["member-dashboard"] });
    },
    onError: (err) => {
      setActionError(
        toApiErrorState(err, "Failed to mark notification as read."),
      );
    },
  });

  const updatePrefMutation = useMutation({
    mutationFn: (patch: Partial<NotificationPreferenceDto>) =>
      apiRequest("/notifications/preferences", {
        method: "PUT",
        body: patch,
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({
        queryKey: ["notifications", "preferences"],
      });
    },
    onError: (err) => {
      setActionError(
        toApiErrorState(err, "Failed to update notification preferences."),
      );
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Announcements &amp; Inbox
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Club notices, scheduled dispatches, and personal notification
            preferences.
          </p>
        </div>
        {isStaff ? (
          <Button
            onClick={() => {
              setCreateOpen(true);
              setError(null);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Announcement
          </Button>
        ) : null}
      </div>

      {actionError ? (
        <ErrorBanner
          message={actionError.message}
          requestId={actionError.requestId}
        />
      ) : null}

      <div
        className={`grid grid-cols-1 gap-6 lg:grid-cols-3 ${
          announcementsQuery.data && announcementsQuery.data.length > 0
            ? "lg:items-start"
            : "lg:items-stretch"
        }`}
      >
        <Card className="flex flex-col space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2">
            <Megaphone
              className="h-5 w-5 text-accent-text"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-ink-primary">
              Club Announcements
            </h2>
          </div>

          {announcementsQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : announcementsQuery.isError ? (
            <ErrorBanner
              message={
                announcementsQuery.error instanceof ApiClientError
                  ? announcementsQuery.error.message
                  : "Failed to load announcements."
              }
              onRetry={() => {
                void announcementsQuery.refetch();
              }}
            />
          ) : !announcementsQuery.data ||
            announcementsQuery.data.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No active announcements"
              description="Club bulletins and scheduled announcements will appear here."
            />
          ) : (
            <div className="space-y-3">
              {announcementsQuery.data.map((ann) => (
                <div
                  key={ann.id}
                  className="rounded-md border border-line bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {ann.isPinned ? (
                        <Pin
                          className="h-4 w-4 text-accent-text"
                          aria-hidden="true"
                        />
                      ) : null}
                      <h3 className="font-semibold text-ink-primary">
                        {ann.title}
                      </h3>
                    </div>
                    <StatusBadge tone="neutral">{ann.targetRole}</StatusBadge>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-ink-secondary">
                    {ann.body}
                  </p>
                  <p className="mt-2 text-xs text-ink-muted tabular-nums">
                    Published {formatDateTime(ann.publishAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        {user ? (
          <div className="space-y-6">
            {canHoldProjectInvites &&
            projectInvitesQuery.data &&
            projectInvitesQuery.data.length > 0 ? (
              <Card className="space-y-3">
                <h2 className="text-base font-semibold text-ink-primary">
                  Pending Project Invites
                </h2>
                <div className="divide-y divide-line">
                  {projectInvitesQuery.data.map((inv) => (
                    <div key={inv.id} className="space-y-2 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/dashboard/projects/${inv.projectId}`}
                          className="text-sm font-medium text-accent-text hover:underline"
                        >
                          {inv.project.title}
                        </Link>
                        <StatusBadge tone="info">{inv.role}</StatusBadge>
                      </div>
                      <p className="text-xs text-ink-secondary">
                        {inv.project.summary}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          size="sm"
                          loading={respondInviteMutation.isPending}
                          onClick={() => {
                            respondInviteMutation.mutate({
                              projectId: inv.projectId,
                              action: "accept",
                            });
                          }}
                        >
                          Accept
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={respondInviteMutation.isPending}
                          onClick={() => {
                            respondInviteMutation.mutate({
                              projectId: inv.projectId,
                              action: "decline",
                            });
                          }}
                        >
                          Decline
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}

            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-accent-text" aria-hidden="true" />
                <h2 className="text-base font-semibold text-ink-primary">
                  Notifications
                </h2>
              </div>
              {notificationsQuery.isLoading ? (
                <LoadingSkeleton rows={2} />
              ) : !notificationsQuery.data ||
                notificationsQuery.data.length === 0 ? (
                <EmptyState
                  icon={Bell}
                  title="Inbox clear"
                  description="You have no notifications right now."
                />
              ) : (
                <div className="space-y-2.5">
                  {notificationsQuery.data.map((notif) => (
                    <div
                      key={notif.id}
                      className="space-y-1.5 rounded-md border border-line bg-surface p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-ink-primary">
                          {notif.title}
                        </span>
                        {!notif.readAt ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              markReadMutation.mutate(notif.id);
                            }}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            Read
                          </Button>
                        ) : (
                          <StatusBadge tone="neutral">read</StatusBadge>
                        )}
                      </div>
                      <p className="text-xs text-ink-secondary">{notif.body}</p>
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {formatDateTime(notif.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card tier="utility" className="space-y-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal
                  className="h-5 w-5 text-accent-text"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold text-ink-primary">
                  Notification Preferences
                </h2>
              </div>
              {prefsQuery.data ? (
                <div className="space-y-3 text-sm">
                  <Checkbox
                    label="In-app notifications"
                    checked={prefsQuery.data.inAppEnabled}
                    onChange={(checked) => {
                      updatePrefMutation.mutate({
                        inAppEnabled: checked,
                      });
                    }}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <Checkbox
                      label="Email announcements"
                      checked={false}
                      disabled
                      onChange={() => {}}
                      badge={<StatusBadge tone="neutral">Soon</StatusBadge>}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Checkbox
                      label="Email event reminders"
                      checked={false}
                      disabled
                      onChange={() => {}}
                      badge={<StatusBadge tone="neutral">Soon</StatusBadge>}
                    />
                  </div>
                </div>
              ) : null}
            </Card>
          </div>
        ) : null}
      </div>

      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
        }}
        confirmOnClose
        hasUnsavedChanges={Boolean(
          title.trim() ||
            body.trim() ||
            targetRole !== "all" ||
            isPinned ||
            !sendNotification,
        )}
        title="Publish Announcement"
      >
        {error ? (
          <div className="mb-4">
            <ErrorBanner message={error.message} requestId={error.requestId} />
          </div>
        ) : null}
        <div className="space-y-4">
          <Input
            label="Title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
          />
          <Textarea
            label="Message"
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
            }}
          />
          <Select
            label="Target Audience"
            value={targetRole}
            onChange={(e) => {
              setTargetRole(e.target.value as AnnouncementTargetRole);
            }}
          >
            {ANNOUNCEMENT_TARGET_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
          <Checkbox
            label="Pin to top of announcements"
            checked={isPinned}
            onChange={setIsPinned}
          />
          <Checkbox
            label="Dispatch async in-app notification to target members"
            checked={sendNotification}
            onChange={setSendNotification}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setCreateOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              loading={createMutation.isPending}
              onClick={() => {
                createMutation.mutate();
              }}
            >
              Publish
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
