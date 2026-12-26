import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  NotificationPreferenceDto,
  UserPublicDto,
  UserRole,
} from "@iot-club/shared";
import { AuthContext, type AuthState } from "../lib/auth-store";
import { AnnouncementsNotificationsPage } from "./communications/AnnouncementsNotificationsPage";
import { ParticipantDashboardPage } from "./hackathons/ParticipantDashboardPage";

function makeAuthValue(role: UserRole): AuthState {
  const user: UserPublicDto = {
    id: `user-${role}`,
    fullName: "Neha Kulkarni",
    email: `${role}@iot.edu`,
    role,
    status: "active",
    createdAt: "2026-07-01T00:00:00Z",
    updatedAt: "2026-07-01T00:00:00Z",
  };
  return {
    user,
    isBootstrapping: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    setUser: vi.fn(),
  };
}

function renderWithAuth(ui: React.ReactElement, role: UserRole) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <AuthContext.Provider value={makeAuthValue(role)}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>{ui}</MemoryRouter>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

describe("Participant Dashboard & Notification Preference Updates", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("removes Browse Hackathons and Events Calendar header buttons from ParticipantDashboardPage", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (url.includes("/hackathons") || url.includes("/registrations/me")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [],
              meta: { requestId: "req-part" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }

      return Promise.resolve(
        new Response(JSON.stringify({ success: false }), { status: 404 }),
      );
    });

    renderWithAuth(<ParticipantDashboardPage />, "participant");

    expect(
      screen.getByRole("heading", {
        name: /hackathon & event participant dashboard/i,
      }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.queryByRole("link", { name: /browse hackathons/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: /events calendar/i }),
      ).not.toBeInTheDocument();
    });
  });

  it("renders Email notification labels with (soon) while keeping checkboxes functional and persisted", async () => {
    const user = userEvent.setup();
    let prefs: NotificationPreferenceDto = {
      inAppEnabled: true,
      emailAnnouncements: true,
      emailEventReminders: false,
      emailPointUpdates: true,
    };

    const putPayloads: Array<Partial<NotificationPreferenceDto>> = [];

    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (url.includes("/notifications/preferences")) {
        if (init?.method === "PUT" && typeof init.body === "string") {
          const patch = JSON.parse(
            init.body,
          ) as Partial<NotificationPreferenceDto>;
          putPayloads.push(patch);
          prefs = { ...prefs, ...patch };
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: prefs,
              meta: { requestId: "req-pref" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }

      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: [],
            meta: { requestId: "req-comm" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    renderWithAuth(<AnnouncementsNotificationsPage />, "member");

    const emailAnnCheckbox = await screen.findByRole("checkbox", {
      name: /email announcements \(soon\)/i,
    });
    const emailRemCheckbox = screen.getByRole("checkbox", {
      name: /email event reminders \(soon\)/i,
    });

    expect(emailAnnCheckbox).toBeChecked();
    expect(emailRemCheckbox).not.toBeChecked();

    await user.click(emailRemCheckbox);

    await waitFor(() => {
      expect(putPayloads).toContainEqual({ emailEventReminders: true });
    });
    await waitFor(() => {
      expect(emailRemCheckbox).toBeChecked();
    });
  });
});
