import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Menu, Moon, Sun, X } from "lucide-react";
import type { HomeNavbarLogoDto, HomePageResponseDto } from "@iot-club/shared";
import { apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { useTheme } from "../../lib/theme-context";
import { PortalLogo } from "./PortalLogo";

export type PortalRouteId =
  "projects" | "events" | "hackathons" | "join" | "auth";

interface PortalNavItem {
  id: string;
  label: string;
  to: string;
  scrollTargetId?: string;
}

const HOME_NAV_LINKS: readonly PortalNavItem[] = [
  { id: "home", label: "Home", to: "/", scrollTargetId: "home" },
  {
    id: "projects",
    label: "Projects",
    to: "/#projects",
    scrollTargetId: "projects",
  },
  { id: "events", label: "Events", to: "/#events", scrollTargetId: "events" },
  { id: "people", label: "People", to: "/#people", scrollTargetId: "people" },
  { id: "join", label: "Join", to: "/#join", scrollTargetId: "join" },
];

const SUBPAGE_CENTER_LINKS: readonly PortalNavItem[] = [
  { id: "projects", label: "Projects", to: "/projects" },
  { id: "events", label: "Events", to: "/events" },
  { id: "hackathons", label: "Hackathons", to: "/hackathons" },
];

export function PortalNavbar({
  activeRoute,
  navbarLogo,
}: {
  activeRoute?: PortalRouteId | undefined;
  navbarLogo?: HomeNavbarLogoDto | null | undefined;
}) {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isSubpage = Boolean(activeRoute);
  const navLinks = isSubpage ? SUBPAGE_CENTER_LINKS : HOME_NAV_LINKS;

  const [activeId, setActiveId] = useState<string>(
    activeRoute && activeRoute !== "auth"
      ? activeRoute
      : activeRoute
        ? ""
        : "home",
  );
  const [menuOpen, setMenuOpen] = useState(false);

  const homeConfigQuery = useQuery({
    queryKey: ["home-config"],
    queryFn: async () =>
      (await apiRequest<HomePageResponseDto>("/home-config")).data,
    enabled: navbarLogo === undefined,
  });

  const resolvedLogo =
    navbarLogo !== undefined
      ? navbarLogo
      : homeConfigQuery.data?.config.navbarLogo;
  const logoSrc = resolvedLogo?.url;
  const logoAlt = resolvedLogo?.alt || "IoT Club";

  const dashboardPath =
    user?.role === "participant"
      ? "/dashboard/participant"
      : "/dashboard/events";

  const rightCta = user
    ? { label: "Dashboard", to: dashboardPath }
    : activeRoute === "join"
      ? { label: "Sign In", to: "/login" }
      : isSubpage
        ? { label: "Join", to: "/join" }
        : { label: "Sign In", to: "/login" };

  useEffect(() => {
    if (activeRoute) {
      setActiveId(activeRoute === "auth" ? "" : activeRoute);
      return undefined;
    }
    const sections = HOME_NAV_LINKS.map((item) =>
      item.scrollTargetId ? document.getElementById(item.scrollTargetId) : null,
    ).filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0 || typeof IntersectionObserver === "undefined") {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        });
      },
      { rootMargin: "-30% 0px -55% 0px", threshold: 0 },
    );

    sections.forEach((section) => {
      observer.observe(section);
    });
    return () => {
      observer.disconnect();
    };
  }, [activeRoute]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const handleHomeAnchorClick = useCallback(
    (e: MouseEvent<HTMLAnchorElement>, targetId: string) => {
      setMenuOpen(false);
      const el = document.getElementById(targetId);
      if (el) {
        e.preventDefault();
        setActiveId(targetId);
        const prefersReduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        el.scrollIntoView({
          behavior: prefersReduced ? "auto" : "smooth",
          block: "start",
        });
        window.history.replaceState(null, "", `#${targetId}`);
        el.focus({ preventScroll: true });
      }
    },
    [],
  );

  return (
    <header
      className={`portal-header ${isSubpage ? "portal-header--subpage" : ""}`.trim()}
    >
      <nav
        className={`portal-nav ${isSubpage ? "portal-nav--subpage" : ""}`}
        aria-label="Primary"
      >
        <PortalLogo
          logoSrc={logoSrc}
          logoAlt={logoAlt}
          onClick={(e) => {
            if (!isSubpage) {
              handleHomeAnchorClick(e, "home");
            } else {
              setMenuOpen(false);
            }
          }}
        />

        <div
          className={`portal-nav__pill-wrap ${
            isSubpage ? "portal-nav__pill-wrap--compact" : ""
          }`}
        >
          <ul
            className={`portal-nav__pill-links ${
              isSubpage ? "portal-nav__pill-links--compact" : ""
            }`}
          >
            {navLinks.map(({ id, label, to, scrollTargetId }) => {
              const isCurrent = activeId === id;
              const useAnchor = !isSubpage && Boolean(scrollTargetId);
              return (
                <li key={id}>
                  {useAnchor && scrollTargetId ? (
                    <a
                      href={`#${scrollTargetId}`}
                      className={`portal-nav__link ${
                        isCurrent ? "target-current" : ""
                      }`}
                      aria-current={isCurrent ? "true" : "false"}
                      onClick={(e) => {
                        handleHomeAnchorClick(e, scrollTargetId);
                      }}
                    >
                      <span>{label}</span>
                      <span
                        className="portal-nav__indicator"
                        aria-hidden="true"
                      />
                    </a>
                  ) : (
                    <Link
                      to={to}
                      className={`portal-nav__link ${
                        isCurrent ? "target-current" : ""
                      }`}
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={() => {
                        setMenuOpen(false);
                      }}
                    >
                      <span>{label}</span>
                      <span
                        className="portal-nav__indicator"
                        aria-hidden="true"
                      />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="portal-nav__actions">
          <button
            type="button"
            onClick={toggleTheme}
            className="portal-nav__theme-btn"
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

          {user?.role === "admin" ? (
            <Link to="/dashboard/admin/home" className="portal-nav__admin-btn">
              Edit Home
            </Link>
          ) : null}

          <Link to={rightCta.to} className="portal-nav__cta-btn">
            <span className="portal-nav__cta-label">{rightCta.label}</span>
          </Link>

          <button
            type="button"
            className="portal-nav__menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="portal-mobile-drawer"
            aria-label={
              menuOpen ? "Close navigation menu" : "Open navigation menu"
            }
            onClick={() => {
              setMenuOpen((prev) => !prev);
            }}
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </nav>

      {menuOpen ? (
        <div id="portal-mobile-drawer" className="portal-nav__mobile-drawer">
          <ul className="portal-nav__mobile-list">
            {navLinks.map(({ id, label, to, scrollTargetId }) => {
              const isCurrent = activeId === id;
              const useAnchor = !isSubpage && Boolean(scrollTargetId);
              return (
                <li key={id}>
                  {useAnchor && scrollTargetId ? (
                    <a
                      href={`#${scrollTargetId}`}
                      className={`portal-nav__mobile-link ${
                        isCurrent ? "is-active" : ""
                      }`}
                      aria-current={isCurrent ? "true" : "false"}
                      onClick={(e) => {
                        handleHomeAnchorClick(e, scrollTargetId);
                      }}
                    >
                      {label}
                    </a>
                  ) : (
                    <Link
                      to={to}
                      className={`portal-nav__mobile-link ${
                        isCurrent ? "is-active" : ""
                      }`}
                      aria-current={isCurrent ? "page" : undefined}
                      onClick={() => {
                        setMenuOpen(false);
                      }}
                    >
                      {label}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="portal-nav__mobile-extra">
            <Link
              to={user ? dashboardPath : "/login"}
              onClick={() => {
                setMenuOpen(false);
              }}
            >
              {user ? "Dashboard" : "Sign In"}
            </Link>
            {user?.role === "admin" ? (
              <Link
                to="/dashboard/admin/home"
                onClick={() => {
                  setMenuOpen(false);
                }}
              >
                Edit Home
              </Link>
            ) : null}
          </div>
          <div className="portal-nav__mobile-theme-row">
            <span className="portal-nav__mobile-theme-label">Theme</span>
            <button
              type="button"
              onClick={toggleTheme}
              className="portal-nav__mobile-theme-btn"
              aria-label={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-4 w-4" aria-hidden="true" />
                  <span>Dark</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" aria-hidden="true" />
                  <span>Light</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
