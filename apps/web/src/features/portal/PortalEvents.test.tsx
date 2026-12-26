import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_HOME_PAGE_CONFIG, type EventDto } from "@iot-club/shared";
import { AuthProvider } from "../../lib/auth-context";
import { Modal } from "../../components/ui/Primitives";
import { EventParticipationModal } from "../events/EventParticipationForm";
import { PortalEvents } from "./PortalEvents";
import { PublicEventsPage } from "./PublicEventsPage";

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

describe("PortalEvents & PublicEventsPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("splits fetched backend events dynamically into Upcoming and Past by current date", async () => {
    const futureStart = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const futureEnd = new Date(
      Date.now() + 7 * 86_400_000 + 7_200_000,
    ).toISOString();
    const pastStart = new Date(Date.now() - 14 * 86_400_000).toISOString();
    const pastEnd = new Date(
      Date.now() - 14 * 86_400_000 + 7_200_000,
    ).toISOString();

    const mockEvents: EventDto[] = [
      {
        id: "65a111111111111111111111",
        title: "Upcoming ESP32 Lab",
        slug: "upcoming-esp32-lab",
        description: "Hands-on microcontroller lab session.",
        type: "workshop",
        mode: "in_person",
        venue: "SOI Lab 1",
        startsAt: futureStart,
        endsAt: futureEnd,
        registrationOpensAt: pastStart,
        registrationClosesAt: futureStart,
        capacity: 40,
        registeredCount: 10,
        waitlistEnabled: false,
        waitlistCapacity: null,
        attendancePoints: 20,
        requiresPayment: false,
        status: "published",
        isPublic: true,
        createdBy: "65a000000000000000000002",
        coOrganizers: [],
        createdAt: pastStart,
        updatedAt: pastStart,
      },
      {
        id: "65a222222222222222222222",
        title: "Past Soldering Sprint",
        slug: "past-soldering-sprint",
        description: "Completed soldering workshop.",
        type: "workshop",
        mode: "in_person",
        venue: "SOI Lab 2",
        startsAt: pastStart,
        endsAt: pastEnd,
        registrationOpensAt: pastStart,
        registrationClosesAt: pastStart,
        capacity: 30,
        registeredCount: 28,
        waitlistEnabled: false,
        waitlistCapacity: null,
        attendancePoints: 15,
        requiresPayment: false,
        status: "completed",
        isPublic: true,
        createdBy: "65a000000000000000000002",
        coOrganizers: [],
        createdAt: pastStart,
        updatedAt: pastStart,
      },
    ];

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
              success: false,
              error: {
                code: "UNAUTHORIZED",
                message: "No refresh cookie",
                requestId: "r1",
              },
            }),
            { status: 401, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: mockEvents,
            meta: { requestId: "r2" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    renderWithProviders(
      <PortalEvents
        eventsSection={{
          title: "Events",
          subtitle: "Workshops and sprints",
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Upcoming ESP32 Lab")).toBeInTheDocument();
    });
    expect(screen.getByText("Past Soldering Sprint")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /register for upcoming esp32 lab/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /view past soldering sprint details/i,
      }),
    ).toBeInTheDocument();
  });

  it("switches Participation Form fields between session and competition events", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "No refresh cookie",
            requestId: "r-part",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    const baseEvent: EventDto = {
      id: "65a111111111111111111111",
      title: "IoT Buildathon",
      slug: "iot-buildathon",
      description: "Hardware sprint competition.",
      type: "competition",
      mode: "in_person",
      venue: "Main Hall",
      startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      endsAt: new Date(Date.now() + 172_800_000).toISOString(),
      registrationOpensAt: new Date(Date.now() - 3_600_000).toISOString(),
      registrationClosesAt: new Date(Date.now() + 80_000_000).toISOString(),
      capacity: 100,
      registeredCount: 12,
      waitlistEnabled: false,
      waitlistCapacity: null,
      attendancePoints: 20,
      requiresPayment: false,
      status: "published",
      isPublic: true,
      createdBy: "65a000000000000000000002",
      coOrganizers: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrap = (ui: React.ReactElement) => (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthProvider>{ui}</AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const { rerender } = render(
      wrap(
        <EventParticipationModal event={baseEvent} open onClose={() => {}} />,
      ),
    );

    expect(screen.getByText(/Competition Form/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/participation mode/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/create participant password/i),
    ).toBeInTheDocument();

    rerender(
      wrap(
        <EventParticipationModal
          event={{ ...baseEvent, type: "session", title: "Embedded Intro" }}
          open
          onClose={() => {}}
        />,
      ),
    );

    expect(screen.getByText(/session Form/i)).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/participation mode/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByLabelText(/topics \/ questions for session/i),
    ).toBeInTheDocument();
  });

  it("renders PublicEventsPage in pixel-brutalist portal shell without dashboard sidebar", async () => {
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
              success: false,
              error: {
                code: "UNAUTHORIZED",
                message: "No refresh cookie",
                requestId: "r-pub-auth",
              },
            }),
            { status: 401, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.includes("/home-config")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: {
                config: { ...DEFAULT_HOME_PAGE_CONFIG, updatedAt: null },
                featuredProjects: [],
              },
              meta: { requestId: "r-pub-hc" },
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
            meta: { requestId: "r-pub-ev" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    const { container } = renderWithProviders(<PublicEventsPage />);
    expect(container.querySelector(".portal-subpage")).not.toBeNull();
    expect(
      screen.getByRole("heading", { name: /events & competitions/i }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByText(/no events match your current filters/i),
      ).toBeInTheDocument();
    });
  });

  it("links /events participation CTA to /register-participant with event query param", async () => {
    const futureStart = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const futureEnd = new Date(Date.now() + 8 * 86_400_000).toISOString();
    const mockEvents: EventDto[] = [
      {
        id: "65a999999999999999999999",
        title: "Sensor Workshop",
        slug: "sensor-workshop",
        description: "Hands-on sensor workshop.",
        type: "workshop",
        mode: "in_person",
        venue: "SOI Lab",
        startsAt: futureStart,
        endsAt: futureEnd,
        registrationOpensAt: new Date(Date.now() - 3_600_000).toISOString(),
        registrationClosesAt: futureStart,
        capacity: 30,
        registeredCount: 5,
        waitlistEnabled: false,
        waitlistCapacity: null,
        attendancePoints: 20,
        requiresPayment: false,
        status: "published",
        isPublic: true,
        createdBy: "65a000000000000000000002",
        coOrganizers: [],
        createdAt: futureStart,
        updatedAt: futureStart,
      },
    ];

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
              success: false,
              error: {
                code: "UNAUTHORIZED",
                message: "No refresh cookie",
                requestId: "r-cta-auth",
              },
            }),
            { status: 401, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.includes("/home-config")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: {
                config: { ...DEFAULT_HOME_PAGE_CONFIG, updatedAt: null },
                featuredProjects: [],
              },
              meta: { requestId: "r-cta-hc" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: mockEvents,
            meta: { requestId: "r-cta-ev" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    renderWithProviders(<PublicEventsPage />);
    const cta = await screen.findByRole("link", { name: /^participate$/i });
    expect(cta).toHaveAttribute(
      "href",
      "/register-participant?event=65a999999999999999999999",
    );
  });

  it("renders Modal with modal-scrim, bg-scrim, and elevated modal-panel", () => {
    render(
      <Modal open onClose={() => {}} title="Confirm Action">
        <p>Body</p>
      </Modal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Confirm Action" });
    expect(dialog).toHaveClass("modal-scrim", "bg-scrim");
    expect(dialog.firstElementChild).toHaveClass(
      "modal-panel",
      "border-line-strong",
      "bg-surface",
    );
  });
});
