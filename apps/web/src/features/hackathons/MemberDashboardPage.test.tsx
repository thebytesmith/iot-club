import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MemberDashboardDto, UserPublicDto } from "@iot-club/shared";
import { AuthContext } from "../../lib/auth-store";
import { ToastProvider } from "../../components/ui/Toast";
import { MemberDashboardPage } from "./MemberDashboardPage";

const MEMBER_USER: UserPublicDto = {
  id: "u-me",
  fullName: "Aarav Mehta",
  email: "aarav@iot.test",
  role: "member",
  status: "active",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

function renderMemberDashboard(payload: MemberDashboardDto) {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(
      JSON.stringify({
        success: true,
        data: payload,
        meta: { requestId: "req-md" },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    ),
  );

  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider
        value={{
          user: MEMBER_USER,
          isBootstrapping: false,
          login: vi.fn(),
          register: vi.fn(),
          logout: vi.fn(),
          refreshUser: vi.fn(),
          setUser: vi.fn(),
        }}
      >
        <MemoryRouter>
          <ToastProvider>
            <MemberDashboardPage />
          </ToastProvider>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe("MemberDashboardPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders KPIs, forming team, upcoming event, unread announcement, and outside-top-3 leaderboard row", async () => {
    renderMemberDashboard({
      kpis: {
        points: 40,
        rank: 4,
        attendance: { attendedCount: 3, totalSessions: 4, percentage: 75 },
        projectsCount: 2,
        unreadAnnouncementsCount: 1,
      },
      hackathons: {
        myTeams: [
          {
            teamId: "t-1",
            hackathonId: "h-1",
            hackathonTitle: "Hack The Things",
            hackathonSlug: "hack-the-things",
            hackathonStatus: "registration_open",
            teamName: "Volt Squad",
            status: "forming",
            requiresPayment: true,
            paymentStatus: "awaiting_screenshot",
            track: "IoT & Energy",
            projectType: "hardware",
            memberCount: 3,
            registrationClosesAt: "2027-01-03T18:29:00.000Z",
            submissionDeadline: "2027-01-09T10:30:00.000Z",
          },
        ],
        openHackathons: [],
      },
      upcomingEvents: {
        registered: [
          {
            id: "ev-1",
            title: "PCB Design Session",
            slug: "pcb-design",
            startsAt: "2027-01-05T10:00:00.000Z",
            endsAt: "2027-01-05T12:00:00.000Z",
            venueOrMode: "IoT Lab",
            registrationId: "reg-1",
            registrationStatus: "confirmed",
          },
        ],
        openSuggestions: [],
      },
      latestAnnouncements: [
        {
          id: "ann-1",
          title: "Lab Open Saturday",
          preview: "Bring your kits to the lab.",
          createdAt: "2027-01-01T08:00:00.000Z",
          isPinned: true,
          isRead: false,
        },
      ],
      miniLeaderboard: {
        top3: [
          { rank: 1, userId: "u-1", fullName: "Diya", totalPoints: 120, isCurrentUser: false },
          { rank: 2, userId: "u-2", fullName: "Rohan", totalPoints: 90, isCurrentUser: false },
          { rank: 3, userId: "u-3", fullName: "Neha", totalPoints: 70, isCurrentUser: false },
        ],
        currentUserEntry: {
          rank: 4,
          userId: "u-me",
          fullName: "Aarav Mehta",
          totalPoints: 40,
          isCurrentUser: true,
        },
      },
    });

    await waitFor(() => {
      expect(screen.getAllByText("40 pts")).toHaveLength(2);
    });
    expect(screen.getByText("Welcome back, Aarav")).toBeInTheDocument();
    expect(screen.getAllByText("#4")).toHaveLength(2);
    expect(screen.getByText("3/4")).toBeInTheDocument();
    expect(screen.getByText("75%")).toBeInTheDocument();
    expect(screen.getByText("Volt Squad")).toBeInTheDocument();
    expect(screen.getByLabelText("3 team members")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Finish Setup/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("PCB Design Session")).toBeInTheDocument();
    expect(screen.getByText("Lab Open Saturday")).toBeInTheDocument();
    expect(screen.getAllByText("#4")).toHaveLength(2);
    expect(screen.getByText("You")).toBeInTheDocument();
  });

  it("renders empty states and highlights current user inside Top 3", async () => {
    renderMemberDashboard({
      kpis: {
        points: 120,
        rank: 1,
        attendance: { attendedCount: 0, totalSessions: 0, percentage: null },
        projectsCount: 0,
        unreadAnnouncementsCount: 0,
      },
      hackathons: { myTeams: [], openHackathons: [] },
      upcomingEvents: { registered: [], openSuggestions: [] },
      latestAnnouncements: [],
      miniLeaderboard: {
        top3: [
          {
            rank: 1,
            userId: "u-me",
            fullName: "Aarav Mehta",
            totalPoints: 120,
            isCurrentUser: true,
          },
        ],
        currentUserEntry: null,
      },
    });

    await waitFor(() => {
      expect(
        screen.getByText("No active hackathons"),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText("No upcoming events"),
    ).toBeInTheDocument();
    expect(screen.getByText("No announcements")).toBeInTheDocument();
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.getByText("Clear")).toBeInTheDocument();
  });
});
