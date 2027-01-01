import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MaintenancePage } from "./MaintenancePage";

const mockUseAuth = vi.fn<
  () => {
    user: { id: string; email: string; role: string } | null;
    logout: () => Promise<void>;
  }
>();

vi.mock("../../lib/auth-store", () => ({
  useAuth: () => mockUseAuth(),
}));

function renderMaintenance(props: Parameters<typeof MaintenancePage>[0] = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MaintenancePage {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("MaintenancePage", () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  it("renders logo, custom title, message, future expectedReturnAt, concise social labels, and Admin Sign In", () => {
    mockUseAuth.mockReturnValue({ user: null, logout: vi.fn() });
    const futureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    renderMaintenance({
      title: "Scheduled Lab Upgrade",
      message: "Back online shortly.",
      expectedReturnAt: futureIso,
      socialLinks: [
        {
          id: "ig",
          platform: "instagram",
          label: "IoT Club Instagram Page",
          url: "https://instagram.com/iotclub",
        },
        {
          id: "wa",
          platform: "whatsapp",
          label: "IoT Club Whatsapp Channel",
          url: "https://whatsapp.com/channel/iotclub",
        },
      ],
    });

    expect(screen.getByRole("link", { name: /iot club home/i })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByText("MAINTENANCE")).toBeInTheDocument();
    expect(screen.getByText("Scheduled Lab Upgrade")).toBeInTheDocument();
    expect(screen.getByText("Back online shortly.")).toBeInTheDocument();
    expect(screen.getByText(/expected back:/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^instagram$/i })).toHaveAttribute(
      "href",
      "https://instagram.com/iotclub",
    );
    expect(screen.getByRole("link", { name: /^whatsapp$/i })).toHaveAttribute(
      "href",
      "https://whatsapp.com/channel/iotclub",
    );
    expect(screen.getByRole("link", { name: /admin sign in/i })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("falls back to DB maintenance fields from /home-config when rendered without props", async () => {
    mockUseAuth.mockReturnValue({ user: null, logout: vi.fn() });
    const futureIso = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            config: {
              socialLinks: [],
              maintenance: {
                enabled: true,
                title: "DB Maintenance Title",
                message: "DB Maintenance Message",
                startsAt: null,
                expectedReturnAt: futureIso,
              },
            },
            featuredProjects: [],
          },
          meta: { requestId: "req-maint" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    renderMaintenance();

    expect(await screen.findByText("DB Maintenance Title")).toBeInTheDocument();
    expect(screen.getByText("DB Maintenance Message")).toBeInTheDocument();
    expect(screen.getByText(/expected back:/i)).toBeInTheDocument();
  });

  it("renders quiet status strip when expectedReturnAt is unset or in the past", () => {
    mockUseAuth.mockReturnValue({ user: null, logout: vi.fn() });
    const pastIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    renderMaintenance({ expectedReturnAt: pastIso, socialLinks: [] });

    expect(screen.queryByText(/expected back:/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/updates in progress - thanks for your patience\./i),
    ).toBeInTheDocument();
  });

  it("invokes onCheckAgain when clicking Check Again", async () => {
    mockUseAuth.mockReturnValue({ user: null, logout: vi.fn() });
    const onCheckAgain = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();

    renderMaintenance({ onCheckAgain, socialLinks: [] });

    await user.click(screen.getByRole("button", { name: /check again/i }));
    expect(onCheckAgain).toHaveBeenCalledTimes(1);
  });

  it("shows Open Dashboard link when signed in as admin", () => {
    mockUseAuth.mockReturnValue({
      user: { id: "a1", email: "admin@iotclub.in", role: "admin" },
      logout: vi.fn(),
    });

    renderMaintenance({ socialLinks: [] });

    expect(
      screen.getByRole("link", { name: /open dashboard/i }),
    ).toHaveAttribute("href", "/dashboard/admin/home");
  });

  it("shows Sign Out button in place of Admin Sign In when a non-admin user is signed in", async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue({
      user: { id: "m1", email: "member@iotclub.in", role: "member" },
      logout,
    });
    const user = userEvent.setup();

    renderMaintenance({ socialLinks: [] });

    expect(
      screen.queryByRole("link", { name: /admin sign in/i }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /sign out/i }));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
