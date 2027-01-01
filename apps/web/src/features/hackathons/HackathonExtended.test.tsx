import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { HackathonDto } from "@iot-club/shared";
import { ToastProvider } from "../../components/ui/Toast";
import { formatRelativeCountdown } from "../../lib/countdown";
import { formatScheduleRange } from "../../lib/format-date";
import { formatStatusLabel, statusTone } from "../../lib/status-tone";
import { HackathonDetailsSections } from "./components/HackathonDetailsSections";
import { HackathonFormModal } from "./components/HackathonFormModal";
import { HackathonHeaderCard } from "./components/HackathonHeaderCard";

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
  eligibility: "open",
  rubric: [{ key: "eng", label: "Engineering", maxScore: 10, weight: 1 }],
  requiresPayment: false,
  createdBy: "65a000000000000000000001",
  createdAt: "2026-12-25T10:00:00.000Z",
  updatedAt: "2026-12-25T10:00:00.000Z",
};

describe("Hackathon Extended UI", () => {
  it("hides empty optional sections and renders populated ones", () => {
    const { rerender } = render(
      <HackathonDetailsSections hackathon={BASE_HACKATHON} />,
    );
    expect(screen.getByText("Hackathon Timeline")).toBeInTheDocument();
    expect(screen.queryByText("Tracks")).not.toBeInTheDocument();
    expect(screen.queryByText("Prizes")).not.toBeInTheDocument();
    expect(screen.queryByText("Schedule")).not.toBeInTheDocument();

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

  it("renders Status dropdown with Title Case options including Upcoming", () => {
    expect(statusTone("upcoming")).toBe("info");
    expect(formatStatusLabel("upcoming")).toBe("Upcoming");
    expect(formatStatusLabel("registration_open")).toBe("Registration Open");

    render(
      <HackathonHeaderCard
        hackathon={BASE_HACKATHON}
        compact
        isStaff={true}
        userRole="core"
        deletePending={false}
        onOpenEdit={vi.fn()}
        onOpenDelete={vi.fn()}
        onSelectPhase={vi.fn()}
        myTeam={undefined}
      />,
    );

    const statusSelect = screen.getByLabelText("Status");
    expect(statusSelect).toBeInTheDocument();
    expect(statusSelect).toHaveValue("draft");
    expect(
      screen.getByRole("option", { name: "Draft" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Upcoming" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Registration Open" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Cancelled" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Archived" }),
    ).toBeInTheDocument();
  });

  it("renders HackathonHeaderCard cover banner conditionally and preserves multiline description", () => {
    const { rerender } = render(
      <HackathonHeaderCard
        hackathon={{
          ...BASE_HACKATHON,
          description: "Paragraph one.\n\nParagraph two.",
        }}
        isStaff={true}
        userRole="core"
        deletePending={false}
        onOpenEdit={vi.fn()}
        onOpenDelete={vi.fn()}
        onSelectPhase={vi.fn()}
        myTeam={undefined}
      />,
    );

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Status")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit Hackathon" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Paragraph one\./)).toHaveClass(
      "whitespace-pre-line",
    );

    rerender(
      <HackathonHeaderCard
        hackathon={{
          ...BASE_HACKATHON,
          banner: {
            url: "https://res.cloudinary.com/demo/image/upload/v1/cover.webp",
            publicId: "hackathons/cover",
            alt: "Sprint Cover",
          },
        }}
        isStaff={false}
        userRole="member"
        deletePending={false}
        onOpenEdit={vi.fn()}
        onOpenDelete={vi.fn()}
        onSelectPhase={vi.fn()}
        myTeam={undefined}
      />,
    );

    const coverImg = screen.getByRole("img", { name: "Sprint Cover" });
    expect(coverImg).toBeInTheDocument();
    expect(coverImg).toHaveClass("object-cover");
  });

  it("formats same-day vs multi-day IST schedules and omits redundant Hackathon chip", () => {
    const sameDay = formatScheduleRange(
      "2027-01-09T03:30:00.000Z", // 09 Jan 2027, 9:00 AM IST
      "2027-01-09T12:30:00.000Z", // 09 Jan 2027, 6:00 PM IST
    );
    expect(sameDay).toEqual({
      primary: "09 Jan 2027",
      secondary: "9:00 AM – 6:00 PM",
      isSameDay: true,
    });

    const multiDay = formatScheduleRange(
      "2027-01-09T03:30:00.000Z",
      "2027-01-10T12:30:00.000Z",
    );
    expect(multiDay.isSameDay).toBe(false);
    expect(multiDay.primary).toBe("09 Jan 2027, 9:00 AM");
    expect(multiDay.secondary).toBe("to 10 Jan 2027, 6:00 PM");

    render(
      <HackathonHeaderCard
        hackathon={{
          ...BASE_HACKATHON,
          startsAt: "2027-01-09T03:30:00.000Z",
          endsAt: "2027-01-09T12:30:00.000Z",
        }}
        isStaff={false}
        userRole="member"
        deletePending={false}
        onOpenEdit={vi.fn()}
        onOpenDelete={vi.fn()}
        onSelectPhase={vi.fn()}
        myTeam={undefined}
      />,
    );
    expect(screen.queryByText("Hackathon")).not.toBeInTheDocument();
    expect(screen.getByText("09 Jan 2027")).toBeInTheDocument();
    expect(screen.getByText("9:00 AM – 6:00 PM")).toBeInTheDocument();
  });

  it("formats countdowns without trailing zero units", () => {
    const target = "2027-01-10T12:00:00.000Z";
    const targetMs = new Date(target).getTime();

    expect(
      formatRelativeCountdown(
        target,
        targetMs - ((2 * 24 + 0) * 60 + 55) * 60_000,
      ),
    ).toBe("in 2d 1h");
    expect(
      formatRelativeCountdown(
        target,
        targetMs - ((2 * 24 + 0) * 60 + 10) * 60_000,
      ),
    ).toBe("in 2d");
    expect(
      formatRelativeCountdown(target, targetMs - (5 * 60 + 30) * 60_000),
    ).toBe("in 5h 30m");
    expect(formatRelativeCountdown(target, targetMs - 25 * 60_000)).toBe(
      "in 25m",
    );
  });

  it("renders stepper across all 6 lifecycle windows including post-close pre-event gap", () => {
    const lifecycleHack: HackathonDto = {
      ...BASE_HACKATHON,
      registrationOpensAt: "2027-01-01T00:00:00.000Z",
      registrationClosesAt: "2027-01-04T18:29:00.000Z",
      startsAt: "2027-01-09T03:30:00.000Z",
      endsAt: "2027-01-09T12:30:00.000Z",
    };

    const cases: Array<{
      status: HackathonDto["status"];
      nowIso: string;
      expectedActive: string;
    }> = [
      {
        status: "upcoming",
        nowIso: "2026-12-30T10:00:00.000Z",
        expectedActive: "Announced",
      },
      {
        status: "registration_open",
        nowIso: "2027-01-02T10:00:00.000Z",
        expectedActive: "Registration Open",
      },
      {
        status: "registration_open",
        nowIso: "2027-01-06T10:00:00.000Z",
        expectedActive: "Registration Closed",
      },
      {
        status: "in_progress",
        nowIso: "2027-01-09T06:00:00.000Z",
        expectedActive: "In Progress",
      },
      {
        status: "judging",
        nowIso: "2027-01-09T13:00:00.000Z",
        expectedActive: "Judging",
      },
      {
        status: "results_published",
        nowIso: "2027-01-10T10:00:00.000Z",
        expectedActive: "Results",
      },
    ];

    const { rerender } = render(
      <HackathonHeaderCard
        hackathon={{ ...lifecycleHack, status: "upcoming" }}
        nowMs={new Date("2026-12-30T10:00:00.000Z").getTime()}
        isStaff={false}
        userRole="participant"
        deletePending={false}
        onOpenEdit={vi.fn()}
        onOpenDelete={vi.fn()}
        onSelectPhase={vi.fn()}
        myTeam={undefined}
      />,
    );

    for (const c of cases) {
      rerender(
        <HackathonHeaderCard
          hackathon={{ ...lifecycleHack, status: c.status }}
          nowMs={new Date(c.nowIso).getTime()}
          isStaff={false}
          userRole="participant"
          deletePending={false}
          onOpenEdit={vi.fn()}
          onOpenDelete={vi.fn()}
          onSelectPhase={vi.fn()}
          myTeam={undefined}
        />,
      );
      const activeBadge = screen.getByText(c.expectedActive);
      expect(activeBadge).toHaveClass("border-accent");
    }
  });

  it("renders Submission Requirements cleanly without rulesUrl and makes phone/social clickable", () => {
    render(
      <HackathonDetailsSections
        hackathon={{
          ...BASE_HACKATHON,
          submissionRequirements: {
            requireRepoUrl: true,
            requireDemoUrl: false,
            requirePitchDeckUrl: true,
          },
          contactInfo: {
            name: "Nakul",
            email: "iot@example.com",
            phone: "+91 63765 05757",
            socialHandle: "@iotclub.soi",
          },
        }}
      />,
    );

    expect(screen.getByText("Submission Requirements")).toBeInTheDocument();
    expect(
      screen.queryByText("Rules & Submission Requirements"),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText("Required")).toHaveLength(2);
    expect(screen.getByText("Optional")).toBeInTheDocument();

    const phoneLink = screen.getByRole("link", { name: "+91 63765 05757" });
    expect(phoneLink).toHaveAttribute("href", "tel:+916376505757");

    const igLink = screen.getByRole("link", { name: /@iotclub\.soi/i });
    expect(igLink).toHaveAttribute(
      "href",
      "https://instagram.com/iotclub.soi",
    );
    expect(igLink).toHaveAttribute("target", "_blank");
  });
});
