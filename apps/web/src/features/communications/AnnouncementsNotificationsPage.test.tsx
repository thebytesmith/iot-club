import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../lib/auth-context";
import { AnnouncementsNotificationsPage } from "./AnnouncementsNotificationsPage";

describe("AnnouncementsNotificationsPage M-02", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("surfaces markReadMutation errors via ErrorBanner instead of swallowing them", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (url.includes("/auth/refresh")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: {
                accessToken: "tok",
                user: {
                  id: "u1",
                  email: "member@iot.edu",
                  fullName: "Member User",
                  role: "member",
                  status: "active",
                  totalPoints: 0,
                  createdAt: new Date().toISOString(),
                },
              },
              meta: { requestId: "r-ref" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.includes("/users/me")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: {
                id: "u1",
                email: "member@iot.edu",
                fullName: "Member User",
                role: "member",
                status: "active",
                totalPoints: 0,
                createdAt: new Date().toISOString(),
              },
              meta: { requestId: "r-me" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.includes("/notifications/n1/read")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: false,
              error: {
                code: "INTERNAL_ERROR",
                message: "Could not mark notification read",
                requestId: "r-err",
              },
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.includes("/notifications/preferences")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: {
                emailEnabled: true,
                inAppEnabled: true,
                eventReminders: true,
                hackathonUpdates: true,
                announcements: true,
              },
              meta: { requestId: "r-pref" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.includes("/notifications")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [
                {
                  id: "n1",
                  title: "Lab Notice",
                  body: "Check safety gear",
                  type: "announcement",
                  isRead: false,
                  createdAt: new Date().toISOString(),
                },
              ],
              meta: { requestId: "r-notif" },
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
            meta: { requestId: "r-ok" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthProvider>
            <AnnouncementsNotificationsPage />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const markReadBtn = await screen.findByRole("button", {
      name: /^read$/i,
    });
    await user.click(markReadBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/could not mark notification read/i),
      ).toBeInTheDocument();
    });
  });
});
