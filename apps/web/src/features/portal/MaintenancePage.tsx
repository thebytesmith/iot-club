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
import {
  InstagramIcon,
  WhatsAppIcon,
} from "../../components/ui/BrandIcons";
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
    return <InstagramIcon size={16} />;
  }
  return <WhatsAppIcon size={16} />;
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
