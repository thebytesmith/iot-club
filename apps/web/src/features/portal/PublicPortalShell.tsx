import type { ReactNode } from "react";
import { useTheme } from "../../lib/theme-context";
import { PortalFooter } from "./PortalFooter";
import { PortalNavbar, type PortalRouteId } from "./PortalNavbar";
import "./portal.css";

export function PublicPortalShell({
  activeRoute,
  eyebrow,
  title,
  subtitle,
  heroTone = "blue",
  heroAction,
  children,
}: {
  activeRoute: Exclude<PortalRouteId, "auth">;
  eyebrow: string;
  title: string;
  subtitle: string;
  heroTone?: "blue" | "teal" | "dark";
  heroAction?: ReactNode;
  children: ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <div className="portal-subpage portal-public ui-soft-brutal" data-theme={theme}>
      <a
        href="#public-main"
        className="portal-skip-link portal-visually-hidden"
      >
        Skip to main content
      </a>

      <PortalNavbar activeRoute={activeRoute} />

      <section
        className={`portal-subpage__hero ${
          heroTone === "teal"
            ? "portal-subpage__hero--teal"
            : heroTone === "dark"
              ? "portal-subpage__hero--dark"
              : ""
        }`}
      >
        <div className="portal-subpage__container">
          <span className="portal-subpage__eyebrow">{eyebrow}</span>
          <div className="portal-subpage__hero-row">
            <div>
              <h1 className="portal-subpage__title">{title}</h1>
              <p className="portal-subpage__subtitle">{subtitle}</p>
            </div>
            {heroAction ? <div>{heroAction}</div> : null}
          </div>
        </div>
      </section>

      <main id="public-main" tabIndex={-1} className="portal-subpage__main">
        <div className="portal-subpage__container">{children}</div>
      </main>

      <PortalFooter />
    </div>
  );
}
