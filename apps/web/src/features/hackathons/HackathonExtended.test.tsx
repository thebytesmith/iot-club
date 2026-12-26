import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { HackathonDto } from "@iot-club/shared";
import { ToastProvider } from "../../components/ui/Toast";
import { HackathonDetailsSections } from "./components/HackathonDetailsSections";
import { HackathonFormModal } from "./components/HackathonFormModal";

const BASE_HACKATHON: HackathonDto = {
  id: "65c111111111111111111111",
  title: "IoT Edge Sprint",
  slug: "iot-edge-sprint",
  description: "Weekend hardware and firmware sprint.",
  venue: "IoT Lab",
  status: "draft",
  startsAt: "2026-12-26T10:00:00.000Z",
  endsAt: "2026-12-27T18:00:00.000Z",
  registrationOpensAt: "2026-12-25T10:00:00.000Z",
  registrationClosesAt: "2026-12-26T09:00:00.000Z",
  submissionDeadline: "2026-12-27T16:00:00.000Z",
  minTeamSize: 1,
  maxTeamSize: 4,
  rubric: [{ key: "eng", label: "Engineering", maxScore: 10, weight: 1 }],
  requiresPayment: false,
  createdBy: "65a000000000000000000001",
  createdAt: "2026-12-25T10:00:00.000Z",
  updatedAt: "2026-12-25T10:00:00.000Z",
};

describe("Hackathon Extended UI", () => {
  it("hides empty optional sections and renders populated ones", () => {
    const { container, rerender } = render(
      <HackathonDetailsSections hackathon={BASE_HACKATHON} />,
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <HackathonDetailsSections
        hackathon={{
          ...BASE_HACKATHON,
          tracks: ["Edge AI", "LoRaWAN"],
          prizes: "1st Place: INR 15,000",
          rulesUrl: "https://iotclub.example.com/rules",
        }}
      />,
    );
    expect(screen.getByText("Tracks")).toBeInTheDocument();
    expect(screen.getByText("Edge AI")).toBeInTheDocument();
    expect(screen.getByText("Prizes")).toBeInTheDocument();
    expect(screen.getByText("Read Official Rules")).toBeInTheDocument();
    expect(screen.queryByText("Problem Statements")).not.toBeInTheDocument();
    expect(screen.queryByText("Organizer Contact")).not.toBeInTheDocument();
  });

  it("toggles conditional payment fields in HackathonFormModal and has no horizontal overflow at 375px", async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 375,
    });

    render(
      <ToastProvider>
        <HackathonFormModal
          open={true}
          mode="create"
          submitting={false}
          error={null}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.queryByLabelText("Fee Amount (INR)")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Requires payment" }));
    expect(screen.getByLabelText("Fee Amount (INR)")).toBeInTheDocument();
    expect(screen.getByLabelText("UPI ID")).toBeInTheDocument();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    );
  });
});
