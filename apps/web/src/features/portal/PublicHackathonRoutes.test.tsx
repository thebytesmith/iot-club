import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_HOME_PAGE_CONFIG,
  type HackathonDto,
  type HackathonTeamDto,
  type UserPublicDto,
} from "@iot-club/shared";
import { AuthContext, type AuthState } from "../../lib/auth-store";
import { sanitizeNextPath } from "../../lib/safe-next";
import { ToastProvider } from "../../components/ui/Toast";
import { AuthLayout } from "../auth/AuthLayout";
import { AuthPage } from "../auth/AuthPage";
import { HackTheThingsPage } from "../hackathons/pages/hack-the-things/HackTheThingsPage";
import { PublicEventDetailPage } from "./PublicEventDetailPage";
import { PublicHackathonRegisterPage } from "./PublicHackathonRegisterPage";

function LocationEcho() {
  const loc = useLocation();
  return (
    <div data-testid="location-echo">
      {loc.pathname}
      {loc.search}
    </div>
  );
}

const baseHackathon: HackathonDto = {
  id: "65h111111111111111111111",
  title: "Hack The Things",
  slug: "hack-the-things",
  description: "Build connected hardware.\nBring your own sensors.",
  venue: "Main Auditorium",
  status: "registration_open",
  startsAt: "2027-02-01T09:00:00.000Z",
  endsAt: "2027-02-02T18:00:00.000Z",
  registrationOpensAt: "2026-12-01T09:00:00.000Z",
  registrationClosesAt: "2027-01-30T18:00:00.000Z",
  submissionDeadline: "2027-02-02T16:00:00.000Z",
  minTeamSize: 1,
  maxTeamSize: 4,
  eligibility: "open",
  rubric: [{ key: "eng", label: "Engineering", maxScore: 10, weight: 1 }],
  requiresPayment: false,
  tracks: ["Embedded IoT", "Edge AI"],
  banner: {
    url: "https://res.cloudinary.com/demo/image/upload/v1/htt.webp",
    publicId: "hackathons/htt",
    alt: "HTT Banner",
  },
  createdBy: "65a000000000000000000001",
  createdAt: "2027-01-01T00:00:00.000Z",
  updatedAt: "2027-01-01T00:00:00.000Z",
};

const participantUser: UserPublicDto = {
  id: "65u111111111111111111111",
  fullName: "Asha Rao",
  email: "asha@example.com",
  role: "participant",
  status: "active",
  createdAt: "2027-01-01T00:00:00.000Z",
  updatedAt: "2027-01-01T00:00:00.000Z",
};

const coreUser: UserPublicDto = {
  ...participantUser,
  id: "65u222222222222222222222",
  role: "core",
};

const existingTeam: HackathonTeamDto = {
  id: "65t111111111111111111111",
  hackathonId: baseHackathon.id,
  name: "Node Runners",
  track: "Embedded IoT",
  needsPowerSocket: false,
  status: "registered",
  createdBy: participantUser.id,
  memberCount: 1,
  utrNumber: "123456789012",
  paymentStatus: "pending_verification",
  roster: [
    {
      id: "m-1",
      role: "leader",
      fullName: "Asha Rao",
      email: "asha@example.com",
      phone: "9876543210",
      checkedIn: false,
    },
  ],
  members: [
    {
      id: "m-1",
      userId: participantUser.id,
      role: "leader",
      status: "active",
    },
  ],
  createdAt: "2027-01-05T00:00:00.000Z",
};

function renderPortalRoutes(
  initialEntry: string,
  user: UserPublicDto | null,
  loginSpy = vi.fn().mockResolvedValue({ role: "participant" }),
  isBootstrapping = false,
) {
  const authValue: AuthState = {
    user,
    isBootstrapping,
    login: loginSpy,
    register: vi.fn().mockResolvedValue({ role: "member" }),
    logout: vi.fn(),
    refreshUser: vi.fn(),
    setUser: vi.fn(),
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <AuthContext.Provider value={authValue}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <LocationEcho />
            <Routes>
              <Route
                path="/events/hack-the-things"
                element={<HackTheThingsPage />}
              />
              <Route path="/events/:slug" element={<PublicEventDetailPage />} />
              <Route
                path="/events/:slug/register"
                element={<PublicHackathonRegisterPage />}
              />
              <Route element={<AuthLayout />}>
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/login" element={<AuthPage />} />
                <Route path="/register" element={<AuthPage />} />
                <Route path="/register-participant" element={<AuthPage />} />
              </Route>
              <Route
                path="/dashboard/participant"
                element={<div>Participant Dashboard</div>}
              />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

function jsonResponse(body: unknown, status = 200) {
  const payload =
    typeof body === "object" && body !== null && !("meta" in body)
      ? { ...body, meta: { requestId: "test-req" } }
      : body;
  return Promise.resolve(
    new Response(JSON.stringify(payload), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function mockHackathonFetch(
  hackathonResponse: () => Promise<Response>,
) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = getRequestUrl(input);
    if (url.includes("/home")) {
      return jsonResponse({
        success: true,
        data: { config: DEFAULT_HOME_PAGE_CONFIG },
      });
    }
    if (url.includes("/events/slug/")) {
      return jsonResponse(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Not found", requestId: "r1" },
        },
        404,
      );
    }
    if (url.includes("/hackathons/slug/")) {
      return hackathonResponse();
    }
    return jsonResponse({ success: true, data: [] });
  });
}

describe("sanitizeNextPath", () => {
  it("allows safe same-origin relative paths and blocks external/protocol URLs", () => {
    expect(sanitizeNextPath("/events/hack-the-things/register")).toBe(
      "/events/hack-the-things/register",
    );
    expect(sanitizeNextPath("//evil.com")).toBeNull();
    expect(sanitizeNextPath("/\\evil.com")).toBeNull();
    expect(sanitizeNextPath("https://evil.com")).toBeNull();
    expect(sanitizeNextPath("http://evil.com")).toBeNull();
    expect(sanitizeNextPath("javascript:alert(1)")).toBeNull();
    expect(sanitizeNextPath("/auth?redirect=/events/x")).toBeNull();
    expect(sanitizeNextPath("/login")).toBeNull();
  });
});

describe("AuthPage ?redirect= handling", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("preserves ?redirect= across tab switches and navigates to it on sign in", async () => {
    const user = userEvent.setup();
    const loginSpy = vi.fn().mockResolvedValue({ role: "participant" });
    renderPortalRoutes(
      "/auth?redirect=%2Fevents%2Fhack-the-things%2Fregister",
      null,
      loginSpy,
    );

    await user.click(screen.getByRole("tab", { name: /^participant$/i }));
    expect(screen.getByTestId("location-echo")).toHaveTextContent(
      "/register-participant?redirect=%2Fevents%2Fhack-the-things%2Fregister",
    );

    await user.click(screen.getByRole("tab", { name: /sign in/i }));
    expect(screen.getByTestId("location-echo")).toHaveTextContent(
      "/login?redirect=%2Fevents%2Fhack-the-things%2Fregister",
    );

    const emailInput = screen.getAllByLabelText(/email/i)[0];
    const passwordInput = screen.getAllByLabelText(/password/i)[0];
    if (!emailInput || !passwordInput) {
      throw new Error("Sign in inputs not found");
    }
    await user.type(emailInput, "asha@example.com");
    await user.type(passwordInput, "Password123!");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    await waitFor(() => {
      expect(screen.getByTestId("location-echo")).toHaveTextContent(
        "/events/hack-the-things/register",
      );
    });
  });
});

describe("/events/:slug direct hackathon overview and /register guards", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders hackathon directly on /events/:slug without redirecting and links Register Team to /register", async () => {
    mockHackathonFetch(() =>
      jsonResponse({
        success: true,
        data: { hackathon: baseHackathon, teams: [], submissions: [] },
      }),
    );

    renderPortalRoutes("/events/custom-hack", null);

    expect(
      await screen.findByRole("heading", { name: "Hack The Things" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("location-echo")).toHaveTextContent(
      "/events/custom-hack",
    );
    expect(
      screen.getByText("Only the team leader needs an account."),
    ).toBeInTheDocument();
    const registerLinks = screen.getAllByRole("link", {
      name: /register team/i,
    });
    expect(registerLinks[0]).toHaveAttribute(
      "href",
      "/events/hack-the-things/register",
    );
  });

  it("navigates from restored /events/hack-the-things Register CTA directly to /events/hack-the-things/register", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = getRequestUrl(input);
      if (url.includes("/home")) {
        return jsonResponse({
          success: true,
          data: { config: DEFAULT_HOME_PAGE_CONFIG },
        });
      }
      if (url.includes("/hackathons/slug/hack-the-things")) {
        return jsonResponse({
          success: true,
          data: { hackathon: baseHackathon, teams: [], submissions: [] },
        });
      }
      return jsonResponse({ success: true, data: [] });
    });

    renderPortalRoutes("/events/hack-the-things", null);

    const registerBtn = await screen.findByRole("button", {
      name: /register/i,
    });
    await user.click(registerBtn);

    await waitFor(() => {
      expect(screen.getByTestId("location-echo")).toHaveTextContent(
        "/events/hack-the-things/register",
      );
    });
    expect(
      await screen.findByRole("heading", {
        name: /sign in to register your team/i,
      }),
    ).toBeInTheDocument();
  });

  it("shows My Team card with UPI Transaction ID and Edit Team link when user has an editable team", async () => {
    mockHackathonFetch(() =>
      jsonResponse({
        success: true,
        data: {
          hackathon: { ...baseHackathon, requiresPayment: true, feeAmount: 200 },
          teams: [existingTeam],
          submissions: [],
        },
      }),
    );

    renderPortalRoutes("/events/custom-hack", participantUser);

    expect(
      await screen.findByText(/My Team: Node Runners/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Submitted$/i)).toBeInTheDocument();
    expect(
      screen.getByText(/^Payment Verification Pending$/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/123456789012/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /edit team/i })[0],
    ).toHaveAttribute("href", "/events/hack-the-things/register");
  });

  it("keeps logged-out users on /events/:slug/register with Event Brief and inline auth prompt", async () => {
    mockHackathonFetch(() =>
      jsonResponse({
        success: true,
        data: { hackathon: baseHackathon, teams: [], submissions: [] },
      }),
    );

    renderPortalRoutes("/events/hack-the-things/register", null);

    expect(
      await screen.findByRole("heading", { name: /event brief/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /sign in to register your team/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Only the team leader needs an account."),
    ).toBeInTheDocument();
    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("link", { name: /^sign in$/i }),
    ).toHaveAttribute(
      "href",
      "/auth?redirect=%2Fevents%2Fhack-the-things%2Fregister",
    );
    expect(
      within(main).getByRole("link", { name: /participant sign up/i }),
    ).toHaveAttribute(
      "href",
      "/register-participant?redirect=%2Fevents%2Fhack-the-things%2Fregister",
    );
    expect(screen.getByTestId("location-echo")).toHaveTextContent(
      "/events/hack-the-things/register",
    );
  });

  it("waits for auth hydration on /events/:slug/register without bouncing to /auth", async () => {
    mockHackathonFetch(() =>
      jsonResponse({
        success: true,
        data: { hackathon: baseHackathon, teams: [], submissions: [] },
      }),
    );

    renderPortalRoutes(
      "/events/hack-the-things/register",
      null,
      undefined,
      true,
    );

    await waitFor(() => {
      expect(screen.getByTestId("location-echo")).toHaveTextContent(
        "/events/hack-the-things/register",
      );
    });
    expect(
      screen.queryByRole("heading", { name: /sign in to register your team/i }),
    ).not.toBeInTheDocument();
  });

  it("redirects non-hackathon slugs on /events/:slug/register back to /events/:slug", async () => {
    mockHackathonFetch(() =>
      jsonResponse(
        {
          success: false,
          error: { code: "NOT_FOUND", message: "Not found", requestId: "r1" },
        },
        404,
      ),
    );

    renderPortalRoutes("/events/regular-workshop/register", participantUser);

    await waitFor(() => {
      expect(screen.getByTestId("location-echo")).toHaveTextContent(
        "/events/regular-workshop",
      );
    });
  });

  it("blocks core/admin users on /events/:slug/register with organizer notice", async () => {
    mockHackathonFetch(() =>
      jsonResponse({
        success: true,
        data: { hackathon: baseHackathon, teams: [], submissions: [] },
      }),
    );

    renderPortalRoutes("/events/hack-the-things/register", coreUser);

    expect(
      await screen.findByText(
        /Admin and core staff manage hackathons and cannot register as participants/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /manage in dashboard/i }),
    ).toHaveAttribute("href", `/dashboard/hackathons/${baseHackathon.id}`);
  });

  it("renders two-column registration form and hides member section when 1 Solo is selected", async () => {
    const user = userEvent.setup();
    mockHackathonFetch(() =>
      jsonResponse({
        success: true,
        data: { hackathon: baseHackathon, teams: [], submissions: [] },
      }),
    );

    renderPortalRoutes("/events/hack-the-things/register", participantUser);

    expect(
      await screen.findByRole("heading", { name: /team information/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /team member details/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: /2 members/i }));
    expect(
      screen.getByRole("heading", { name: /team member details/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: /1 solo/i }));
    expect(
      screen.queryByRole("heading", { name: /team member details/i }),
    ).not.toBeInTheDocument();
  });

  it("submits paid team creation with FormData screenshot and surfaces single real API error toast on failure", async () => {
    const user = userEvent.setup();
    const paidHackathon: HackathonDto = {
      ...baseHackathon,
      requiresPayment: true,
      feeAmount: 250,
      upiId: "iotclub@upi",
    };
    const fetchCalls: Array<{ url: string; method: string; body: unknown }> = [];
    let failRegister = true;

    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = getRequestUrl(input);
      const method = init?.method ?? "GET";
      if (url.includes("/home")) {
        return jsonResponse({
          success: true,
          data: { config: DEFAULT_HOME_PAGE_CONFIG },
        });
      }
      if (url.includes("/hackathons/slug/")) {
        return jsonResponse({
          success: true,
          data: { hackathon: paidHackathon, teams: [], submissions: [] },
        });
      }
      if (url.endsWith(`/hackathons/${paidHackathon.id}/teams`) && method === "POST") {
        fetchCalls.push({ url, method, body: init?.body });
        return jsonResponse({ success: true, data: { ...existingTeam, status: "forming" } }, 201);
      }
      if (url.includes("/register") && method === "POST") {
        fetchCalls.push({ url, method, body: init?.body });
        if (failRegister) {
          return jsonResponse(
            {
              success: false,
              error: {
                code: "CONFLICT",
                message: "This UPI Transaction ID has already been submitted",
                requestId: "req-dup-upi",
                details: [{ field: "utrNumber", message: "Duplicate reference" }],
              },
            },
            409,
          );
        }
        return jsonResponse({ success: true, data: { registered: true } });
      }
      if (url.includes(`/hackathons/${paidHackathon.id}/teams/${existingTeam.id}`) && method === "PATCH") {
        fetchCalls.push({ url, method, body: init?.body });
        return jsonResponse({ success: true, data: existingTeam });
      }
      return jsonResponse({ success: true, data: [] });
    });

    renderPortalRoutes("/events/hack-the-things/register", participantUser);

    await user.type(await screen.findByLabelText(/team name/i), "Paid Squad");
    await user.type(screen.getByLabelText(/mobile|phone/i), "9876543210");
    await user.type(
      screen.getByLabelText(/upi reference number/i),
      "123456789012",
    );
    const fileInput = screen.getByLabelText(/upload screenshot/i);
    const pngFile = new File(["png"], "receipt.png", { type: "image/png" });
    await user.upload(fileInput, pngFile);

    await user.click(
      screen.getByLabelText(/non-refundable once submitted/i),
    );
    await user.click(
      screen.getByLabelText(/team member details entered above are accurate/i),
    );
    await user.click(
      screen.getByLabelText(/agree to the hackathon rules/i),
    );

    await user.click(screen.getByRole("button", { name: /^register team$/i }));

    const alerts = await screen.findAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent(
      "This UPI Transaction ID has already been submitted (utrNumber: Duplicate reference)",
    );

    // Retry uses PATCH on the already-created team instead of POST /teams again
    failRegister = false;
    await user.click(screen.getByRole("button", { name: /^register team$/i }));

    await waitFor(() => {
      expect(screen.getByTestId("location-echo")).toHaveTextContent(
        "/events/hack-the-things",
      );
    });
    expect(fetchCalls.map((c) => c.method)).toEqual([
      "POST",
      "POST",
      "PATCH",
      "POST",
    ]);
    expect(fetchCalls[1]?.body).toBeInstanceOf(FormData);
  });

  it("edits an existing paid team via PATCH and uploads replacement screenshot", async () => {
    const user = userEvent.setup();
    const paidHackathon: HackathonDto = {
      ...baseHackathon,
      requiresPayment: true,
      feeAmount: 250,
    };
    const fetchCalls: Array<{ url: string; method: string; body: unknown }> = [];

    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = getRequestUrl(input);
      const method = init?.method ?? "GET";
      if (url.includes("/home")) {
        return jsonResponse({
          success: true,
          data: { config: DEFAULT_HOME_PAGE_CONFIG },
        });
      }
      if (url.includes("/hackathons/slug/")) {
        return jsonResponse({
          success: true,
          data: {
            hackathon: paidHackathon,
            teams: [{ ...existingTeam, paymentScreenshotUrl: "https://example.com/old.png" }],
            submissions: [],
          },
        });
      }
      if (url.endsWith(`/teams/${existingTeam.id}`) && method === "PATCH") {
        fetchCalls.push({ url, method, body: init?.body });
        return jsonResponse({ success: true, data: existingTeam });
      }
      if (url.endsWith(`/teams/${existingTeam.id}/payment-screenshot`) && method === "POST") {
        fetchCalls.push({ url, method, body: init?.body });
        return jsonResponse({
          success: true,
          data: {
            paymentScreenshotUrl: "https://example.com/new.png",
            paymentStatus: "pending_verification",
          },
        });
      }
      return jsonResponse({ success: true, data: [] });
    });

    renderPortalRoutes("/events/hack-the-things/register", participantUser);

    const saveBtn = await screen.findByRole("button", { name: /save changes/i });
    const fileInput = screen.getByLabelText(/existing screenshot/i);
    await user.upload(
      fileInput,
      new File(["png2"], "updated.png", { type: "image/png" }),
    );
    await user.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByTestId("location-echo")).toHaveTextContent(
        "/events/hack-the-things",
      );
    });
    expect(fetchCalls.map((c) => c.method)).toEqual(["PATCH", "POST"]);
    expect(fetchCalls[1]?.url).toContain("/payment-screenshot");
    expect(fetchCalls[1]?.body).toBeInstanceOf(FormData);
  });

  it("renders locked My Team on /events/:slug/register with single Open in Dashboard CTA and About Event fallback", async () => {
    mockHackathonFetch(() =>
      jsonResponse({
        success: true,
        data: {
          hackathon: { ...baseHackathon, requiresPayment: true, feeAmount: 200 },
          teams: [{ ...existingTeam, paymentStatus: "confirmed" }],
          submissions: [],
        },
      }),
    );

    renderPortalRoutes("/events/hack-the-things/register", participantUser);

    expect(
      await screen.findByText(/My Team: Node Runners/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/^Registered$/i)).toHaveLength(1);
    expect(screen.getByText(/^Confirmed$/i)).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /open in dashboard/i }),
    ).toHaveLength(1);
    expect(document.querySelector(".portal-header")).toHaveClass(
      "portal-header--subpage",
    );
  });
});
