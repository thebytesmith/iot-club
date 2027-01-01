import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { HackathonSubmissionDto, HackathonTeamDto } from "@iot-club/shared";
import { HackathonSubmissionsPanel } from "./components/HackathonSubmissionsPanel";

const baseTeam: HackathonTeamDto = {
  id: "team-1",
  hackathonId: "hack-1",
  name: "Team Alpha",
  track: "AI",
  needsPowerSocket: false,
  status: "registered",
  createdBy: "user-1",
  memberCount: 2,
  roster: [],
  members: [],
  createdAt: "2027-01-01T00:00:00.000Z",
};

const baseSub: HackathonSubmissionDto = {
  id: "sub-1",
  hackathonId: "hack-1",
  teamId: "team-2",
  teamName: "Team Beta",
  projectTitle: "Smart Grid",
  summary: "IoT energy monitor",
  isDraft: false,
  updatedAt: "2027-01-01T00:00:00.000Z",
};

const noop = vi.fn();

describe("HackathonSubmissionsPanel locking & late banner", () => {
  it("shows lock banner and hides submit & score controls before X-hour window", () => {
    const futureDeadline = new Date(Date.now() + 10 * 3600_000).toISOString();
    render(
      <HackathonSubmissionsPanel
        hackathonStatus="judging"
        submissionDeadline={futureDeadline}
        submissionOpenHoursBefore={2}
        allowSubmissions={true}
        submissions={[baseSub]}
        myTeam={baseTeam}
        isJudge={true}
        subTitle=""
        setSubTitle={noop}
        subSummary=""
        setSubSummary={noop}
        subRepo=""
        setSubRepo={noop}
        subDemo=""
        setSubDemo={noop}
        subPitchDeck=""
        setSubPitchDeck={noop}
        submitting={false}
        onSubmitProject={noop}
        onOpenEvaluate={noop}
      />,
    );

    expect(
      screen.getByText(/Submissions and judging are locked until/i),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Submit Project" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Score Submission" }),
    ).toBeNull();
  });

  it("shows late warning when deadline has passed and team has not submitted", () => {
    const pastDeadline = new Date(Date.now() - 3600_000).toISOString();
    render(
      <HackathonSubmissionsPanel
        hackathonStatus="in_progress"
        submissionDeadline={pastDeadline}
        submissionOpenHoursBefore={2}
        allowSubmissions={true}
        submissions={[]}
        myTeam={baseTeam}
        isJudge={false}
        subTitle=""
        setSubTitle={noop}
        subSummary=""
        setSubSummary={noop}
        subRepo=""
        setSubRepo={noop}
        subDemo=""
        setSubDemo={noop}
        subPitchDeck=""
        setSubPitchDeck={noop}
        submitting={false}
        onSubmitProject={noop}
        onOpenEvaluate={noop}
      />,
    );

    expect(screen.getByText("You are late")).toBeTruthy();
    expect(
      screen.getByText(/submission deadline has passed and your team has not submitted/i),
    ).toBeTruthy();
  });
});
