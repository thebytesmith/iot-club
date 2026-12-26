import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { CopyButton } from "../../components/ui/CopyButton";
import { ToastProvider } from "../../components/ui/Toast";
import { buildCsvFilename, neutralizeCsvCell } from "../../lib/csv-export";
import { formatRelativeDeadlineCue } from "../../lib/countdown";
import { buildLoginRedirectUrl, sanitizeNextPath } from "../../lib/safe-next";
import { AuditLogsPage } from "../admin/AuditLogsPage";
import { PaymentVerificationModals } from "../events/components/PaymentVerificationModal";
import { HackathonFormModal } from "../hackathons/components/HackathonFormModal";

const mockApiRequest = vi.fn<(...args: unknown[]) => Promise<{ data: unknown[] }>>();

vi.mock("../../lib/api-client", () => ({
  ApiClientError: class extends Error {
    requestId?: string;
  },
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
}));

describe("UX Improvements", () => {
  it("blocks open redirects in sanitizeNextPath and preserves valid internal paths", () => {
    expect(sanitizeNextPath("/dashboard/events?q=esp32")).toBe(
      "/dashboard/events?q=esp32",
    );
    expect(sanitizeNextPath("https://evil.example.com")).toBeNull();
    expect(sanitizeNextPath("//evil.example.com/phish")).toBeNull();
    expect(sanitizeNextPath("/\\evil.example.com")).toBeNull();
    expect(sanitizeNextPath("/login?next=/dashboard")).toBeNull();
    expect(buildLoginRedirectUrl("/dashboard/events", "?status=published")).toBe(
      "/login?next=%2Fdashboard%2Fevents%3Fstatus%3Dpublished",
    );
  });

  it("neutralizes CSV formula prefixes and formats filter-aware filenames", () => {
    expect(neutralizeCsvCell("=CMD('calc')")).toBe('"\'=CMD(\'calc\')"');
    expect(neutralizeCsvCell("+1234")).toBe('"\'+1234"');
    expect(neutralizeCsvCell("-100")).toBe('"\'-100"');
    expect(neutralizeCsvCell("@SUM(A1:A2)")).toBe('"\'@SUM(A1:A2)"');
    expect(neutralizeCsvCell("Normal Name")).toBe('"Normal Name"');
    expect(
      buildCsvFilename(
        "esp32-workshop",
        "confirmed",
        new Date("2026-12-25T10:00:00.000Z"),
      ),
    ).toBe("esp32-workshop-confirmed-2026-12-25.csv");
  });

  it("does not fire keystroke fetches on AuditLogsPage until Apply or Enter", async () => {
    mockApiRequest.mockResolvedValue({ data: [] });
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuditLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByText("Immutable Audit Log");
    const initialCalls = mockApiRequest.mock.calls.length;

    const actionInput = screen.getByLabelText("Filter by Action");
    await user.type(actionInput, "EVENT_CREATED");
    expect(mockApiRequest.mock.calls.length).toBe(initialCalls);

    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(mockApiRequest.mock.calls.length).toBeGreaterThan(initialCalls);
  });

  it("asks before closing a dirty HackathonFormModal", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <ToastProvider>
        <HackathonFormModal
          open={true}
          mode="create"
          submitting={false}
          error={null}
          onClose={onClose}
          onSubmit={vi.fn()}
        />
      </ToastProvider>,
    );

    await user.type(screen.getByLabelText("Title"), "Dirty Hack");
    fireEvent.click(screen.getByRole("dialog", { name: "Create Hackathon" }));
    expect(
      screen.getByRole("dialog", { name: "Discard unsaved changes?" }),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Keep Editing" }));
    expect(
      screen.queryByRole("dialog", { name: "Discard unsaved changes?" }),
    ).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("renders CopyButton with clipboard feedback and formats countdown cues", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      writable: true,
      configurable: true,
      value: { writeText },
    });

    render(<CopyButton value="UTR123456" label="Copy UTR" />);
    await user.click(screen.getByRole("button", { name: "Copy UTR" }));
    expect(writeText).toHaveBeenCalledWith("UTR123456");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();

    const now = new Date("2026-12-25T10:00:00.000Z").getTime();
    expect(
      formatRelativeDeadlineCue("2026-12-25T13:00:00.000Z", "closes", now),
    ).toBe("Closes in 3h");
    expect(
      formatRelativeDeadlineCue("2026-12-25T09:00:00.000Z", "closes", now),
    ).toBe("Closed");
  });

  it("handles ArrowLeft, ArrowRight, and Escape keyboard flow in PaymentVerificationModals", async () => {
    const user = userEvent.setup();
    const onPrev = vi.fn();
    const onNext = vi.fn();
    const onClose = vi.fn();

    render(
      <PaymentVerificationModals
        screenshotTarget={{
          id: "reg-1",
          eventId: "ev-1",
          userId: "u-1",
          status: "confirmed",
          isWalkIn: false,
          paymentStatus: "pending_verification",
          utrNumber: "UTR998877",
          paymentScreenshotUrl: "https://example.com/proof.png",
          createdAt: "2026-12-25T10:00:00.000Z",
          updatedAt: "2026-12-25T10:00:00.000Z",
          user: { id: "u-1", fullName: "Aarav", email: "aarav@iot.edu" },
        }}
        onCloseScreenshot={onClose}
        onPrevScreenshot={onPrev}
        onNextScreenshot={onNext}
        rejectTarget={null}
        rejectReason=""
        setRejectReason={vi.fn()}
        actionPending={false}
        onCloseReject={vi.fn()}
        onConfirmReject={vi.fn()}
        holdTarget={null}
        holdNote=""
        setHoldNote={vi.fn()}
        onCloseHold={vi.fn()}
        onConfirmHold={vi.fn()}
      />,
    );

    await user.keyboard("{ArrowRight}");
    expect(onNext).toHaveBeenCalledTimes(1);

    await user.keyboard("{ArrowLeft}");
    expect(onPrev).toHaveBeenCalledTimes(1);

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
