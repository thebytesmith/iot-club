import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  Cpu,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Sun,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "../../lib/auth-store";
import { formatNavbarDisplayName } from "../../lib/format-name";
import { useTheme } from "../../lib/theme-context";
import { StatusBadge } from "../ui/Primitives";
import { getInitials, getVisibleSidebarSections } from "./app-nav-config";

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const menuItemRefs = useRef<Array<HTMLElement | null>>([]);

  const visibleSections = getVisibleSidebarSections(user?.role ?? null);

  useEffect(() => {
    if (!userMenuOpen) return undefined;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setUserMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    if (userMenuOpen) {
      menuItemRefs.current[0]?.focus();
    }
  }, [userMenuOpen]);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setMobileNavOpen(false);
    await logout();
    void navigate("/login");
  };

  const handleMenuKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = menuItemRefs.current.filter(
      (el): el is HTMLElement => el !== null,
    );
    if (items.length === 0) return;

    const currentIndex = items.findIndex((el) => el === document.activeElement);

    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = items[(currentIndex + 1) % items.length];
      next?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = items[(currentIndex - 1 + items.length) % items.length];
      prev?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === "Tab") {
      setUserMenuOpen(false);
    }
  };

  const renderNavSections = (onNavigate?: () => void) => (
    <div className="space-y-4">
      {visibleSections.map((section) => (
        <div key={section.id}>
          {section.title ? (
            <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {section.title}
            </p>
          ) : null}
          <ul className="space-y-1">
            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `dash-nav-item flex min-h-11 lg:min-h-9 items-center gap-3 px-3 py-2 text-sm font-medium ${
                        isActive ? "dash-nav-item--active" : ""
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  return (
    <div
      data-theme={theme}
      className="ui-soft-brutal dashboard-theme flex min-h-dvh flex-col bg-canvas text-ink-primary"
    >
      <header className="dashboard-theme__header sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(true);
              }}
              aria-label="Open navigation menu"
              className="dash-btn dash-btn--secondary inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <Link
              to="/"
              className="flex min-w-0 items-center gap-2 font-semibold tracking-tight text-ink-primary"
            >
              <span className="dash-logo-mark flex h-8 w-8 shrink-0 items-center justify-center">
                <Cpu className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="truncate text-base">IoT Club</span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {user ? (
              <div ref={userMenuRef} className="relative">
                <button
                  ref={menuTriggerRef}
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                  aria-label={`Account menu for ${user.fullName}`}
                  title={user.fullName}
                  onClick={() => {
                    setUserMenuOpen((prev) => !prev);
                  }}
                  className="dash-user-pill flex min-h-11 max-w-[210px] items-center gap-2 px-2.5 py-1.5 text-left transition-colors duration-150 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:max-w-xs"
                >
                  {user.avatar?.url ? (
                    <img
                      src={user.avatar.url}
                      alt=""
                      className="h-7 w-7 shrink-0 rounded-full border border-line object-cover"
                    />
                  ) : (
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-accent-soft text-xs font-semibold text-accent-text"
                      aria-hidden="true"
                    >
                      {getInitials(user.fullName)}
                    </span>
                  )}
                  <span className="min-w-0 truncate text-sm font-medium text-ink-primary">
                    {formatNavbarDisplayName(user.fullName)}
                  </span>
                  <StatusBadge tone="accent">{user.role}</StatusBadge>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-ink-secondary"
                    aria-hidden="true"
                  />
                </button>

                {userMenuOpen ? (
                  <div
                    role="menu"
                    aria-label="Account menu"
                    onKeyDown={handleMenuKeyDown}
                    className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-md border-[1.5px] border-line-strong bg-surface py-1 shadow-[4px_4px_0_0_var(--shadow-ink)]"
                  >
                    <Link
                      ref={(el) => {
                        menuItemRefs.current[0] = el;
                      }}
                      to="/dashboard/profile"
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                      }}
                      className="flex min-h-11 items-center gap-2.5 px-3 py-2 text-sm font-medium text-ink-primary hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none"
                    >
                      <UserIcon
                        className="h-4 w-4 shrink-0 text-ink-secondary"
                        aria-hidden="true"
                      />
                      <span>Profile &amp; Sessions</span>
                    </Link>
                    <button
                      ref={(el) => {
                        menuItemRefs.current[1] = el;
                      }}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        toggleTheme();
                      }}
                      className="flex min-h-11 w-full items-center justify-between gap-2.5 px-3 py-2 text-left text-sm font-medium text-ink-primary hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none"
                    >
                      <span className="flex items-center gap-2.5">
                        {theme === "dark" ? (
                          <Sun
                            className="h-4 w-4 shrink-0 text-ink-secondary"
                            aria-hidden="true"
                          />
                        ) : (
                          <Moon
                            className="h-4 w-4 shrink-0 text-ink-secondary"
                            aria-hidden="true"
                          />
                        )}
                        <span>Theme</span>
                      </span>
                      <span className="font-mono text-xs uppercase text-ink-secondary">
                        {theme === "dark" ? "Dark" : "Light"}
                      </span>
                    </button>
                    <div
                      role="separator"
                      className="my-1 border-t border-line"
                    />
                    <button
                      ref={(el) => {
                        menuItemRefs.current[2] = el;
                      }}
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="dash-logout-item flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left text-sm font-medium"
                    >
                      <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Log Out</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium text-ink-primary hover:bg-subtle sm:min-h-9"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex min-h-11 items-center rounded-md bg-accent px-3 py-2 text-sm font-medium text-ink-inverse hover:bg-accent-hover sm:min-h-9"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {mobileNavOpen ? (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="modal-scrim fixed inset-0 bg-scrim"
            onClick={() => {
              setMobileNavOpen(false);
            }}
          />
          <nav className="modal-panel relative z-50 flex w-72 max-w-[85vw] flex-col border-r border-line-strong bg-surface p-4">
            <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
              <span className="text-sm font-semibold text-ink-primary">
                Navigation
              </span>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                }}
                aria-label="Close navigation menu"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-ink-secondary hover:bg-subtle"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {renderNavSections(() => {
                setMobileNavOpen(false);
              })}
            </div>
          </nav>
        </div>
      ) : null}

      <div className="dashboard-theme__main flex w-full flex-1">
        <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6">
          <aside className="dashboard-theme__sidebar hidden w-60 shrink-0 p-3 lg:block">
            <nav aria-label="Primary navigation">{renderNavSections()}</nav>
          </aside>

          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>

      <footer className="dashboard-theme__footer py-4">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 text-xs text-ink-muted sm:flex-row sm:items-center sm:px-6">
          <span>IoT Club - School of Instrumentation</span>
        </div>
      </footer>
    </div>
  );
}
