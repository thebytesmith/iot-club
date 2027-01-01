import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Clock,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  canBypassMaintenance,
  DEFAULT_HOME_PAGE_CONFIG,
  type HomePageResponseDto,
  type HomeSocialLinkDto,
} from "@iot-club/shared";
import { apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { PortalLogo } from "./PortalLogo";
import "./portal.css";
import "./styles/pages/maintenance.css";

interface MaintenancePageProps {
  title?: string | undefined;
  message?: string | undefined;
  expectedReturnAt?: string | null | undefined;
  socialLinks?: HomeSocialLinkDto[] | undefined;
  onCheckAgain?: (() => Promise<void>) | undefined;
}

function ChannelIcon({ platform }: { platform: "instagram" | "whatsapp" }) {
  if (platform === "instagram") {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path
          fill="currentColor"
          d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7Zm5 3.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 0 1 12 7.5Zm0 2A2.5 2.5 0 1 0 14.5 12 2.5 2.5 0 0 0 12 9.5Zm4.75-3.25a1 1 0 1 1-1 1 1 1 0 0 1 1-1Z"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.79 14.07c-.24.67-1.42 1.29-1.97 1.37-.52.08-1.18.11-1.91-.12-.44-.14-1-.33-1.72-.64-3.02-1.3-4.99-4.35-5.14-4.55-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.27-.3.6-.38.8-.38h.58c.19 0 .44-.07.69.53.25.6.86 2.09.94 2.24.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.17-.32.39-.45.52-.15.15-.31.32-.13.62.18.3.8 1.32 1.71 2.13 1.18 1.05 2.17 1.38 2.48 1.53.3.15.48.13.66-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.75.82 2.05.97.3.15.5.22.58.35.07.12.07.72-.17 1.39Z"
      />
    </svg>
  );
}

export function MaintenancePage({
  title,
  message,
  expectedReturnAt,
  socialLinks,
  onCheckAgain,
}: MaintenancePageProps) {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(false);

  const needsHomeConfig =
    socialLinks === undefined ||
    expectedReturnAt === undefined ||
    title === undefined ||
    message === undefined;

  const homeConfigQuery = useQuery({
    queryKey: ["home-config"],
    queryFn: async () =>
      (await apiRequest<HomePageResponseDto>("/home-config")).data,
    enabled: needsHomeConfig,
    staleTime: 30_000,
    retry: false,
  });

  const dbMaintenance = homeConfigQuery.data?.config.maintenance;
  const resolvedLogo = homeConfigQuery.data?.config.navbarLogo;
  const resolvedSocialLinks =
    socialLinks ?? homeConfigQuery.data?.config.socialLinks ?? [];

  const displayTitle =
    (title ?? "").trim() ||
    (dbMaintenance?.title ?? "").trim() ||
    DEFAULT_HOME_PAGE_CONFIG.maintenance.title ||
    "We're tuning a few things";
  const displayMessage =
    (message ?? "").trim() ||
    (dbMaintenance?.message ?? "").trim() ||
    DEFAULT_HOME_PAGE_CONFIG.maintenance.message ||
    "The IoT Club portal is taking a quick pit stop for updates. Check back in a bit.";

  const resolvedExpectedReturnAt =
    expectedReturnAt !== undefined
      ? expectedReturnAt
      : (dbMaintenance?.expectedReturnAt ?? null);

  const returnTimeMs = resolvedExpectedReturnAt
    ? new Date(resolvedExpectedReturnAt).getTime()
    : Number.NaN;
  const showExpectedReturn =
    Number.isFinite(returnTimeMs) && returnTimeMs > Date.now();

  const channelLinks = resolvedSocialLinks
    .filter(
      (link): link is HomeSocialLinkDto & { platform: "instagram" | "whatsapp" } =>
        link.platform === "instagram" || link.platform === "whatsapp",
    )
    .map((link) => ({
      ...link,
      shortLabel: link.platform === "instagram" ? "Instagram" : "WhatsApp",
    }));

  const handleCheckAgain = async () => {
    setChecking(true);
    try {
      if (onCheckAgain) {
        await onCheckAgain();
      } else {
        await queryClient.invalidateQueries({ queryKey: ["site-status"] });
        await queryClient.invalidateQueries({ queryKey: ["home-config"] });
      }
    } finally {
      setChecking(false);
    }
  };

  const isPrivileged = canBypassMaintenance(user);

  return (
    <div className="portal-maintenance-page portal-subpage ui-soft-brutal">
      <header className="portal-maintenance__topbar">
        <PortalLogo
          logoSrc={resolvedLogo?.url}
          logoAlt={resolvedLogo?.alt || "IoT Club"}
        />
      </header>

      <div className="portal-maintenance__shell">
        <main>
          <article className="portal-maintenance__card">
            <div className="portal-maintenance__main">
              <div className="portal-maintenance__meta">
                <span className="portal-maintenance__badge">
                  <span
                    className="portal-maintenance__badge-square"
                    aria-hidden="true"
                  />
                  <span>MAINTENANCE</span>
                </span>
                <span className="portal-maintenance__portal-tag">
                  IOT CLUB &middot; SOI DAVV
                </span>
              </div>

              <h1 className="portal-maintenance__title">{displayTitle}</h1>
              <p className="portal-maintenance__desc">{displayMessage}</p>

              {showExpectedReturn && resolvedExpectedReturnAt ? (
                <div className="portal-maintenance__status-box tabular-nums">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Expected back: {formatDateTime(resolvedExpectedReturnAt)}
                  </span>
                </div>
              ) : (
                <p className="portal-maintenance__status-note">
                  Updates in progress - thanks for your patience.
                </p>
              )}
            </div>

            <aside className="portal-maintenance__actions">
              <button
                type="button"
                className="portal-maintenance__btn portal-maintenance__btn--primary"
                disabled={checking}
                onClick={() => {
                  void handleCheckAgain();
                }}
              >
                <RefreshCw
                  className={`h-4 w-4 ${checking ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>{checking ? "Checking..." : "Check Again"}</span>
              </button>

              {channelLinks.length > 0 ? (
                <div className="portal-maintenance__channels-block">
                  <p className="portal-maintenance__channels-label">
                    STAY UPDATED
                  </p>
                  <div className="portal-maintenance__channels-grid">
                    {channelLinks.map((link) => (
                      <a
                        key={link.id}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="portal-maintenance__btn portal-maintenance__btn--secondary"
                      >
                        <span className="portal-maintenance__btn-label">
                          <ChannelIcon platform={link.platform} />
                          <span>{link.shortLabel}</span>
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}
            </aside>
          </article>
        </main>

        <footer className="portal-maintenance__footer">
          {isPrivileged ? (
            <Link
              to={
                user?.role === "admin"
                  ? "/dashboard/admin/home"
                  : "/dashboard/events"
              }
              className="portal-maintenance__admin-link"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Dashboard</span>
            </Link>
          ) : user ? (
            <button
              type="button"
              onClick={() => {
                void logout();
              }}
              className="portal-maintenance__admin-link cursor-pointer border-0 bg-transparent p-0"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          ) : (
            <Link to="/login" className="portal-maintenance__admin-link">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin Sign In</span>
            </Link>
          )}
        </footer>
      </div>
    </div>
  );
}
