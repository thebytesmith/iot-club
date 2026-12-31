import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  DEFAULT_HOME_PAGE_CONFIG,
  getEligibilityDisplayLabel,
  hasSpecificEligibility,
  type EventDto,
  type HackathonDto,
  type HackathonProjectType,
  type UserPublicDto,
} from "@iot-club/shared";
import { AuthContext, type AuthState } from "../../lib/auth-store";
import { ToastProvider } from "../../components/ui/Toast";
import { PublicEventDetailPage } from "./PublicEventDetailPage";
import { HackathonRegistrationForm } from "./HackathonRegistrationForm";
import { HackathonTeamsPanel } from "../hackathons/components/HackathonTeamsPanel";
import {
  buildLeaderFormState,
  type LeaderFormState,
  type RosterFormRow,
} from "../hackathons/components/HackathonRosterEditor";

function renderWithProviders(
  ui: ReactNode,
  {
    initialEntries = ["/"],
    user = null,
  }: {
    initialEntries?: string[];
    user?: UserPublicDto | null;
  } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const authValue: AuthState = {
    user,
    isBootstrapping: false,
    login: vi.fn(),
    register: vi.fn(),
    setUser: vi.fn(),
    logout: vi.fn().mockResolvedValue(undefined),
    refreshUser: vi.fn().mockResolvedValue(undefined),
  };
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <ToastProvider>
          <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
        </ToastProvider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return Promise.resolve(
    new Response(
      JSON.stringify({ ...body, meta: { requestId: "test-req" } }),
      {
        status,
        headers: { "Content-Type": "application/json" },
      },
    ),
  );
}

function buildEvent(overrides: Partial<EventDto> = {}): EventDto {
  const now = Date.now();
  return {
    id: "65f000000000000000000111",
    title: "SOI Sensor Workshop",
    slug: "soi-sensor-workshop",
    description: "Hands-on instrumentation workshop.",
    type: "workshop",
    mode: "in_person",
    venue: "SOI Lab",
    startsAt: new Date(now + 86_400_000).toISOString(),
    endsAt: new Date(now + 90_000_000).toISOString(),
    registrationOpensAt: new Date(now - 3_600_000).toISOString(),
    registrationClosesAt: new Date(now + 80_000_000).toISOString(),
    capacity: 40,
    registeredCount: 5,
    spotsLeft: 35,
    waitlistEnabled: false,
    waitlistCapacity: null,
    eligibility: "open",
    attendancePoints: 10,
    requiresPayment: false,
    status: "published",
    isPublic: true,
    createdBy: "65f000000000000000000001",
    coOrganizers: [],
    createdAt: new Date(now - 10_000).toISOString(),
    updatedAt: new Date(now - 10_000).toISOString(),
    ...overrides,
  };
}

describe("Modular Eligibility Controls", () => {
  it("formats display labels and detects specific eligibility", () => {
    expect(getEligibilityDisplayLabel({ eligibility: "open" })).toBe(
      "Open to All",
    );
    expect(
      getEligibilityDisplayLabel({
        eligibility: "department_only",
        eligibilityLabel: "SOI Students Only",
      }),
    ).toBe("SOI Students Only");
    expect(hasSpecificEligibility({ eligibility: "open" })).toBe(false);
    expect(
      hasSpecificEligibility({
        eligibility: "department_only",
        allowedDepartments: ["School of Instrumentation (SOI)"],
      }),
    ).toBe(true);
  });

  it("locks department, hides UPI QR until confirmed, and shows custom badge on PublicEventDetailPage", async () => {
    const user = userEvent.setup();
    const event = buildEvent({
      eligibility: "department_only",
      eligibilityLabel: "SOI Students Only",
      eligibilityNote: "Open to School of Instrumentation students only.",
      allowedDepartments: ["School of Instrumentation (SOI)"],
      requiresPayment: true,
      feeAmount: 100,
      upiId: "iotclub@upi",
      bankingName: "IoT Club",
      paymentQrUrl: "https://example.com/qr.png",
    });

    vi.spyOn(globalThis, "fetch").mockImplementation((input: RequestInfo | URL) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/home")) {
        return jsonResponse({
          success: true,
          data: { config: DEFAULT_HOME_PAGE_CONFIG },
        });
      }
      if (url.includes("/events/slug/soi-sensor-workshop")) {
        return jsonResponse({ success: true, data: event });
      }
      return jsonResponse({ success: true, data: [] });
    });

    renderWithProviders(
      <Routes>
        <Route path="/events/:slug" element={<PublicEventDetailPage />} />
      </Routes>,
      { initialEntries: ["/events/soi-sensor-workshop"], user: null },
    );

    await waitFor(() => {
      expect(screen.getAllByText("SOI Students Only").length).toBeGreaterThan(0);
    });

    const deptInput = screen.getByLabelText(/Department/i);
    expect(deptInput).toHaveValue("School of Instrumentation (SOI)");
    expect(deptInput).toHaveAttribute("readonly");

    // QR is hidden behind collapsed box until ticked
    expect(
      screen.getByText(/Tick the box above to show the payment QR/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByAltText(`UPI QR code for ${event.title}`),
    ).not.toBeInTheDocument();

    const confirmCheckbox = screen.getByRole("checkbox", {
      name: /I confirm everyone registering is from School of Instrumentation \(SOI\)\./i,
    });
    await user.click(confirmCheckbox);

    expect(
      screen.getByAltText(`UPI QR code for ${event.title}`),
    ).toBeInTheDocument();
  });

  it("shows MembersOnlyNotice instead of form or QR for members_only events", async () => {
    const event = buildEvent({
      eligibility: "members_only",
      requiresPayment: true,
      feeAmount: 50,
      upiId: "iotclub@upi",
      paymentQrUrl: "https://example.com/qr.png",
    });

    vi.spyOn(globalThis, "fetch").mockImplementation((input: RequestInfo | URL) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/home")) {
        return jsonResponse({
          success: true,
          data: { config: DEFAULT_HOME_PAGE_CONFIG },
        });
      }
      if (url.includes("/events/slug/soi-sensor-workshop")) {
        return jsonResponse({ success: true, data: event });
      }
      return jsonResponse({ success: true, data: [] });
    });

    renderWithProviders(
      <Routes>
        <Route path="/events/:slug" element={<PublicEventDetailPage />} />
      </Routes>,
      { initialEntries: ["/events/soi-sensor-workshop"], user: null },
    );

    await waitFor(() => {
      expect(
        screen.getByText("Only IoT Club members can register for this event."),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole("link", { name: "Member Sign In" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Apply to Join" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByAltText(`UPI QR code for ${event.title}`),
    ).not.toBeInTheDocument();
  });

  it("auto-fills department and hides hackathon UPI QR until confirmed", async () => {
    const user = userEvent.setup();
    const now = Date.now();
    const hackathon: HackathonDto = {
      id: "65f000000000000000000222",
      title: "Hack The Things",
      slug: "hack-the-things",
      description: "Build hardware.",
      venue: "SOI",
      status: "registration_open",
      startsAt: new Date(now + 86_400_000).toISOString(),
      endsAt: new Date(now + 172_800_000).toISOString(),
      registrationOpensAt: new Date(now - 3_600_000).toISOString(),
      registrationClosesAt: new Date(now + 80_000_000).toISOString(),
      submissionDeadline: new Date(now + 160_000_000).toISOString(),
      minTeamSize: 1,
      maxTeamSize: 2,
      eligibility: "department_only",
      eligibilityLabel: "SOI Students Only",
      allowedDepartments: ["School of Instrumentation (SOI)"],
      rubric: [{ key: "eng", label: "Engineering", maxScore: 10, weight: 1 }],
      requiresPayment: true,
      feeAmount: 200,
      upiId: "iotclub@upi",
      paymentQrUrl: "https://example.com/hack-qr.png",
      tracks: ["IoT"],
      createdBy: "65f000000000000000000001",
      createdAt: new Date(now - 10_000).toISOString(),
      updatedAt: new Date(now - 10_000).toISOString(),
    };

    renderWithProviders(
      <HackathonRegistrationForm
        hackathon={hackathon}
        profileUser={{
          id: "65f000000000000000000009",
          fullName: "Nakul",
          email: "nakul@example.com",
          role: "participant",
          status: "active",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }}
        onSuccess={() => {}}
      />,
    );

    const deptInput = screen.getByDisplayValue(
      "School of Instrumentation (SOI)",
    );
    expect(deptInput).toBeDisabled();

    expect(
      screen.getByText(/Tick the box above to show the payment QR/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByAltText("Hackathon UPI payment QR code"),
    ).not.toBeInTheDocument();

    const confirmCheckbox = screen.getByRole("checkbox", {
      name: /I confirm everyone registering is from School of Instrumentation \(SOI\)\./i,
    });
    await user.click(confirmCheckbox);

    expect(
      screen.getByAltText("Hackathon UPI payment QR code"),
    ).toBeInTheDocument();
  });

  it("auto-fills & locks Department, hides open-hackathon hints, and enables Create Team on Dashboard HackathonTeamsPanel", async () => {
    const user = userEvent.setup();
    const onCreateTeam = vi.fn();
    const profileUser: UserPublicDto = {
      id: "65f000000000000000000009",
      fullName: "Nakul",
      email: "nakul@example.com",
      role: "participant",
      status: "active",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const allowedDepartments = ["School of Instrumentation (SOI)"];

    function Harness() {
      const [teamName, setTeamName] = useState("");
      const [teamTrack, setTeamTrack] = useState("");
      const [projectType, setProjectType] = useState<HackathonProjectType | "">("");
      const [needsPowerSocket, setNeedsPowerSocket] = useState(false);
      const [leaderForm, setLeaderForm] = useState<LeaderFormState>(() =>
        buildLeaderFormState(profileUser, undefined, allowedDepartments),
      );
      const [rosterRows, setRosterRows] = useState<RosterFormRow[]>([]);

      return (
        <HackathonTeamsPanel
          hackathonStatus="registration_open"
          minTeamSize={1}
          maxTeamSize={4}
          eligibility="department_only"
          eligibilityLabel="SOI Students Only"
          eligibilityNote="Open to School of Instrumentation students only."
          allowedDepartments={allowedDepartments}
          tracks={["IoT"]}
          requiresPayment={false}
          teams={[]}
          myTeam={undefined}
          isMyTeamLeader={false}
          isJudge={false}
          currentUserId={profileUser.id}
          profileUser={profileUser}
          teamName={teamName}
          setTeamName={setTeamName}
          teamTrack={teamTrack}
          setTeamTrack={setTeamTrack}
          projectType={projectType}
          setProjectType={setProjectType}
          needsPowerSocket={needsPowerSocket}
          setNeedsPowerSocket={setNeedsPowerSocket}
          leaderForm={leaderForm}
          setLeaderForm={setLeaderForm}
          rosterRows={rosterRows}
          setRosterRows={setRosterRows}
          utrNumber=""
          setUtrNumber={() => {}}
          nonRefundableAccepted={false}
          setNonRefundableAccepted={() => {}}
          screenshotFile={null}
          compressingScreenshot={false}
          onSelectScreenshot={() => {}}
          resubmitUtr=""
          setResubmitUtr={() => {}}
          resubmitScreenshotFile={null}
          compressingResubmit={false}
          onSelectResubmitScreenshot={() => {}}
          resubmittingPayment={false}
          onResubmitPayment={() => {}}
          creatingTeam={false}
          registeringTeam={false}
          checkingInMemberId={null}
          onCreateTeam={onCreateTeam}
          onRegisterTeam={() => {}}
          onCheckInMember={() => {}}
        />
      );
    }

    renderWithProviders(<Harness />);

    expect(screen.getByText("SOI Students Only")).toBeInTheDocument();
    expect(
      screen.getByText("Open to School of Instrumentation students only."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Optional for open hackathons/i),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Hardware" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Software" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Hybrid" })).toBeInTheDocument();

    const deptInput = screen.getByDisplayValue(
      "School of Instrumentation (SOI)",
    );
    expect(deptInput).toBeDisabled();

    await user.type(screen.getByLabelText("Team Name *"), "SOI Builders");
    await user.selectOptions(screen.getByLabelText("Track *"), "IoT");
    await user.type(screen.getByLabelText("10-Digit Mobile *"), "9876543210");

    const createBtn = screen.getByRole("button", { name: "Create Team" });
    expect(createBtn).toBeEnabled();
    await user.click(createBtn);
    expect(onCreateTeam).toHaveBeenCalledTimes(1);
  });

  it("renders a Department dropdown when multiple allowedDepartments are configured", () => {
    const profileUser: UserPublicDto = {
      id: "65f000000000000000000009",
      fullName: "Nakul",
      email: "nakul@example.com",
      role: "participant",
      status: "active",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    renderWithProviders(
      <HackathonTeamsPanel
        hackathonStatus="registration_open"
        minTeamSize={1}
        maxTeamSize={4}
        eligibility="department_only"
        allowedDepartments={["School of Instrumentation (SOI)", "Computer Science"]}
        tracks={["IoT"]}
        requiresPayment={false}
        teams={[]}
        myTeam={undefined}
        isMyTeamLeader={false}
        isJudge={false}
        currentUserId={profileUser.id}
        profileUser={profileUser}
        teamName=""
        setTeamName={() => {}}
        teamTrack=""
        setTeamTrack={() => {}}
        projectType=""
        setProjectType={() => {}}
        needsPowerSocket={false}
        setNeedsPowerSocket={() => {}}
        leaderForm={buildLeaderFormState(profileUser)}
        setLeaderForm={() => {}}
        rosterRows={[]}
        setRosterRows={() => {}}
        utrNumber=""
        setUtrNumber={() => {}}
        nonRefundableAccepted={false}
        setNonRefundableAccepted={() => {}}
        screenshotFile={null}
        compressingScreenshot={false}
        onSelectScreenshot={() => {}}
        resubmitUtr=""
        setResubmitUtr={() => {}}
        resubmitScreenshotFile={null}
        compressingResubmit={false}
        onSelectResubmitScreenshot={() => {}}
        resubmittingPayment={false}
        onResubmitPayment={() => {}}
        creatingTeam={false}
        registeringTeam={false}
        checkingInMemberId={null}
        onCreateTeam={() => {}}
        onRegisterTeam={() => {}}
        onCheckInMember={() => {}}
      />,
    );

    expect(screen.getByLabelText("Department *")).toBeInstanceOf(
      HTMLSelectElement,
    );
    expect(
      screen.getByRole("option", { name: "School of Instrumentation (SOI)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Computer Science" }),
    ).toBeInTheDocument();
  });
});
