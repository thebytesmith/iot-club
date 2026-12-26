import { Outlet } from "react-router-dom";
import { PortalFooter } from "../portal/PortalFooter";
import { PortalNavbar } from "../portal/PortalNavbar";
import "../portal/portal.css";

export function AuthLayout() {
  return (
    <div className="portal-subpage">
      <a href="#auth-main" className="portal-skip-link portal-visually-hidden">
        Skip to main content
      </a>

      <PortalNavbar activeRoute="auth" />

      <main id="auth-main" tabIndex={-1} className="portal-auth-main">
        <Outlet />
      </main>

      <PortalFooter />
    </div>
  );
}
