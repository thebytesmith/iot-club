import { MemoryRouter } from "react-router-dom";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { UserPublicDto, UserRole } from "@iot-club/shared";
import { AuthContext, type AuthState } from "../../lib/auth-store";
import { ThemeProvider } from "../../lib/theme-context";
import { AppShell } from "./AppShell";

function makeUser(role: UserRole, fullName = "Aarav Sharma"): UserPublicDto {
  return {
    id: `user-${role}`,
    fullName,
    email: `${role}@example.com`,
    role,
    status: "active",
    createdAt: "2026-07-01T00:00:00Z",
    updatedAt: "2026-07-01T00:00:00Z",
  };
}

function renderShell(role: UserRole, fullName = "Aarav Sharma") {
  const logoutMock = vi.fn().mockResolvedValue(undefined);
  const authValue: AuthState = {
    user: makeUser(role, fullName),
    isBootstrapping: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: logoutMock,
    refreshUser: vi.fn(),
    setUser: vi.fn(),
  };

  render(
    <ThemeProvider>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={["/dashboard/events"]}>
          <AppShell>
            <div>Workspace Body</div>
          </AppShell>
        </MemoryRouter>
      </AuthContext.Provider>
    </ThemeProvider>,
  );

  return { logoutMock };
}

describe("AppShell navigation, navbar dropdown, and footer", () => {
  it("renders participant sidebar without Public Home or Profile & Sessions and renames Dashboard", () => {
    renderShell("participant");

    const sidebar = screen.getByRole("navigation", {
      name: /primary navigation/i,
    });
    expect(within(sidebar).getByText("Dashboard")).toBeInTheDocument();
    expect(within(sidebar).getByText("Events")).toBeInTheDocument();
    expect(within(sidebar).getByText("Hackathons")).toBeInTheDocument();
    expect(within(sidebar).getByText("My Registrations")).toBeInTheDocument();

    expect(
      within(sidebar).queryByText("Hackathon Dashboard"),
    ).not.toBeInTheDocument();
    expect(within(sidebar).queryByText("Public Home")).not.toBeInTheDocument();
    expect(
      within(sidebar).queryByText("Profile & Sessions"),
    ).not.toBeInTheDocument();
    expect(within(sidebar).queryByText("Projects")).not.toBeInTheDocument();
    expect(
      screen.getByText("IoT Club - School of Instrumentation"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "IoT Club" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("renders sectioned sidebar for member without Administration or Public Home", () => {
    renderShell("member");

    const sidebar = screen.getByRole("navigation", {
      name: /primary navigation/i,
    });
    expect(within(sidebar).getByText("Activities")).toBeInTheDocument();
    expect(within(sidebar).getByText("Club & Growth")).toBeInTheDocument();
    expect(
      within(sidebar).queryByText("Administration"),
    ).not.toBeInTheDocument();
    expect(within(sidebar).queryByText("Public Home")).not.toBeInTheDocument();
    expect(
      within(sidebar).queryByText("Profile & Sessions"),
    ).not.toBeInTheDocument();
    expect(within(sidebar).getByText("Projects")).toBeInTheDocument();
    expect(
      within(sidebar).getByText("Points & Leaderboard"),
    ).toBeInTheDocument();
    expect(within(sidebar).queryByText(/skills/i)).not.toBeInTheDocument();
  });

  it("renders authorized sections for core and Operations/Administration without personal items for admin", () => {
    const coreView = render(
      <AuthContext.Provider
        value={{
          user: makeUser("core"),
          isBootstrapping: false,
          login: vi.fn(),
          register: vi.fn(),
          logout: vi.fn(),
          refreshUser: vi.fn(),
          setUser: vi.fn(),
        }}
      >
        <MemoryRouter>
          <AppShell>
            <div>Core Body</div>
          </AppShell>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    const coreSidebar = screen.getByRole("navigation", {
      name: /primary navigation/i,
    });
    expect(
      within(coreSidebar).queryByText(/skills/i),
    ).not.toBeInTheDocument();
    expect(
      within(coreSidebar).queryByText("My Registrations"),
    ).not.toBeInTheDocument();
    expect(
      within(coreSidebar).queryByText("My Attendance"),
    ).not.toBeInTheDocument();
    expect(within(coreSidebar).getByText("Administration")).toBeInTheDocument();
    expect(
      within(coreSidebar).getByText("Member Directory"),
    ).toBeInTheDocument();
    expect(
      within(coreSidebar).queryByText("Audit Logs"),
    ).not.toBeInTheDocument();
    const coreLinks = within(coreSidebar)
      .getAllByRole("link")
      .map((el) => el.textContent.trim());
    expect(coreLinks.slice(0, 4)).toEqual([
      "Events",
      "Hackathons",
      "Projects",
      "Points & Leaderboard",
    ]);
    coreView.unmount();

    renderShell("admin");
    const adminSidebar = screen.getByRole("navigation", {
      name: /primary navigation/i,
    });
    expect(within(adminSidebar).getByText("Operations")).toBeInTheDocument();
    expect(
      within(adminSidebar).queryByText(/skills/i),
    ).not.toBeInTheDocument();
    expect(
      within(adminSidebar).queryByText("My Registrations"),
    ).not.toBeInTheDocument();
    expect(
      within(adminSidebar).queryByText("My Attendance"),
    ).not.toBeInTheDocument();
    expect(
      within(adminSidebar).getByText("Applications & Approvals"),
    ).toBeInTheDocument();
    expect(
      within(adminSidebar).getByText("Member Directory"),
    ).toBeInTheDocument();
    expect(
      within(adminSidebar).getByText("Home Page Editor"),
    ).toBeInTheDocument();
    expect(
      within(adminSidebar).queryByText("Academic Periods"),
    ).not.toBeInTheDocument();
    expect(within(adminSidebar).getByText("Audit Logs")).toBeInTheDocument();
  });

  it("formats long names in the navbar trigger while keeping full name accessible", () => {
    renderShell("member", "Pranav Kumar Sharma");
    const trigger = screen.getByRole("button", {
      name: /account menu for pranav kumar sharma/i,
    });
    expect(trigger).toHaveAttribute("title", "Pranav Kumar Sharma");
    expect(within(trigger).getByText("P. K. Sharma")).toBeInTheDocument();
  });

  it("opens navbar user dropdown with Profile & Sessions and Log Out and closes on Escape or outside click", async () => {
    const user = userEvent.setup();
    const { logoutMock } = renderShell("member");

    const trigger = screen.getByRole("button", { name: /account menu for/i });
    await user.click(trigger);

    const menu = screen.getByRole("menu", { name: /account menu/i });
    expect(
      within(menu).getByRole("menuitem", { name: /profile & sessions/i }),
    ).toHaveAttribute("href", "/dashboard/profile");
    expect(
      within(menu).getByRole("menuitem", { name: /log out/i }),
    ).toBeInTheDocument();

    // Escape closes menu
    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("menu", { name: /account menu/i }),
    ).not.toBeInTheDocument();

    // Re-open and click outside to dismiss
    await user.click(trigger);
    expect(
      screen.getByRole("menu", { name: /account menu/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByText("Workspace Body"));
    expect(
      screen.queryByRole("menu", { name: /account menu/i }),
    ).not.toBeInTheDocument();

    // Re-open and trigger Log Out
    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: /log out/i }));
    expect(logoutMock).toHaveBeenCalledTimes(1);
  });

  it("defaults dashboard theme to dark and toggles between dark and light mode inside the account menu", async () => {
    const user = userEvent.setup();
    renderShell("admin");

    const themeRoot = document.querySelector(".dashboard-theme");
    expect(themeRoot).toHaveAttribute("data-theme", "dark");

    await user.click(
      screen.getByRole("button", { name: /account menu for/i }),
    );
    const toggle = screen.getByRole("menuitem", { name: /theme/i });
    expect(toggle).toHaveTextContent(/dark/i);
    await user.click(toggle);

    expect(themeRoot).toHaveAttribute("data-theme", "light");
    expect(toggle).toHaveTextContent(/light/i);
  });
});
