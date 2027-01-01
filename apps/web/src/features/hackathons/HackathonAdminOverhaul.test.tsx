import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { HackathonDto, HackathonTeamDto } from "@iot-club/shared";
import { ToastProvider } from "../../components/ui/Toast";
import { PaymentVerificationQueue } from "../events/components/PaymentVerificationQueue";
import { HackathonHeaderCard } from "./components/HackathonHeaderCard";
import { HackathonLeaderSection } from "./components/HackathonRosterEditor";
import { HackathonAssignJudgeCard } from "./components/HackathonJudgesPanel";
import { HackathonTeamRosterList } from "./components/HackathonTeamRoster";

const BASE_HACKATHON: HackathonDto = {
  id: "hack-1",
  title: "IoT Sprint 2027",
  slug: "iot-sprint-2027",
  description: "Build connected hardware.",
  venue: "IoT Lab",
  status: "registration_open",
  startsAt: "2027-01-10T03:30:00.000Z",
  endsAt: "2027-01-10T12:30:00.000Z",
  registrationOpensAt: "2027-01-01T00:00:00.000Z",
  registrationClosesAt: "2027-01-08T00:00:00.000Z",
  submissionDeadline: "2027-01-10T10:30:00.000Z",
  minTeamSize: 1,
  maxTeamSize: 4,
  eligibility: "open",
  rubric: [{ key: "impact", label: "Impact", maxScore: 10, weight: 1 }],
  requiresPayment: true,
  feeAmount: 200,
  tracks: ["IoT & Energy", "AI & Vision"],
  createdBy: "u-1",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

const SAMPLE_TEAMS: HackathonTeamDto[] = [
  {
    id: "team-1",
    hackathonId: "hack-1",
    name: "Volt Squad",
    track: "IoT & Energy",
    projectType: "hardware",
    needsPowerSocket: true,
    status: "registered",
    createdBy: "u-10",
    leader: { id: "u-10", fullName: "Aarav Mehta", email: "aarav@example.com" },
    memberCount: 2,
    paymentStatus: "confirmed",
    utrNumber: "123456789012",
    roster: [
      {
        id: "m-1",
        role: "leader",
        fullName: "Aarav Mehta",
        enrollmentNumber: "2401001",
        phone: "9876543210",
        checkedIn: true,
      },
      {
        id: "m-2",
        role: "member",
        fullName: "Diya Sharma",
        enrollmentNumber: "2401002",
        phone: "9876543211",
        checkedIn: false,
      },
    ],
    members: [],
    createdAt: "2027-01-02T00:00:00.000Z",
  },
  {
    id: "team-2",
    hackathonId: "hack-1",
    name: "Ghost Nodes",
    track: "AI & Vision",
    projectType: "software",
    needsPowerSocket: false,
    status: "cancelled",
    createdBy: "u-11",
    leader: { id: "u-11", fullName: "Rohan Verma", email: "rohan@example.com" },
    memberCount: 1,
    paymentStatus: "confirmed",
    utrNumber: "999888777666",
    roster: [
      {
        id: "m-3",
        role: "leader",
        fullName: "Rohan Verma",
        enrollmentNumber: "2401003",
        phone: "9876543212",
        checkedIn: false,
      },
    ],
    members: [],
    createdAt: "2027-01-03T00:00:00.000Z",
  },
  {
    id: "team-3",
    hackathonId: "hack-1",
    name: "Draft Builders",
    track: "AI & Vision",
    needsPowerSocket: false,
    status: "forming",
    createdBy: "u-12",
    memberCount: 1,
    roster: [
      {
        id: "m-4",
        role: "leader",
        fullName: "Neha Singh",
        checkedIn: false,
      },
    ],
    members: [],
    createdAt: "2027-01-04T00:00:00.000Z",
  },
];

describe("Admin Hackathon Dashboard UI Overhaul", () => {
  it("compact HackathonHeaderCard removes duplicate public links and exposes Edit & pre-selected Status", () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <HackathonHeaderCard
            hackathon={BASE_HACKATHON}
            compact
            isStaff
            userRole="admin"
            deletePending={false}
            onOpenEdit={vi.fn()}
            onOpenDelete={vi.fn()}
            onSelectPhase={vi.fn()}
            myTeam={undefined}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("link", { name: "Open public page" }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText("Registration Open")).toHaveLength(1);
    expect(screen.queryByText("₹200")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Edit Hackathon" }),
    ).toBeInTheDocument();
  });

  it("compact HackathonHeaderCard omits all chips for member role too", () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <HackathonHeaderCard
            hackathon={BASE_HACKATHON}
            compact
            isStaff={false}
            userRole="member"
            deletePending={false}
            onOpenEdit={vi.fn()}
            onOpenDelete={vi.fn()}
            onSelectPhase={vi.fn()}
            myTeam={undefined}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.queryByText("Registration Open")).not.toBeInTheDocument();
    expect(screen.queryByText("₹200")).not.toBeInTheDocument();
    expect(screen.queryByText("Free entry")).not.toBeInTheDocument();
    expect(screen.getByText("IoT Sprint 2027")).toBeInTheDocument();
  });

  it("HackathonTeamRosterList renders KPIs, conflict pill, disabled check-in guards, and inline roster", async () => {
    const user = userEvent.setup();
    render(
      <HackathonTeamRosterList
        teams={SAMPLE_TEAMS}
        tracks={["IoT & Energy", "AI & Vision"]}
        myTeamId={undefined}
        isAdmin
        checkingInMemberId={null}
        onCheckInMember={vi.fn()}
        onAdminEditTeam={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Export Teams CSV" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1/2")).toBeInTheDocument();
    expect(
      screen.getByText("Refund Needed · Payment: Confirmed"),
    ).toBeInTheDocument();

    const checkInButtons = screen.getAllByRole("button", {
      name: /Check-In/i,
    });
    expect(checkInButtons[0]).toBeEnabled();
    expect(checkInButtons[1]).toBeDisabled();
    expect(checkInButtons[2]).toBeDisabled();

    await user.click(screen.getByRole("button", { name: /Volt Squad/i }));
    expect(screen.getByText(/2401001 · 9876543210/)).toBeInTheDocument();
  });

  it("PaymentVerificationQueue supports liveFilter, Team Cancelled badge, and overflow menu on confirmed", () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <PaymentVerificationQueue
            feeAmount={200}
            liveFilter
            compactCard
            referenceLabel="UPI Reference Number"
            hideDefaultFee
            summary={{
              pending: 1,
              confirmed: 1,
              flagged: 0,
              totalCollected: 200,
              refundDue: 200,
            }}
            roster={[
              {
                id: "team-2",
                displayName: "Ghost Nodes",
                secondaryLabel: "Rohan Verma · AI & Vision",
                email: "rohan@example.com",
                utrNumber: "999888777666",
                paymentScreenshotUrl: "https://example.com/proof.png",
                paymentStatus: "confirmed",
                teamStatus: "cancelled",
                feeAmount: 200,
                createdAt: "2027-01-03T00:00:00.000Z",
              },
            ]}
            rosterLoading={false}
            actionPending={false}
            onConfirmPayment={vi.fn()}
            onOpenReject={vi.fn()}
            onOpenHold={vi.fn()}
            onResendConfirmation={vi.fn()}
            onPreviewScreenshot={vi.fn()}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("button", { name: "Apply" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Team Cancelled")).toBeInTheDocument();
    expect(screen.getByText("₹200 refund due")).toBeInTheDocument();
    expect(
      screen.getByText("Rohan Verma · AI & Vision · rohan@example.com"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copy attendee email" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("UPI Ref: 999888777666")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy UPI Reference Number" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Fee: ₹200")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Resend Email" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "More payment actions" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reject" }),
    ).not.toBeInTheDocument();
  });

  it("HackathonAssignJudgeCard uses live enrollment search and clickable track chips", async () => {
    const user = userEvent.setup();
    const setAssignedTracksRaw = vi.fn();

    render(
      <ToastProvider>
        <HackathonAssignJudgeCard
          tracks={["IoT & Energy", "AI & Vision"]}
          judges={[]}
          judgeUserId=""
          setJudgeUserId={vi.fn()}
          assignedTracksRaw=""
          setAssignedTracksRaw={setAssignedTracksRaw}
          assigning={false}
          onAssign={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(
      screen.getByPlaceholderText("Search by name or email..."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Search" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "IoT & Energy" }));
    expect(setAssignedTracksRaw).toHaveBeenCalledWith("IoT & Energy");
  });

  it("HackathonLeaderSection hides Profile link in admin mode and shows it in self mode", () => {
    const leader = {
      fullName: "Dimple Verma",
      email: "dimple@example.com",
      phone: "7694998877",
      enrollmentNumber: "DE2680161",
      college: "DAVV",
      department: "SOI",
      branch: "IoT",
      year: "1",
    };

    const { rerender } = render(
      <HackathonLeaderSection
        leader={leader}
        onChange={vi.fn()}
        mode="admin"
      />,
    );

    expect(
      screen.getByText("Synced from the team leader's account."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/your profile/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /profile/i }),
    ).not.toBeInTheDocument();

    rerender(
      <HackathonLeaderSection leader={leader} onChange={vi.fn()} />,
    );

    expect(screen.getByText(/synced from your profile/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Profile" }),
    ).toHaveAttribute("href", "/dashboard/profile");
  });
});
