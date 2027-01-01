import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_HOME_PAGE_CONFIG } from "@iot-club/shared";
import { AuthContext, type AuthState } from "../../lib/auth-store";
import { AuthLayout } from "./AuthLayout";
import {
  AuthPage,
  ForgotPasswordPage,
  ResetPasswordPage,
} from "./AuthPages";

function LocationDisplay() {
  const loc = useLocation();
  return (
    <div data-testid="current-location">
      {loc.pathname}
      {loc.search}
    </div>
  );
}

function renderAuthRoute(
  initialEntry: string,
  loginSpy = vi.fn().mockResolvedValue({ role: "member" }),
) {
  const authValue: AuthState = {
    user: null,
    isBootstrapping: false,
    login: loginSpy,
    register: vi.fn().mockResolvedValue({ role: "member" }),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    setUser: vi.fn(),
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <AuthContext.Provider value={authValue}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <LocationDisplay />
          <Routes>
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<AuthPage />} />
              <Route path="/register" element={<AuthPage />} />
              <Route path="/register-participant" element={<AuthPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>
            <Route
              path="/dashboard/events"
              element={<div>Member Dashboard</div>}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

describe("AuthLayout and Unified Tabbed AuthPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders all auth routes without a sidebar and shows public navbar and footer", () => {
    const cases: Array<{
      path: string;
      eyebrow?: string;
      heading: RegExp;
    }> = [
      {
        path: "/login",
        heading: /^sign in$/i,
      },
      {
        path: "/register",
        heading: /club member sign up/i,
      },
      {
        path: "/register-participant",
        heading: /participant account/i,
      },
      {
        path: "/forgot-password",
        eyebrow: "PASSWORD RECOVERY",
        heading: /forgot password/i,
      },
      {
        path: "/reset-password",
        eyebrow: "PASSWORD RESET",
        heading: /set new password/i,
      },
    ];

    for (const c of cases) {
      const view = renderAuthRoute(c.path);
      expect(
        screen.queryByRole("navigation", { name: /primary navigation/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("navigation", { name: /^primary$/i }),
      ).toBeInTheDocument();
      if (c.eyebrow) {
        expect(screen.getByText(c.eyebrow)).toBeInTheDocument();
      }
      expect(
        screen.getByRole("heading", { name: c.heading }),
      ).toBeInTheDocument();
      expect(
        screen.getByText("IoT Club - School of Instrumentation"),
      ).toBeInTheDocument();
      view.unmount();
    }
  });

  it("synchronizes tabs with URL, preserves ?next= query params, supports arrow keys, preserves inputs, and clears errors on switch", async () => {
    const user = userEvent.setup();
    const loginSpy = vi
      .fn()
      .mockRejectedValue(new Error("Invalid email or password"));
    renderAuthRoute("/login?next=%2Fdashboard%2Fhackathons%2F123", loginSpy);

    const signInTab = screen.getByRole("tab", { name: /^sign in$/i });
    const participantTab = screen.getByRole("tab", {
      name: /^participant$/i,
    });
    const memberTab = screen.getByRole("tab", { name: /^club member$/i });
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getByText(/^sign up$/i)).toBeInTheDocument();

    expect(signInTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("current-location")).toHaveTextContent(
      "/login?next=%2Fdashboard%2Fhackathons%2F123",
    );

    const signInPanel = screen.getByRole("tabpanel", { name: /sign in/i });
    const emailInput = within(signInPanel).getByLabelText(/email address/i);
    const passwordInput = within(signInPanel).getByLabelText(/^password$/i);

    await user.type(emailInput, "ada@iot.edu");
    await user.type(passwordInput, "StrongPassword123!");
    await user.click(within(signInPanel).getByRole("button", { name: /^sign in$/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /unable to sign in\. please try again\./i,
      );
    });

    // Switch tab via ArrowRight -> Participant Pass, preserving ?next= and clearing error
    signInTab.focus();
    await user.keyboard("{ArrowRight}");

    expect(participantTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("current-location")).toHaveTextContent(
      "/register-participant?next=%2Fdashboard%2Fhackathons%2F123",
    );
    expect(
      screen.queryByText(/unable to sign in\. please try again\./i),
    ).not.toBeInTheDocument();

    // Switch to Club Member tab and test inline switch link back to Participant
    await user.click(memberTab);
    expect(memberTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("current-location")).toHaveTextContent(
      "/register?next=%2Fdashboard%2Fhackathons%2F123",
    );

    const inlineParticipantBtn = screen.getByRole("button", {
      name: /^participant$/i,
    });
    await user.click(inlineParticipantBtn);
    expect(participantTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText(/for hackathons, only the team leader needs an account/i),
    ).toBeInTheDocument();

    // Switch back to Sign In and verify typed email was preserved
    await user.click(signInTab);
    expect(
      within(screen.getByRole("tabpanel", { name: /sign in/i })).getByLabelText(
        /email address/i,
      ),
    ).toHaveValue("ada@iot.edu");
  });

  it("toggles password visibility accessibly and submits sign-in credentials", async () => {
    const user = userEvent.setup();
    const loginSpy = vi.fn().mockResolvedValue({ role: "member" });
    renderAuthRoute("/login", loginSpy);

    const signInPanel = screen.getByRole("tabpanel", { name: /sign in/i });
    const passwordInput = within(signInPanel).getByLabelText(/^password$/i);
    expect(passwordInput).toHaveAttribute("type", "password");

    const toggleBtn = within(signInPanel).getByRole("button", {
      name: /show password/i,
    });
    await user.click(toggleBtn);
    expect(passwordInput).toHaveAttribute("type", "text");
    expect(
      within(signInPanel).getByRole("button", { name: /hide password/i }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.type(
      within(signInPanel).getByLabelText(/email address/i),
      "ada@iot.edu",
    );
    await user.type(passwordInput, "StrongPassword123!");
    await user.click(
      within(signInPanel).getByRole("button", { name: /^sign in$/i }),
    );

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({
        email: "ada@iot.edu",
        password: "StrongPassword123!",
      });
    });
  });

  it("submits forgot-password form and renders confirmation alert", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (url.includes("/home-config")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: {
                config: { ...DEFAULT_HOME_PAGE_CONFIG, updatedAt: null },
                featuredProjects: [],
              },
              meta: { requestId: "req-hc" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }

      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: { accepted: true },
            meta: { requestId: "req-forgot" },
          }),
          { status: 202, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    renderAuthRoute("/forgot-password");

    await user.type(screen.getByLabelText(/email address/i), "member@iot.edu");
    await user.click(screen.getByRole("button", { name: /send reset link/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/if an active account exists for that email address/i),
      ).toBeInTheDocument();
    });
  });
});
