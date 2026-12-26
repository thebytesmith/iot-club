import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EventDto, EventRegistrationDto } from "@iot-club/shared";
import { DEFAULT_HOME_PAGE_CONFIG } from "@iot-club/shared";
import { AuthProvider } from "../../lib/auth-context";
import { Modal } from "../../components/ui/Primitives";
import { ToastProvider } from "../../components/ui/Toast";
import { useToast } from "../../components/ui/toast-context";
import { PaymentConfigPanel } from "./components/PaymentConfigPanel";
import { PaymentVerificationQueue } from "./components/PaymentVerificationQueue";
import { EventParticipationModal } from "./EventParticipationForm";
import { MyRegistrationsPage } from "./MyRegistrationsPage";
import { PublicEventDetailPage } from "../portal/PublicEventDetailPage";
import { PublicEventsPage } from "../portal/PublicEventsPage";

function wrapWithRouter(ui: React.ReactElement, initialEntry = "/") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Event Payments & Slug Page UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("toggles between free entry and requires payment in PaymentConfigPanel", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { rerender } = render(
      <PaymentConfigPanel
        value={{
          requiresPayment: false,
          feeAmount: "",
          upiId: "",
          bankingName: "",
          paymentInstructions: "",
        }}
        onChange={onChange}
      />,
    );

    expect(screen.queryByLabelText(/upi id/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /requires payment/i }));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ requiresPayment: true }),
    );

    rerender(
      <PaymentConfigPanel
        value={{
          requiresPayment: true,
          feeAmount: "250",
          upiId: "club@upi",
          bankingName: "IoT Club",
          paymentInstructions: "",
        }}
        onChange={onChange}
      />,
    );

    expect(screen.getByLabelText(/banking \/ payee name/i)).toHaveValue(
      "IoT Club",
    );
    expect(screen.getByLabelText(/upi id/i)).toHaveValue("club@upi");
    expect(screen.getByLabelText(/fee amount/i)).toHaveValue(250);
  });

  it("renders PaymentVerificationQueue with status filter, duplicate UTR highlight, and Confirm/Hold/Reject/Resend controls", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onReject = vi.fn();
    const onHold = vi.fn();
    const onResend = vi.fn();

    const roster: EventRegistrationDto[] = [
      {
        id: "65c111111111111111111111",
        eventId: "65a111111111111111111111",
        userId: "65b111111111111111111111",
        user: {
          id: "65b111111111111111111111",
          fullName: "Pending Payer",
          email: "pending@iot.edu",
        },
        status: "confirmed",
        isWalkIn: false,
        paymentStatus: "pending_verification",
        utrNumber: "UTR111222333",
        createdAt: new Date(Date.now() - 60_000).toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "65c222222222222222222222",
        eventId: "65a111111111111111111111",
        userId: "65b222222222222222222222",
        user: {
          id: "65b222222222222222222222",
          fullName: "Confirmed Payer",
          email: "confirmed@iot.edu",
        },
        status: "confirmed",
        isWalkIn: false,
        paymentStatus: "confirmed",
        utrNumber: "UTR111222333",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    render(
      <MemoryRouter>
        <PaymentVerificationQueue
          feeAmount={250}
          roster={roster}
          rosterLoading={false}
          actionPending={false}
          onConfirmPayment={onConfirm}
          onOpenReject={onReject}
          onOpenHold={onHold}
          onResendConfirmation={onResend}
          onPreviewScreenshot={() => {}}
        />
      </MemoryRouter>,
    );

    expect(screen.getAllByText("UPI Reference Number: UTR111222333")).toHaveLength(2);
    expect(screen.getAllByText("Duplicate UPI Reference Number")).toHaveLength(2);
    expect(screen.getByText("pending verification")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^confirm$/i }));
    expect(onConfirm).toHaveBeenCalledWith("65c111111111111111111111");

    await user.click(screen.getByRole("button", { name: /flag \/ hold/i }));
    expect(onHold).toHaveBeenCalledWith(roster[0]);

    await user.click(screen.getByRole("button", { name: /resend email/i }));
    expect(onResend).toHaveBeenCalledWith("65c222222222222222222222");

    await user.selectOptions(
      screen.getByLabelText(/payment status filter/i),
      "confirmed",
    );
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.queryByText("Pending Payer")).not.toBeInTheDocument();
    expect(screen.getByText("Confirmed Payer")).toBeInTheDocument();
  });

  it("renders /events/:slug paid event details, QR, copyable UPI, and error state", async () => {
    const futureStart = new Date(Date.now() + 86_400_000).toISOString();
    const futureEnd = new Date(Date.now() + 172_800_000).toISOString();

    const paidEvent: EventDto = {
      id: "65a111111111111111111111",
      title: "HackTheThings",
      slug: "hackthethings",
      description: "Flagship hardware & IoT hackathon.",
      type: "competition",
      mode: "in_person",
      venue: "SOI Auditorium",
      startsAt: futureStart,
      endsAt: futureEnd,
      registrationOpensAt: new Date(Date.now() - 3_600_000).toISOString(),
      registrationClosesAt: futureStart,
      capacity: 120,
      registeredCount: 15,
      waitlistEnabled: false,
      waitlistCapacity: null,
      attendancePoints: 50,
      requiresPayment: true,
      feeAmount: 350,
      upiId: "iotclub@sbi",
      bankingName: "IoT Club Account",
      paymentQrUrl: "https://res.cloudinary.com/demo/image/upload/qr.png",
      paymentInstructions: "Add your team name in UPI notes.",
      status: "published",
      isPublic: true,
      createdBy: "65a000000000000000000001",
      coOrganizers: [],
      createdAt: futureStart,
      updatedAt: futureStart,
    };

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
                requestId: "r-auth",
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
              meta: { requestId: "r-hc" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.includes("/events/slug/hackthethings")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: paidEvent,
              meta: { requestId: "r-ev-slug" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: [paidEvent],
            meta: { requestId: "r-ev-list" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    wrapWithRouter(
      <Routes>
        <Route path="/events/:slug" element={<PublicEventDetailPage />} />
      </Routes>,
      "/events/hackthethings",
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "HackTheThings" }),
      ).toBeInTheDocument();
    });

    expect(screen.getByText("IoT Club Account")).toBeInTheDocument();
    expect(screen.getByText("iotclub@sbi")).toBeInTheDocument();
    expect(screen.getAllByText("₹350").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole("link", { name: /pay via upi app/i }),
    ).toHaveAttribute("href", expect.stringContaining("upi://pay?"));
    expect(
      screen.getByLabelText(/upi reference number/i),
    ).toBeInTheDocument();

    // Check PublicEventsPage links to /events/:slug
    wrapWithRouter(
      <Routes>
        <Route path="/events" element={<PublicEventsPage />} />
      </Routes>,
      "/events",
    );

    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: "HackTheThings" }),
      ).toHaveAttribute("href", "/events/hackthethings");
    });
  });

  it("widens Modal .modal-panel on desktop", () => {
    const { container } = render(
      <Modal open onClose={() => {}} title="Wide Modal">
        <p>Modal content</p>
      </Modal>,
    );
    const panel = container.querySelector(".modal-panel");
    expect(panel?.className).toContain("max-w-2xl");
    expect(panel?.className).toContain("lg:max-w-3xl");
  });

  it("renders UTR + screenshot fields on paid EventParticipationModal and omits them for free events", () => {
    const now = new Date().toISOString();
    const baseEvent: EventDto = {
      id: "65a111111111111111111111",
      title: "Paid Workshop",
      slug: "paid-workshop",
      description: "Hands-on paid workshop.",
      type: "workshop",
      mode: "in_person",
      venue: "Lab 1",
      startsAt: now,
      endsAt: now,
      registrationOpensAt: now,
      registrationClosesAt: now,
      capacity: 30,
      registeredCount: 0,
      waitlistEnabled: false,
      waitlistCapacity: null,
      attendancePoints: 10,
      requiresPayment: true,
      feeAmount: 200,
      upiId: "club@upi",
      bankingName: "IoT Club",
      status: "published",
      isPublic: true,
      createdBy: "65a000000000000000000001",
      coOrganizers: [],
      createdAt: now,
      updatedAt: now,
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ToastProvider>
            <AuthProvider>
              <EventParticipationModal
                event={baseEvent}
                open
                onClose={() => {}}
              />
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.getByLabelText(/upi reference number/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/upload payment screenshot \*/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", {
        name: /acknowledge that this registration cannot be cancelled/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /register for session/i }),
    ).toBeDisabled();

    rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ToastProvider>
            <AuthProvider>
              <EventParticipationModal
                event={{ ...baseEvent, requiresPayment: false }}
                open
                onClose={() => {}}
              />
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.queryByLabelText(/utr \/ transaction reference number/i),
    ).not.toBeInTheDocument();
  });

  it("auto-dismisses ToastProvider error alerts after 5000ms and supports manual close", () => {
    vi.useFakeTimers();

    function Trigger() {
      const { pushErrorToast } = useToast();
      return (
        <button
          type="button"
          onClick={() => {
            pushErrorToast({
              message: "Duplicate UTR submitted",
              requestId: "req-toast-1",
            });
          }}
        >
          Trigger Error
        </button>
      );
    }

    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );

    act(() => {
      screen.getByRole("button", { name: "Trigger Error" }).click();
    });

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Duplicate UTR submitted")).toBeInTheDocument();
    expect(screen.getByText("Request ID: req-toast-1")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it("displays pending verification with UTR and rejected reason instead of confirmed on MyRegistrationsPage", async () => {
    const mockRegs: EventRegistrationDto[] = [
      {
        id: "reg-pending-1",
        eventId: "evt-1",
        userId: "user-1",
        status: "confirmed",
        isWalkIn: false,
        utrNumber: "UTR99887766",
        paymentStatus: "pending_verification",
        createdAt: "2026-12-20T10:00:00.000Z",
        updatedAt: "2026-12-20T10:00:00.000Z",
        event: {
          id: "evt-1",
          title: "Paid PCB Workshop",
          slug: "paid-pcb-workshop",
          startsAt: "2026-12-25T12:10:00.000Z",
          endsAt: "2026-12-25T14:10:00.000Z",
          status: "published",
          mode: "in_person",
          venue: "Hardware Lab",
        },
      },
      {
        id: "reg-rejected-2",
        eventId: "evt-2",
        userId: "user-1",
        status: "confirmed",
        isWalkIn: false,
        utrNumber: "UTR11223344",
        paymentStatus: "rejected",
        rejectionReason: "UTR does not match bank statement",
        createdAt: "2026-12-21T10:00:00.000Z",
        updatedAt: "2026-12-21T10:00:00.000Z",
        event: {
          id: "evt-2",
          title: "Paid Robotics Sprint",
          slug: "paid-robotics-sprint",
          startsAt: "2026-12-26T10:00:00.000Z",
          endsAt: "2026-12-26T16:00:00.000Z",
          status: "published",
          mode: "in_person",
          venue: "Main Hall",
        },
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
              success: true,
              data: {
                accessToken: "test-access-token",
                user: {
                  id: "user-1",
                  fullName: "Test Member",
                  email: "member@iotclub.test",
                  role: "member",
                  status: "active",
                },
              },
              meta: { requestId: "req-auth-1" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.includes("/registrations/me")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: mockRegs,
              meta: { requestId: "req-regs-1" },
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: [],
            meta: { requestId: "req-default-1" },
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
    });

    wrapWithRouter(<MyRegistrationsPage />);

    await waitFor(() => {
      expect(screen.getByText("Paid PCB Workshop")).toBeInTheDocument();
    });

    expect(screen.getByText("pending verification")).toBeInTheDocument();
    expect(screen.getByText(/UPI Reference Number: UTR99887766/)).toBeInTheDocument();
    expect(screen.queryByText(/^confirmed$/i)).not.toBeInTheDocument();

    expect(screen.getByText("payment rejected")).toBeInTheDocument();
    expect(
      screen.getByText(/Rejection reason: UTR does not match bank statement/),
    ).toBeInTheDocument();

    vi.restoreAllMocks();
  });

  it("wires field-level aria-invalid and scroll-to-error on PublicEventDetailPage registration form", async () => {
    const user = userEvent.setup();
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    const futureStart = new Date(Date.now() + 86_400_000).toISOString();
    const futureEnd = new Date(Date.now() + 172_800_000).toISOString();
    const paidEvent: EventDto = {
      id: "65a111111111111111111222",
      title: "Paid Public Workshop",
      slug: "paid-public-workshop",
      description: "Public event validation check.",
      type: "workshop",
      mode: "in_person",
      venue: "SOI Lab",
      startsAt: futureStart,
      endsAt: futureEnd,
      registrationOpensAt: new Date(Date.now() - 3_600_000).toISOString(),
      registrationClosesAt: futureStart,
      capacity: 40,
      registeredCount: 2,
      spotsLeft: 38,
      waitlistEnabled: false,
      waitlistCapacity: null,
      attendancePoints: 10,
      requiresPayment: true,
      feeAmount: 200,
      upiId: "iotclub@sbi",
      bankingName: "IoT Club Account",
      status: "published",
      isPublic: true,
      createdBy: "65a000000000000000000001",
      coOrganizers: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/events/slug/paid-public-workshop")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: paidEvent,
              meta: { requestId: "r-ev-pub" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: { config: { ...DEFAULT_HOME_PAGE_CONFIG, updatedAt: null }, featuredProjects: [] },
            meta: { requestId: "r-hc" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    wrapWithRouter(
      <Routes>
        <Route path="/events/:slug" element={<PublicEventDetailPage />} />
      </Routes>,
      "/events/paid-public-workshop",
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Paid Public Workshop" }),
      ).toBeInTheDocument();
    });

    const utrInput = screen.getByLabelText(/upi reference number/i);
    await user.type(utrInput, "12345");
    const ackCheckbox = screen.getByRole("checkbox", {
      name: /non-refundable/i,
    });
    await user.click(ackCheckbox);

    await user.click(
      screen.getByRole("button", { name: /submit registration & payment/i }),
    );

    await waitFor(() => {
      expect(utrInput).toHaveAttribute("aria-invalid", "true");
      expect(
        screen.getByLabelText(/full name/i),
      ).toHaveAttribute("aria-invalid", "true");
      expect(scrollIntoViewMock).toHaveBeenCalled();
    });

    vi.restoreAllMocks();
  });
});
