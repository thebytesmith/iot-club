import { Component, type ErrorInfo, type ReactNode } from "react";
import { Home, RefreshCw } from "lucide-react";
import "../../features/portal/portal.css";
import "../../features/portal/styles/pages/maintenance.css";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public override state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error is handled gracefully via fallback UI without exposing stack traces.
  }

  public override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const activeTheme =
      typeof document !== "undefined"
        ? (document.documentElement.getAttribute("data-theme") ?? "light")
        : "light";

    return (
      <div
        className="portal-maintenance-page portal-subpage ui-soft-brutal dot-paper-surface"
        data-theme={activeTheme}
      >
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
                    <span>ERROR</span>
                  </span>
                  <span className="portal-maintenance__portal-tag">
                    IOT CLUB &middot; SOI DAVV
                  </span>
                </div>

                <h1 className="portal-maintenance__title">
                  Something went wrong
                </h1>
                <p className="portal-maintenance__desc">
                  An unexpected hiccup interrupted this page. Try reloading, or
                  head back to the home page.
                </p>

                <p className="portal-maintenance__status-note">
                  If the issue continues, clear your browser cache and retry.
                </p>
              </div>

              <aside className="portal-maintenance__actions">
                <button
                  type="button"
                  className="portal-maintenance__btn portal-maintenance__btn--primary"
                  onClick={() => {
                    window.location.reload();
                  }}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Reload Page</span>
                </button>

                <div className="portal-maintenance__channels-block">
                  <div className="portal-maintenance__channels-grid">
                    <a
                      href="/"
                      className="portal-maintenance__btn portal-maintenance__btn--secondary"
                    >
                      <span className="portal-maintenance__btn-label">
                        <Home className="h-4 w-4" aria-hidden="true" />
                        <span>Go Home</span>
                      </span>
                    </a>
                  </div>
                </div>
              </aside>
            </article>
          </main>
        </div>
      </div>
    );
  }
}
