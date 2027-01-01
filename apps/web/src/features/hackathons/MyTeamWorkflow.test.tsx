import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { HackathonDto, HackathonTeamDto, UserPublicDto } from "@iot-club/shared";
import { ToastProvider } from "../../components/ui/Toast";
import { HackathonHeaderCard } from "./components/HackathonHeaderCard";
import { HackathonTeamsPanel } from "./components/HackathonTeamsPanel";

const USER: UserPublicDto = {
  id: "u1",
  fullName: "Nakul Sharma",
  email: "nakul@iotclub.soi",
  enrollmentNumber: "DE2502062",
  role: "member",
  status: "active",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

const HACKATHON: HackathonDto = {
  id: "h1",
  title: "Hack The Things",
  slug: "hack-the-things",
  description: "Full day hardware hackathon",
  venue: "SOI",
  status: "registration_open",
  startsAt: "2027-01-09T03:30:00.000Z",
  endsAt: "2027-01-09T10:30:00.000Z",
  registrationOpensAt: "2026-12-27T00:00:00.000Z",
  registrationClosesAt: "2027-01-08T18:29:00.000Z",
  submissionDeadline: "2027-01-09T10:30:00.000Z",
  minTeamSize: 1,
  maxTeamSize: 4,
  eligibility: "department_only",
  eligibilityLabel: "SOI Students Only",
  eligibilityNote: "Open to School of Instrumentation students only.",
  allowedDepartments: ["School of Instrumentation (SOI)"],
  rubric: [{ key: "eng", label: "Engineering", maxScore: 10, weight: 1 }],
  requiresPayment: true,
  feeAmount: 200,
  upiId: "club@ybl",
  bankingName: "IoT Club",
  tracks: ["IoT"],
  createdBy: "admin1",
  createdAt: "2026-12-25T00:00:00.000Z",
  updatedAt: "2026-12-25T00:00:00.000Z",
};

const FORMING_TEAM: HackathonTeamDto = {
  id: "t1",
  hackathonId: "h1",
  name: "Team Alpha",
  track: "IoT",
  needsPowerSocket: false,
  status: "forming",
  createdBy: "u1",
  memberCount: 1,
  roster: [
    {
      id: "r1",
      role: "leader",
      fullName: "Nakul Sharma",
      enrollmentNumber: "DE2502062",
      email: "nakul@iotclub.soi",
      phone: "9876543210",
      college: "DAVV",
      department: "School of Instrumentation (SOI)",
      branch: "IoT",
      year: 2,
      checkedIn: false,
    },
  ],
  members: [],
  createdAt: "2026-12-28T00:00:00.000Z",
};

describe("Decluttered My Team 2-Step Workflow & Compact Header", () => {
  it("renders slim summary header in compact mode without full hero description", () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <HackathonHeaderCard
            hackathon={HACKATHON}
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

    expect(screen.getByText("Hack The Things")).toBeInTheDocument();
    expect(screen.queryByText("₹200")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Full day hardware hackathon"),
    ).not.toBeInTheDocument();
  });

  it("auto-saves Step 1 and transitions to Step 2 Payment & Finalize", async () => {
    const user = userEvent.setup();
    const onUpdateTeam = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <ToastProvider>
          <HackathonTeamsPanel
            mode="my-team"
            showEligibilityBanner={false}
            hackathonStatus="registration_open"
            registrationOpensAt={HACKATHON.registrationOpensAt}
            registrationClosesAt={HACKATHON.registrationClosesAt}
            minTeamSize={1}
            maxTeamSize={4}
            eligibility={HACKATHON.eligibility}
            eligibilityLabel={HACKATHON.eligibilityLabel}
            eligibilityNote={HACKATHON.eligibilityNote}
            allowedDepartments={HACKATHON.allowedDepartments}
            tracks={["IoT"]}
            requiresPayment={true}
            feeAmount={200}
            upiId="club@ybl"
            bankingName="IoT Club"
            teams={[FORMING_TEAM]}
            myTeam={FORMING_TEAM}
            isMyTeamLeader={true}
            isJudge={false}
            currentUserId="u1"
            profileUser={USER}
            teamName=""
            setTeamName={vi.fn()}
            teamTrack=""
            setTeamTrack={vi.fn()}
            projectType=""
            setProjectType={vi.fn()}
            needsPowerSocket={false}
            setNeedsPowerSocket={vi.fn()}
            leaderForm={{
              fullName: "Nakul Sharma",
              enrollmentNumber: "DE2502062",
              email: "nakul@iotclub.soi",
              phone: "9876543210",
              college: "DAVV",
              department: "School of Instrumentation (SOI)",
              branch: "IoT",
              year: "2",
            }}
            setLeaderForm={vi.fn()}
            rosterRows={[]}
            setRosterRows={vi.fn()}
            utrNumber=""
            setUtrNumber={vi.fn()}
            nonRefundableAccepted={false}
            setNonRefundableAccepted={vi.fn()}
            screenshotFile={null}
            compressingScreenshot={false}
            onSelectScreenshot={vi.fn()}
            resubmitUtr=""
            setResubmitUtr={vi.fn()}
            resubmitScreenshotFile={null}
            compressingResubmit={false}
            onSelectResubmitScreenshot={vi.fn()}
            resubmittingPayment={false}
            onResubmitPayment={vi.fn()}
            creatingTeam={false}
            registeringTeam={false}
            checkingInMemberId={null}
            onCreateTeam={vi.fn()}
            onUpdateTeam={onUpdateTeam}
            onRegisterTeam={vi.fn()}
            onCheckInMember={vi.fn()}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText("Team Leader")).toBeInTheDocument();
    expect(
      screen.queryByText("Verified from profile & event defaults"),
    ).not.toBeInTheDocument();
    const continueBtn = screen.getByRole("button", {
      name: /Save & Continue to Payment/i,
    });
    expect(
      screen.queryAllByRole("listitem").map((li) => li.textContent),
    ).toEqual([]);
    await waitFor(() => {
      expect(continueBtn).toBeEnabled();
    });
    await user.click(continueBtn);

    expect(onUpdateTeam).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Team Payment Details")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Edit Team/i }),
    ).toBeInTheDocument();
  });
});
