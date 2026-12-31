import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ExternalLink, ShieldAlert, Wrench } from "lucide-react";
import {
  getMaintenancePhase,
  type MaintenanceDto,
  type SiteStatusDto,
  type UpdateHomePageConfigInput,
} from "@iot-club/shared";
import {
  Button,
  Card,
  ErrorBanner,
  Input,
  Textarea,
} from "../../../components/ui/Primitives";
import { useToast } from "../../../components/ui/toast-context";
import {
  apiRequest,
  toApiErrorState,
  type ApiErrorState,
} from "../../../lib/api-client";
import {
  fromIstDateTimeInput,
  toIstDateTimeInput,
} from "../../../lib/date-input";
import { formatDateTime } from "../../../lib/format-date";

type ConfirmIntent = "enable" | "schedule" | null;

export function MaintenanceTab({
  draft,
  setDraft,
}: {
  draft: UpdateHomePageConfigInput;
  setDraft: Dispatch<SetStateAction<UpdateHomePageConfigInput>>;
}) {
  const queryClient = useQueryClient();
  const { showSuccessToast } = useToast();
  const [confirmIntent, setConfirmIntent] = useState<ConfirmIntent>(null);
  const [actionError, setActionError] = useState<ApiErrorState | null>(null);
  const [startsInput, setStartsInput] = useState(() =>
    toIstDateTimeInput(draft.maintenance.startsAt),
  );
  const [returnInput, setReturnInput] = useState(() =>
    toIstDateTimeInput(draft.maintenance.expectedReturnAt),
  );

  useEffect(() => {
    setStartsInput(toIstDateTimeInput(draft.maintenance.startsAt));
  }, [draft.maintenance.startsAt]);

  useEffect(() => {
    setReturnInput(toIstDateTimeInput(draft.maintenance.expectedReturnAt));
  }, [draft.maintenance.expectedReturnAt]);

  const { title, message, startsAt } = draft.maintenance;
  const phase = getMaintenancePhase(draft.maintenance);

  const toggleMutation = useMutation({
    mutationFn: (payload: MaintenanceDto) =>
      apiRequest<SiteStatusDto>("/admin/site/maintenance", {
        method: "PATCH",
        body: payload,
      }),
    onSuccess: (res) => {
      setActionError(null);
      setConfirmIntent(null);
      setDraft((prev) => ({
        ...prev,
        maintenance: { ...res.data.maintenance },
      }));
      void queryClient.invalidateQueries({ queryKey: ["site-status"] });
      void queryClient.invalidateQueries({ queryKey: ["home-config"] });

      if (res.data.phase === "active") {
        showSuccessToast("Maintenance mode is now ON.");
      } else if (res.data.phase === "scheduled") {
        showSuccessToast("Maintenance schedule saved.");
      } else {
        showSuccessToast("Portal is live again.");
      }
    },
    onError: (err) => {
      setConfirmIntent(null);
      setActionError(
        toApiErrorState(err, "Failed to update maintenance settings."),
      );
    },
  });

  const buildPayload = (
    nextEnabled: boolean,
    overrideStartsAt?: string | null,
  ): MaintenanceDto => ({
    enabled: nextEnabled,
    title: (title ?? "").trim() || undefined,
    message: (message ?? "").trim() || undefined,
    startsAt:
      overrideStartsAt !== undefined
        ? overrideStartsAt
        : startsInput
          ? fromIstDateTimeInput(startsInput)
          : null,
    expectedReturnAt: returnInput
      ? fromIstDateTimeInput(returnInput)
      : null,
  });

  const handleScheduleConfirm = () => {
    const parsedStart = startsInput ? fromIstDateTimeInput(startsInput) : null;
    if (!parsedStart) {
      setConfirmIntent(null);
      setActionError({ message: "Please select a valid scheduled start time." });
      return;
    }
    const parsedReturn = returnInput
      ? fromIstDateTimeInput(returnInput)
      : null;
    if (
      parsedReturn &&
      new Date(parsedReturn).getTime() <= new Date(parsedStart).getTime()
    ) {
      setConfirmIntent(null);
      setActionError({
        message: "Expected return time must be after scheduled start time.",
      });
      return;
    }
    setActionError(null);
    toggleMutation.mutate(buildPayload(false, parsedStart));
  };

  return (
    <div className="space-y-6">
      {actionError ? (
        <ErrorBanner
          message={actionError.message}
          requestId={actionError.requestId}
        />
      ) : null}

      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-semibold text-ink-primary">
                Site Maintenance Mode
              </h2>
              {phase === "active" ? (
                <span className="inline-flex items-center gap-1.5 rounded-sm border border-warning-border bg-warning-bg px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-warning-text">
                  <span
                    className="h-1.5 w-1.5 bg-warning-text"
                    aria-hidden="true"
                  />
                  <span>Maintenance ON</span>
                </span>
              ) : phase === "scheduled" && startsAt ? (
                <span className="inline-flex items-center gap-1.5 rounded-sm border border-warning-border bg-warning-bg px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-warning-text tabular-nums">
                  <CalendarClock className="h-3 w-3" aria-hidden="true" />
                  <span>Scheduled: {formatDateTime(startsAt)}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-sm border border-success-border bg-success-bg px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-success-text">
                  <span
                    className="h-1.5 w-1.5 bg-success-text"
                    aria-hidden="true"
                  />
                  <span>Live</span>
                </span>
              )}
            </div>
            <p className="text-sm text-ink-secondary">
              Admins and core leads can still sign in, browse the live site, and
              manage the Dashboard while maintenance mode is active.
            </p>
          </div>

          <Link
            to="/maintenance-preview"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-subtle"
          >
            <span>Preview Maintenance Page</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {phase === "active" ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-xs font-medium text-warning-text"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Visitors currently see the maintenance page and non-admin write
              actions are paused.
            </span>
          </div>
        ) : null}

        <Input
          label="Heading (Optional)"
          placeholder="We're tuning a few things"
          value={title ?? ""}
          maxLength={80}
          onChange={(e) => {
            const nextTitle = e.target.value;
            setDraft((prev) => ({
              ...prev,
              maintenance: {
                ...prev.maintenance,
                title: nextTitle,
              },
            }));
          }}
        />

        <Textarea
          label="Message (Optional)"
          placeholder="The IoT Club portal is taking a quick pit stop for updates. Check back in a bit."
          rows={3}
          value={message ?? ""}
          maxLength={280}
          onChange={(e) => {
            const nextMessage = e.target.value;
            setDraft((prev) => ({
              ...prev,
              maintenance: {
                ...prev.maintenance,
                message: nextMessage,
              },
            }));
          }}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Input
              label="Schedule Start Time (Optional, IST)"
              type="datetime-local"
              value={startsInput}
              onChange={(e) => {
                const val = e.target.value;
                setStartsInput(val);
                setDraft((prev) => ({
                  ...prev,
                  maintenance: {
                    ...prev.maintenance,
                    startsAt: val ? fromIstDateTimeInput(val) : null,
                  },
                }));
              }}
            />
            {startsInput ? (
              <button
                type="button"
                onClick={() => {
                  setStartsInput("");
                  setDraft((prev) => ({
                    ...prev,
                    maintenance: {
                      ...prev.maintenance,
                      startsAt: null,
                    },
                  }));
                  if (phase === "scheduled") {
                    toggleMutation.mutate(buildPayload(false, null));
                  }
                }}
                className="text-xs font-medium text-ink-muted underline hover:text-ink-primary"
              >
                Clear schedule
              </button>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Input
              label="Expected Back Time (Optional, IST)"
              type="datetime-local"
              value={returnInput}
              onChange={(e) => {
                const val = e.target.value;
                setReturnInput(val);
                setDraft((prev) => ({
                  ...prev,
                  maintenance: {
                    ...prev.maintenance,
                    expectedReturnAt: val ? fromIstDateTimeInput(val) : null,
                  },
                }));
              }}
            />
            {returnInput ? (
              <button
                type="button"
                onClick={() => {
                  setReturnInput("");
                  setDraft((prev) => ({
                    ...prev,
                    maintenance: {
                      ...prev.maintenance,
                      expectedReturnAt: null,
                    },
                  }));
                }}
                className="text-xs font-medium text-ink-muted underline hover:text-ink-primary"
              >
                Clear expected return time
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          {phase === "active" ? (
            <Button
              onClick={() => {
                setStartsInput("");
                toggleMutation.mutate(buildPayload(false, null));
              }}
              loading={toggleMutation.isPending}
            >
              <Wrench className="h-4 w-4" aria-hidden="true" />
              <span>Turn Off Maintenance Mode</span>
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setConfirmIntent("enable");
                }}
                loading={toggleMutation.isPending}
              >
                <Wrench className="h-4 w-4" aria-hidden="true" />
                <span>Turn On Maintenance Mode</span>
              </Button>
              {startsInput ? (
                <Button
                  onClick={() => {
                    setConfirmIntent("schedule");
                  }}
                  loading={toggleMutation.isPending}
                >
                  <CalendarClock className="h-4 w-4" aria-hidden="true" />
                  <span>Save Schedule</span>
                </Button>
              ) : null}
            </>
          )}
        </div>
      </Card>

      {confirmIntent ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={
            confirmIntent === "enable"
              ? "Put the portal in maintenance mode?"
              : "Schedule maintenance window?"
          }
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
        >
          <Card className="w-full max-w-md space-y-4">
            <h3 className="text-base font-semibold text-ink-primary">
              {confirmIntent === "enable"
                ? "Put the portal in maintenance mode?"
                : "Schedule maintenance window?"}
            </h3>
            <p className="text-sm text-ink-secondary">
              {confirmIntent === "enable"
                ? "Public visitors won't be able to browse or register until you turn it back off. Admins can still sign in and preview the site."
                : "Visitors will see a countdown banner until the scheduled start time, then the portal will automatically switch to maintenance mode."}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={toggleMutation.isPending}
                onClick={() => {
                  setConfirmIntent(null);
                }}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                loading={toggleMutation.isPending}
                onClick={() => {
                  if (confirmIntent === "enable") {
                    toggleMutation.mutate(buildPayload(true));
                  } else {
                    handleScheduleConfirm();
                  }
                }}
              >
                {confirmIntent === "enable"
                  ? "Enable Maintenance"
                  : "Save Schedule"}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
