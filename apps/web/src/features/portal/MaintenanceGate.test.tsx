import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_HOME_PAGE_CONFIG, type SiteStatusDto } from "@iot-club/shared";
import { MaintenanceGate } from "./MaintenanceGate";

const mockUseAuth = vi.fn<
  () => {
    user: { id: string; email: string; role: string } | null;
    isBootstrapping: boolean;
  }
>();

const mockApiRequest = vi.fn<(path: string) => Promise<{ data: unknown }>>();

vi.mock("../../lib/auth-store", () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock("../../lib/api-client", () => ({
  ApiClientError: class ApiClientError extends Error {
    code = "UNKNOWN";
  },
  apiRequest: (path: string) => mockApiRequest(path),
}));

function renderGate(initialPath = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <MaintenanceGate>
          <div>LIVE_SITE_CONTENT</div>
        </MaintenanceGate>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("MaintenanceGate", () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
    mockApiRequest.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks guests with MaintenancePage when active, while keeping /login open", async () => {
    mockUseAuth.mockReturnValue({ user: null, isBootstrapping: false });
    const status: SiteStatusDto = {
      maintenance: {
        enabled: true,
        title: "Tuning Things",
        message: "Back soon.",
        startsAt: null,
        expectedReturnAt: null,
      },
      phase: "active",
    };

    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/site/status") return Promise.resolve({ data: status });
      return Promise.resolve({
        data: {
          config: DEFAULT_HOME_PAGE_CONFIG,
          featuredProjects: [],
        },
      });
    });

    renderGate("/");
    await waitFor(() => {
      expect(screen.getByText("Tuning Things")).toBeInTheDocument();
    });
    expect(screen.queryByText("LIVE_SITE_CONTENT")).not.toBeInTheDocument();

    renderGate("/login");
    await waitFor(() => {
      expect(
        screen.getByText(/maintenance mode is on - only staff accounts/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("LIVE_SITE_CONTENT")).toBeInTheDocument();
  });

  it("blocks regular signed-in members/participants on both public and /dashboard routes", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "m1", email: "member@iotclub.in", role: "member" },
      isBootstrapping: false,
    });
    const status: SiteStatusDto = {
      maintenance: {
        enabled: true,
        title: "Tuning Things",
        message: "Back soon.",
        startsAt: null,
        expectedReturnAt: null,
      },
      phase: "active",
    };

    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/site/status") return Promise.resolve({ data: status });
      return Promise.resolve({
        data: {
          config: DEFAULT_HOME_PAGE_CONFIG,
          featuredProjects: [],
        },
      });
    });

    renderGate("/dashboard/events");
    await waitFor(() => {
      expect(screen.getByText("Tuning Things")).toBeInTheDocument();
    });
    expect(screen.queryByText("LIVE_SITE_CONTENT")).not.toBeInTheDocument();
  });

  it("allows admins to browse live site with bottom maintenance strip", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "a1", email: "admin@iotclub.in", role: "admin" },
      isBootstrapping: false,
    });
    const status: SiteStatusDto = {
      maintenance: {
        enabled: true,
        title: "Tuning Things",
        message: "Back soon.",
        startsAt: null,
        expectedReturnAt: null,
      },
      phase: "active",
    };

    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/site/status") return Promise.resolve({ data: status });
      return Promise.resolve({
        data: {
          config: DEFAULT_HOME_PAGE_CONFIG,
          featuredProjects: [],
        },
      });
    });

    renderGate("/events");
    await waitFor(() => {
      expect(screen.getByText("LIVE_SITE_CONTENT")).toBeInTheDocument();
    });
    expect(
      screen.getByText(
        /maintenance mode is on - public visitors see the maintenance page/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /manage/i })).toHaveAttribute(
      "href",
      "/dashboard/admin/home",
    );
  });

  it("shows scheduled notice banner and auto-transitions to MaintenancePage at startsAt", async () => {
    vi.useFakeTimers();
    const baseNow = new Date("2026-12-31T08:00:00.000Z").getTime();
    vi.setSystemTime(baseNow);

    mockUseAuth.mockReturnValue({ user: null, isBootstrapping: false });
    const startsAt = new Date(baseNow + 5_000).toISOString();
    const status: SiteStatusDto = {
      maintenance: {
        enabled: false,
        title: "Scheduled Tuning",
        message: "Started automatically.",
        startsAt,
        expectedReturnAt: null,
      },
      phase: "scheduled",
    };

    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/site/status") return Promise.resolve({ data: status });
      return Promise.resolve({
        data: {
          config: DEFAULT_HOME_PAGE_CONFIG,
          featuredProjects: [],
        },
      });
    });

    renderGate("/");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText("LIVE_SITE_CONTENT")).toBeInTheDocument();
    expect(screen.getByText(/maintenance starts/i)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_500);
    });

    expect(screen.getByText("Scheduled Tuning")).toBeInTheDocument();
    expect(screen.queryByText("LIVE_SITE_CONTENT")).not.toBeInTheDocument();
  });
});
