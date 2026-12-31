import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Compass, Home, Moon, Sun } from "lucide-react";
import type { HomePageResponseDto } from "@iot-club/shared";
import { apiRequest } from "../../lib/api-client";
import { useTheme } from "../../lib/theme-context";
import { PortalLogo } from "./PortalLogo";
import { useDotSpotlight } from "./useDotSpotlight";
import "./portal.css";
import "./styles/pages/maintenance.css";

export function NotFoundPage() {
  const { theme, toggleTheme } = useTheme();
  const dotRef = useDotSpotlight<HTMLDivElement>();

  const homeConfigQuery = useQuery({
    queryKey: ["home-config"],
    queryFn: async () =>
      (await apiRequest<HomePageResponseDto>("/home-config")).data,
    staleTime: 30_000,
    retry: false,
  });

  const resolvedLogo = homeConfigQuery.data?.config.navbarLogo;

  return (
    <div
      ref={dotRef}
      className="portal-maintenance-page portal-subpage ui-soft-brutal dot-paper-surface"
      data-theme={theme}
    >
      <header className="portal-maintenance__topbar">
        <PortalLogo
          logoSrc={resolvedLogo?.url}
          logoAlt={resolvedLogo?.alt || "IoT Club"}
        />

        <button
          type="button"
          className="portal-nav__theme-btn"
          onClick={toggleTheme}
          aria-label={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          title={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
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
                  <span>404</span>
                </span>
                <span className="portal-maintenance__portal-tag">
                  IOT CLUB &middot; SOI DAVV
                </span>
              </div>

              <h1 className="portal-maintenance__title">Page not found</h1>
              <p className="portal-maintenance__desc">
                The page you are looking for may have moved, been removed, or the
                address might have a typo.
              </p>

              <p className="portal-maintenance__status-note">
                Check the URL or jump back to the portal below.
              </p>
            </div>

            <aside className="portal-maintenance__actions">
              <Link
                to="/"
                className="portal-maintenance__btn portal-maintenance__btn--primary"
              >
                <Home className="h-4 w-4" aria-hidden="true" />
                <span>Back to Home</span>
              </Link>

              <div className="portal-maintenance__channels-block">
                <p className="portal-maintenance__channels-label">EXPLORE</p>
                <div className="portal-maintenance__channels-grid">
                  <Link
                    to="/events"
                    className="portal-maintenance__btn portal-maintenance__btn--secondary"
                  >
                    <span className="portal-maintenance__btn-label">
                      <Compass className="h-4 w-4" aria-hidden="true" />
                      <span>Browse Events</span>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </aside>
          </article>
        </main>
      </div>
    </div>
  );
}
