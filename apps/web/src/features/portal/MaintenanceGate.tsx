import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Clock, Wrench, X } from "lucide-react";
import {
  canBypassMaintenance,
  getMaintenancePhase,
  type HomePageResponseDto,
  type MaintenancePhase,
  type SiteStatusDto,
} from "@iot-club/shared";
import { LoadingSkeleton } from "../../components/ui/Primitives";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { MaintenancePage } from "./MaintenancePage";
import "./styles/pages/maintenance.css";

const IST_TIMEZONE = "Asia/Kolkata";

function formatIstParts(iso: string): {
  dayKey: string;
  dateLabel: string;
  timeLabel: string;
} | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const dayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    day: "2-digit",
    month: "short",
  }).format(d);
  const timeLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(d)
    .toUpperCase()
    .replace(/\s+/g, "\u00A0");
  return { dayKey, dateLabel, timeLabel };
}

function formatScheduledChipCopy(
  startsAt: string,
  expectedReturnAt?: string | null,
): string {
  const start = formatIstParts(startsAt);
  if (!start) return "Maintenance scheduled shortly";
  const end = expectedReturnAt ? formatIstParts(expectedReturnAt) : null;
  if (!end) {
    return `Maintenance starts ${start.dateLabel}, ${start.timeLabel}`;
  }
  if (start.dayKey === end.dayKey) {
    return `Maintenance: ${start.dateLabel}, ${start.timeLabel} - ${end.timeLabel}`;
  }
  return `Maintenance: ${start.dateLabel}, ${start.timeLabel} - ${end.dateLabel}, ${end.timeLabel}`;
}

const ALWAYS_ALLOWED_AUTH_PATHS = new Set([
  "/login",
  "/auth",
  "/forgot-password",
  "/reset-password",
]);

const MAX_TIMEOUT_MS = 2_147_483_647;

function isBypassedAuthPath(pathname: string): boolean {
  return ALWAYS_ALLOWED_AUTH_PATHS.has(pathname);
}

export function MaintenanceGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { user, isBootstrapping } = useAuth();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [scheduledDismissed, setScheduledDismissed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const envMaintenance = import.meta.env.VITE_MAINTENANCE_MODE === "true";
  const envMessage = (
    import.meta.env.VITE_MAINTENANCE_MESSAGE as string | undefined
  )?.trim();

  const statusQuery = useQuery({
    queryKey: ["site-status"],
    queryFn: async () =>
      (await apiRequest<SiteStatusDto>("/site/status")).data,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const homeQuery = useQuery({
    queryKey: ["home-config"],
    queryFn: async () =>
      (await apiRequest<HomePageResponseDto>("/home-config")).data,
    staleTime: 30_000,
    retry: false,
  });

  const apiMaintenanceError =
    statusQuery.error instanceof ApiClientError &&
    statusQuery.error.code === "MAINTENANCE_MODE";

  const apiMaintenance =
    statusQuery.data?.maintenance ?? homeQuery.data?.config.maintenance;

  const phase: MaintenancePhase =
    envMaintenance || apiMaintenanceError
      ? "active"
      : getMaintenancePhase(apiMaintenance, nowMs);

  const scheduledStartsAt = apiMaintenance?.startsAt ?? null;
  const refetchStatus = statusQuery.refetch;

  useEffect(() => {
    setScheduledDismissed(false);
  }, [scheduledStartsAt]);

  useEffect(() => {
    if (phase !== "scheduled" || !scheduledStartsAt) {
      return undefined;
    }
    const targetMs = new Date(scheduledStartsAt).getTime();
    if (!Number.isFinite(targetMs)) {
      return undefined;
    }
    const remaining = targetMs - Date.now();
    if (remaining <= 0) {
      setNowMs(Date.now());
      return undefined;
    }
    const delay = Math.min(remaining + 250, MAX_TIMEOUT_MS);
    const timer = window.setTimeout(() => {
      setNowMs(Date.now());
      void refetchStatus();
    }, delay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [phase, scheduledStartsAt, refetchStatus]);

  if (
    !envMaintenance &&
    !apiMaintenanceError &&
    statusQuery.isLoading &&
    !apiMaintenance
  ) {
    if (isBypassedAuthPath(location.pathname)) {
      return <>{children}</>;
    }
    return <LoadingSkeleton rows={4} />;
  }

  if (phase === "off") {
    return <>{children}</>;
  }

  if (phase === "scheduled" && scheduledStartsAt) {
    const scheduledCopy = formatScheduledChipCopy(
      scheduledStartsAt,
      apiMaintenance?.expectedReturnAt,
    );
    return (
      <>
        {children}
        {!scheduledDismissed ? (
          <div
            role="status"
            className="portal-maintenance-chip ui-soft-brutal"
          >
            <div className="portal-maintenance-chip__header">
              <span className="portal-maintenance-chip__tag">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>Scheduled</span>
              </span>
              <div className="portal-maintenance-chip__controls">
                <button
                  type="button"
                  aria-label="Dismiss scheduled maintenance notice"
                  onClick={() => {
                    setScheduledDismissed(true);
                  }}
                  className="portal-maintenance-chip__close"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <p className="portal-maintenance-chip__text">{scheduledCopy}</p>
          </div>
        ) : null}
      </>
    );
  }

  if (envMaintenance) {
    if (isBypassedAuthPath(location.pathname)) {
      return <>{children}</>;
    }
    return (
      <MaintenancePage
        message={envMessage || undefined}
        socialLinks={homeQuery.data?.config.socialLinks}
      />
    );
  }

  if (isBootstrapping && !isBypassedAuthPath(location.pathname)) {
    return <LoadingSkeleton rows={4} />;
  }

  if (canBypassMaintenance(user)) {
    return (
      <>
        {children}
        {!bannerDismissed ? (
          <div
            role="status"
            className="portal-maintenance-chip ui-soft-brutal"
          >
            <div className="portal-maintenance-chip__header">
              <span className="portal-maintenance-chip__tag">
                <Wrench className="h-3 w-3" aria-hidden="true" />
                <span>Maintenance</span>
              </span>
              <div className="portal-maintenance-chip__controls">
                <Link
                  to="/dashboard/admin/home"
                  className="portal-maintenance-chip__link"
                >
                  Manage
                </Link>
                <button
                  type="button"
                  aria-label="Dismiss maintenance banner"
                  onClick={() => {
                    setBannerDismissed(true);
                  }}
                  className="portal-maintenance-chip__close"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <p className="portal-maintenance-chip__text">
              Maintenance mode is ON - public visitors see the maintenance page
            </p>
          </div>
        ) : null}
      </>
    );
  }

  if (isBypassedAuthPath(location.pathname)) {
    return (
      <>
        {children}
        {!bannerDismissed ? (
          <div
            role="status"
            className="portal-maintenance-chip ui-soft-brutal"
          >
            <div className="portal-maintenance-chip__header">
              <span className="portal-maintenance-chip__tag">
                <Wrench className="h-3 w-3" aria-hidden="true" />
                <span>Maintenance</span>
              </span>
              <div className="portal-maintenance-chip__controls">
                <button
                  type="button"
                  aria-label="Dismiss maintenance banner"
                  onClick={() => {
                    setBannerDismissed(true);
                  }}
                  className="portal-maintenance-chip__close"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <p className="portal-maintenance-chip__text">
              Maintenance mode is ON - only staff accounts can access the portal
            </p>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <MaintenancePage
      title={apiMaintenance?.title}
      message={apiMaintenance?.message}
      expectedReturnAt={apiMaintenance?.expectedReturnAt}
      socialLinks={homeQuery.data?.config.socialLinks}
      onCheckAgain={async () => {
        setNowMs(Date.now());
        await statusQuery.refetch();
      }}
    />
  );
}
