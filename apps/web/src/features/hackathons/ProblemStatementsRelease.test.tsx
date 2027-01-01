import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { HackathonDto } from "@iot-club/shared";
import {
  fromIstDateTimeInput,
  toIstDateTimeInput,
} from "../../lib/date-input";
import { ProblemStatementsReleaseControl } from "./components/ProblemStatementsReleaseControl";
import { HackTheThingsProblemsSection } from "./pages/hack-the-things/HackTheThingsProblemsSection";

const BASE_HACKATHON: HackathonDto = {
  id: "hack-1",
  title: "Hack The Things",
  slug: "hack-the-things",
  description: "Build, test, and demo a working prototype.",
  venue: "SOI First Floor, DAVV",
  status: "registration_open",
  startsAt: "2027-01-10T03:30:00.000Z", // 10 Jan 2027, 09:00 AM IST
  endsAt: "2027-01-10T12:30:00.000Z",
  registrationOpensAt: "2026-12-01T00:00:00.000Z",
  registrationClosesAt: "2027-01-09T12:30:00.000Z",
  submissionDeadline: "2027-01-10T11:30:00.000Z",
  minTeamSize: 1,
  maxTeamSize: 4,
  eligibility: "open",
  rubric: [{ key: "eng", label: "Engineering", maxScore: 10, weight: 1 }],
  requiresPayment: false,
  tracks: ["IoT & Energy"],
  problemStatements: [
    {
      code: "PS 01",
      track: "IoT & Energy",
      title: "Smart Grid Node",
      summary: "Monitor power quality.",
      description: "Monitor power quality.",
    },
  ],
  createdBy: "u-1",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

describe("Problem Statements Release Control & Public Notice", () => {
  it("converts IST datetime-local values without a 5.5h shift", () => {
    const utcIso = fromIstDateTimeInput("2027-01-08T09:00");
    expect(utcIso).toBe("2027-01-08T03:30:00.000Z");
    expect(toIstDateTimeInput(utcIso)).toBe("2027-01-08T09:00");
  });

  it("renders default 48h notice copy and timestamp on HackTheThingsProblemsSection", () => {
    render(
      <HackTheThingsProblemsSection
        hackathon={{
          ...BASE_HACKATHON,
          problemStatements: [],
          problemStatementsMeta: {
            isReleased: false,
            releaseMode: "scheduled",
            releaseAt: "2027-01-08T03:30:00.000Z",
            isDefault48h: true,
          },
        }}
        registrationOpen={true}
        onSelectTrack={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Problem Statements Coming Soon"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Problem statements will be released 48 hours before the event.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("08 Jan 2027, 9:00 AM")).toBeInTheDocument();
  });

  it("renders custom scheduled notice copy and hidden notice copy", () => {
    const { rerender } = render(
      <HackTheThingsProblemsSection
        hackathon={{
          ...BASE_HACKATHON,
          problemStatements: [],
          problemStatementsMeta: {
            isReleased: false,
            releaseMode: "scheduled",
            releaseAt: "2027-01-09T04:30:00.000Z",
            isDefault48h: false,
          },
        }}
        registrationOpen={true}
        onSelectTrack={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Problem statements will be released before the event."),
    ).toBeInTheDocument();
    expect(screen.getByText("09 Jan 2027, 10:00 AM")).toBeInTheDocument();

    rerender(
      <HackTheThingsProblemsSection
        hackathon={{
          ...BASE_HACKATHON,
          problemStatements: [],
          problemStatementsMeta: {
            isReleased: false,
            releaseMode: "hidden",
            releaseAt: null,
            isDefault48h: false,
          },
        }}
        registrationOpen={true}
        onSelectTrack={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Problem statements will be announced soon."),
    ).toBeInTheDocument();
  });

  it("renders published problem statements when isReleased is true", () => {
    render(
      <HackTheThingsProblemsSection
        hackathon={{
          ...BASE_HACKATHON,
          problemStatementsMeta: {
            isReleased: true,
            releaseMode: "published",
            releaseAt: null,
            isDefault48h: false,
          },
        }}
        registrationOpen={true}
        onSelectTrack={vi.fn()}
      />,
    );

    expect(screen.getByText("PS 01 | IoT & Energy")).toBeInTheDocument();
    expect(screen.getByText("Smart Grid Node")).toBeInTheDocument();
  });

  it("renders dashboard release control states, reset button, and draft note", () => {
    render(
      <ProblemStatementsReleaseControl
        mode="scheduled"
        onModeChange={vi.fn()}
        releaseAtInput="2027-01-09T10:00"
        onReleaseAtInputChange={vi.fn()}
        startsAtIso="2027-01-10T03:30:00.000Z"
        hasDrafts={true}
      />,
    );

    expect(
      screen.getByText("Scheduled · 09 Jan 2027, 10:00 AM"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reset to 48h default" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Drafts saved — hidden from public until release"),
    ).toBeInTheDocument();
  });
});
