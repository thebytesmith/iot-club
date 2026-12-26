import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_HOME_PAGE_CONFIG } from "@iot-club/shared";
import { AuthProvider } from "../../lib/auth-context";
import { JoinPage } from "./JoinPage";
import {
  MembershipApplicationView,
  PortalJoinSection,
} from "./PortalJoinSection";

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PortalJoinSection & MembershipApplicationView", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders Membership Form cleanly in 2-column layout with dynamic focus areas, DE2502030 format, and event registration link", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "No refresh cookie",
            requestId: "r-join",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    const { container } = renderWithProviders(
      <MembershipApplicationView
        joinSection={DEFAULT_HOME_PAGE_CONFIG.joinSection}
      />,
    );

    expect(container.querySelector(".portal-join__divider")).toBeNull();
    expect(container.querySelector(".portal-join-page-grid")).not.toBeNull();
    expect(screen.getByPlaceholderText("you@example.com")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("DE2502030")).toBeInTheDocument();
    expect(screen.getByText(/WHY YOU WANNA JOIN/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Registering for an event or competition\?/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /click here/i })).toHaveAttribute(
      "href",
      "/events",
    );

    // Changing track updates focus areas dynamically, and Other reveals custom input
    const trackSelect = screen.getByLabelText(/track \/ team/i);
    await userEvent.selectOptions(trackSelect, "Tech");
    expect(
      screen.getByRole("option", { name: "PCB Design & Hardware Prototyping" }),
    ).toBeInTheDocument();

    const focusSelect = screen.getByLabelText(/focus area/i);
    await userEvent.selectOptions(focusSelect, "__custom__");
    expect(
      screen.getByPlaceholderText(/describe your focus area/i),
    ).toBeInTheDocument();
  });

  it("renders compact Home join CTA linking to /join and full /join page submission flow", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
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
              meta: { requestId: "r-home-join" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }

      if (url.includes("/membership/applications") && init?.method === "POST") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: {
                id: "app-1",
                fullName: "Neha Sharma",
                email: "neha@iot.edu",
                enrollmentNumber: "DE2502030",
                yearOfStudy: 2,
                interestCategory: "Tech",
                interestSubCategory: "Embedded Systems & Microcontrollers",
                status: "pending",
                createdAt: "2026-07-01T00:00:00Z",
              },
              meta: { requestId: "r-app-submit" },
            }),
            { status: 201, headers: { "Content-Type": "application/json" } },
          ),
        );
      }

      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "UNAUTHORIZED",
              message: "No refresh cookie",
              requestId: "r-unauth",
            },
          }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    const ctaView = renderWithProviders(
      <PortalJoinSection joinSection={DEFAULT_HOME_PAGE_CONFIG.joinSection} />,
    );
    expect(
      screen.getByRole("link", { name: /apply to join/i }),
    ).toHaveAttribute("href", "/join");
    expect(screen.getByText(/hands-on workshops and hardware sprints/i)).toBeInTheDocument();
    expect(screen.getByText(/team builds and hackathons/i)).toBeInTheDocument();
    expect(screen.getByText(/open to builders and beginners/i)).toBeInTheDocument();
    expect(screen.getByText(/approved members can sign in anytime/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /member sign in/i })).toHaveAttribute(
      "href",
      "/login",
    );
    ctaView.unmount();

    renderWithProviders(<JoinPage />);

    const nameInput = await screen.findByLabelText(/full name/i);
    await user.type(nameInput, "Neha Sharma");
    await user.type(screen.getByLabelText(/email address/i), "neha@iot.edu");
    await user.type(screen.getByLabelText(/enrollment no\./i), "DE2502030");
    await user.click(screen.getByLabelText(/i agree to follow lab safety/i));
    await user.click(
      screen.getByRole("button", { name: /submit application/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/application submitted\./i)).toBeInTheDocument();
      expect(screen.getByText("neha@iot.edu")).toBeInTheDocument();
    });
  });

  it("L-01: hides Member Sign In and Create Account prompts when authenticated", async () => {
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
                  fullName: "Active Member",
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
                fullName: "Active Member",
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
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: [],
            meta: { requestId: "r-other" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    const ctaView = renderWithProviders(
      <PortalJoinSection joinSection={DEFAULT_HOME_PAGE_CONFIG.joinSection} />,
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("link", { name: /member sign in/i }),
      ).not.toBeInTheDocument();
    });
    ctaView.unmount();

    renderWithProviders(
      <MembershipApplicationView
        joinSection={DEFAULT_HOME_PAGE_CONFIG.joinSection}
      />,
    );
    await waitFor(() => {
      expect(
        screen.queryByRole("link", {
          name: /already approved\? create account/i,
        }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: /member sign in/i }),
      ).not.toBeInTheDocument();
    });
  });
});
