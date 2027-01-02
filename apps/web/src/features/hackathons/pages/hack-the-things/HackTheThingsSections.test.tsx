import { MemoryRouter } from "react-router-dom";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { HackathonDto } from "@iot-club/shared";
import { describe, expect, it, vi } from "vitest";
import { HackTheThingsDetails } from "./HackTheThingsDetails";
import { HackTheThingsProblemsSection } from "./HackTheThingsProblemsSection";
import {
  normalizePrizeItems,
  parseStructuredSections,
} from "../../../../lib/structured-text";
import {
  HackTheThingsHeader,
  HackTheThingsHero,
  HackTheThingsSeaActions,
} from "./HackTheThingsSections";

const BASE_HACKATHON: HackathonDto = {
  id: "hack-1",
  title: "Hack The Things",
  slug: "hack-the-things",
  eyebrowText: "SCHOOL OF INSTRUMENTATION PRESENTS",
  description: "Build, test, and demo a working prototype.",
  venue: "SOI First Floor, DAVV",
  status: "registration_open",
  startsAt: "2027-01-09T09:00:00.000Z",
  endsAt: "2027-01-09T18:00:00.000Z",
  registrationOpensAt: "2026-12-01T00:00:00.000Z",
  registrationClosesAt: "2027-01-08T18:00:00.000Z",
  submissionDeadline: "2027-01-09T17:00:00.000Z",
  minTeamSize: 1,
  maxTeamSize: 4,
  eligibility: "open",
  rubric: [
    { key: "eng", label: "Engineering Quality", maxScore: 10, weight: 2 },
    { key: "inn", label: "Innovation", maxScore: 10, weight: 2 },
  ],
  requiresPayment: false,
  tracks: ["IoT & Energy", "Edge AI"],
  problemStatements: [
    {
      code: "PS 01",
      track: "IoT & Energy",
      title: "Smart Grid Telemetry Node",
      summary: "Monitor sub-panel power quality in real time.",
      description: "Monitor sub-panel power quality in real time.",
      details: "Full technical brief for Smart Grid Telemetry Node.",
    },
  ],
  faqs: [
    {
      question: "Is hardware provided?",
      answer: "Power strips and basic lab test benches are available.",
    },
  ],
  submissionRequirements: {
    requireRepoUrl: true,
    requireDemoUrl: false,
    requirePitchDeckUrl: true,
  },
  createdBy: "u-1",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

describe("HackTheThings revamped sections", () => {
  it("renders floating header with logo on the left, Register link on the right, and no center nav links", () => {
    render(
      <MemoryRouter>
        <HackTheThingsHeader
          logoSrc="/logo.webp"
          logoAlt="IoT Club"
          registerTo="/events/hack-the-things/register"
        />
      </MemoryRouter>,
    );

    const header = screen.getByRole("banner");
    expect(within(header).queryByRole("navigation")).not.toBeInTheDocument();

    const logoLink = within(header).getByRole("link", { name: /iot club/i });
    expect(logoLink).toHaveAttribute("href", "/");

    const registerLink = within(header).getByRole("link", {
      name: /^register$/i,
    });
    expect(registerLink).toHaveAttribute(
      "href",
      "/events/hack-the-things/register",
    );
  });

  it("renders problem statements from DB with updated subtitle, opens the brief modal with a single close button and no register button, and animates closing", async () => {
    const user = userEvent.setup();

    const { container } = render(
      <HackTheThingsProblemsSection hackathon={BASE_HACKATHON} />,
    );

    expect(
      screen.getByText(
        "Explore the challenges below and open any brief for full technical details.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/PS 01/)).toBeInTheDocument();
    expect(screen.getByText("Smart Grid Telemetry Node")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /view brief/i }));
    const dialog = screen.getByRole("dialog");
    expect(container.contains(dialog)).toBe(false);
    expect(dialog).toHaveAttribute("data-state", "open");
    expect(
      within(dialog).getByText(
        "Full technical brief for Smart Grid Telemetry Node.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getAllByRole("button", { name: /close/i })).toHaveLength(1);
    expect(
      within(dialog).queryByRole("button", { name: /register/i }),
    ).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /close brief/i }));
    expect(dialog).toHaveAttribute("data-state", "closing");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("falls back to DB tracks when problemStatements is empty", () => {
    render(
      <HackTheThingsProblemsSection
        hackathon={{ ...BASE_HACKATHON, problemStatements: [] }}
      />,
    );

    expect(screen.getByText("TR 01 | IoT & Energy")).toBeInTheDocument();
    expect(screen.getByText("TR 02 | Edge AI")).toBeInTheDocument();
  });

  it("renders Rules & Submission Requirements and interactive FAQ accordion without payment mentions", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <HackTheThingsDetails hackathon={BASE_HACKATHON} />,
    );

    expect(
      screen.getByText(/rules & submission requirements/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Engineering Quality")).toBeInTheDocument();
    expect(screen.queryByText(/upi|payment|fee/i)).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/upi|₹/i);

    const faqBtn = screen.getByRole("button", {
      name: /is hardware provided\?/i,
    });
    expect(faqBtn).toHaveAttribute("aria-expanded", "true");
    await user.click(faqBtn);
    expect(faqBtn).toHaveAttribute("aria-expanded", "false");
  });

  it("shows registration closing time without countdown while open, and shows Registration Closed with countdown once closed", () => {
    const nowMs = new Date("2026-12-28T12:00:00.000Z").getTime();
    const openHackathon: HackathonDto = {
      ...BASE_HACKATHON,
      registrationClosesAt: "2026-12-30T14:00:00.000Z",
    };

    const { rerender } = render(
      <MemoryRouter>
        <HackTheThingsSeaActions
          hackathon={openHackathon}
          registrationOpen={true}
          countdown={{ days: 11, hours: 21, minutes: 0, seconds: 0, started: false }}
          nowMs={nowMs}
          onRegister={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("button", { name: /register team/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Closes 30 Dec, 7:30 PM/)).toBeInTheDocument();
    expect(screen.getByText("(2d 2h left)")).toBeInTheDocument();
    expect(screen.queryByText(/·/)).not.toBeInTheDocument();
    expect(screen.queryByText(/starts in \[ist\]/i)).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <HackTheThingsSeaActions
          hackathon={openHackathon}
          registrationOpen={false}
          countdown={{ days: 11, hours: 21, minutes: 0, seconds: 0, started: false }}
          nowMs={nowMs}
          onRegister={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("button", { name: /register team/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Closes 30 Dec/i)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Registration Closed");
    expect(screen.getByText(/starts in \[ist\]/i)).toBeInTheDocument();
    expect(screen.getByText("11d")).toBeInTheDocument();
    expect(screen.getByText("21h")).toBeInTheDocument();
  });

  it("handles post-start HACKATHON LIVE, post-end EVENT ENDED, and consistent AM/PM/IST hero date casing", () => {
    const liveMs = new Date("2027-01-09T12:00:00.000Z").getTime();
    const endedMs = new Date("2027-01-09T19:00:00.000Z").getTime();

    const { rerender } = render(
      <MemoryRouter>
        <HackTheThingsHero hackathon={BASE_HACKATHON} />
        <HackTheThingsSeaActions
          hackathon={BASE_HACKATHON}
          registrationOpen={false}
          countdown={{ days: 0, hours: 0, minutes: 0, seconds: 0, started: true }}
          nowMs={liveMs}
          eventEnded={false}
          onRegister={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/PM IST$/)).toBeInTheDocument();
    expect(screen.getByText("HACKATHON LIVE")).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <HackTheThingsSeaActions
          hackathon={BASE_HACKATHON}
          registrationOpen={false}
          countdown={{ days: 0, hours: 0, minutes: 0, seconds: 0, started: true }}
          nowMs={endedMs}
          eventEnded={true}
          onRegister={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("EVENT ENDED")).toBeInTheDocument();
  });

  it("parses structured and plain-text briefs in parseStructuredSections", () => {
    const structured = [
      "Intro summary line.",
      "",
      "Domain Constraint:",
      "Must run locally on edge hardware without cloud inference.",
      "",
      "Expected Solution:",
      "- Edge telemetry pipeline",
      "* Real-time anomaly alert",
      "1. Capture sensor stream",
      "2. Classify locally",
    ].join("\r\n");

    const sections = parseStructuredSections(structured);
    expect(sections).toHaveLength(3);
    expect(sections[0]).toEqual({
      heading: null,
      blocks: [{ type: "paragraph", text: "Intro summary line." }],
    });
    expect(sections[1]).toEqual({
      heading: "Domain Constraint",
      blocks: [
        {
          type: "paragraph",
          text: "Must run locally on edge hardware without cloud inference.",
        },
      ],
    });
    expect(sections[2]).toEqual({
      heading: "Expected Solution",
      blocks: [
        {
          type: "unordered-list",
          items: ["Edge telemetry pipeline", "Real-time anomaly alert"],
        },
        {
          type: "ordered-list",
          items: ["Capture sensor stream", "Classify locally"],
        },
      ],
    });
  });

  it("renders structured headings, lists, and plain-text fallback in PS brief modal", async () => {
    const user = userEvent.setup();
    const hackathonWithVariants: HackathonDto = {
      ...BASE_HACKATHON,
      problemStatements: [
        {
          code: "PS 01",
          track: "Edge AI",
          title: "Offline Vision Inspector",
          summary: "Detect PCB defects offline.",
          description: "Detect PCB defects offline.",
          details: [
            "Domain Constraint:",
            "No external cloud APIs allowed during inference.",
            "",
            "Background:",
            "Manual inspection is slow on assembly lines.",
            "",
            "Expected Solution:",
            "- On-device defect classifier",
            "- Latency under 150ms per frame",
          ].join("\n"),
        },
        {
          code: "PS 02",
          track: "IoT & Energy",
          title: "Grid Load Balancer",
          summary: "Balance microgrid loads.",
          description: "Balance microgrid loads.",
          details: [
            "Background:",
            "Campus feeders experience peak spikes.",
            "",
            "Description:",
            "Monitor and shed non-critical loads automatically.",
          ].join("\n"),
        },
        {
          code: "PS 03",
          track: "Open Innovation",
          title: "Campus Helper",
          summary: "Plain text brief.",
          description: "Plain text brief.",
          details: "Build a practical hardware prototype for campus utilities.",
        },
      ],
    };

    render(<HackTheThingsProblemsSection hackathon={hackathonWithVariants} />);

    const viewBtns = screen.getAllByRole("button", { name: /view brief/i });
    const [firstBtn, secondBtn, thirdBtn] = viewBtns;
    if (!firstBtn || !secondBtn || !thirdBtn) {
      throw new Error("Expected 3 View Brief buttons");
    }

    await user.click(firstBtn);
    let dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Domain Constraint" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("No external cloud APIs allowed during inference."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("heading", { name: "Background" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("On-device defect classifier"),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /close brief/i }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    await user.click(secondBtn);
    dialog = screen.getByRole("dialog");
    expect(
      within(dialog).queryByRole("heading", { name: /constraint/i }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).getByRole("heading", { name: "Description" }),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /close brief/i }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    await user.click(thirdBtn);
    dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(
        "Build a practical hardware prototype for campus utilities.",
      ),
    ).toBeInTheDocument();
  });

  it("normalizes structured, multiline, and delimited prize items with keyword icon keys", () => {
    expect(
      normalizePrizeItems([
        { place: "1st Place Cash Prize", reward: "INR 15,000" },
        { place: "Participation Certificate", reward: "For all finalists" },
      ]),
    ).toEqual([
      { title: "1st Place Cash Prize", description: "INR 15,000", iconKey: "trophy" },
      {
        title: "Participation Certificate",
        description: "For all finalists",
        iconKey: "award",
      },
    ]);

    const multiline = [
      "Career & Internship Track",
      "Direct interviews for top teams.",
      "",
      "Industrial Exposure",
      "Mentorship from industry engineers.",
      "",
      "Swag Kit",
      "Stickers and hardware goodies.",
      "",
      "Special Recognition",
      "Best hardware prototype.",
    ].join("\n");

    expect(normalizePrizeItems(multiline)).toEqual([
      {
        title: "Career & Internship Track",
        description: "Direct interviews for top teams.",
        iconKey: "briefcase",
      },
      {
        title: "Industrial Exposure",
        description: "Mentorship from industry engineers.",
        iconKey: "handshake",
      },
      {
        title: "Swag Kit",
        description: "Stickers and hardware goodies.",
        iconKey: "gift",
      },
      {
        title: "Special Recognition",
        description: "Best hardware prototype.",
        iconKey: "sparkles",
      },
    ]);

    expect(
      normalizePrizeItems("Cash Pool: INR 25,000\n- Hardware Kit — For winners"),
    ).toEqual([
      { title: "Cash Pool", description: "INR 25,000", iconKey: "trophy" },
      { title: "Hardware Kit", description: "For winners", iconKey: "gift" },
    ]);
  });

  it("renders Rules | Prizes side-by-side when prizes exist, omits Prizes when empty, and splits FAQs into 2 columns", async () => {
    const user = userEvent.setup();
    const withPrizesAndFaqs: HackathonDto = {
      ...BASE_HACKATHON,
      prizes: "Career Opportunities\nDirect internship interviews.\n\nCash Prize Pool\nINR 20,000 total.",
      faqs: [
        { question: "FAQ 1?", answer: "Answer 1" },
        { question: "FAQ 2?", answer: "Answer 2" },
        { question: "FAQ 3?", answer: "Answer 3" },
      ],
    };

    const { rerender } = render(
      <HackTheThingsDetails hackathon={withPrizesAndFaqs} />,
    );

    expect(
      screen.getByRole("heading", { name: /prizes & perks/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Career Opportunities")).toBeInTheDocument();
    expect(screen.getByText("INR 20,000 total.")).toBeInTheDocument();

    const faq3Btn = screen.getByRole("button", { name: "FAQ 3?" });
    expect(faq3Btn).toHaveAttribute("aria-expanded", "false");
    await user.click(faq3Btn);
    expect(faq3Btn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Answer 3")).toBeInTheDocument();

    rerender(<HackTheThingsDetails hackathon={BASE_HACKATHON} />);
    expect(
      screen.queryByRole("heading", { name: /prizes & perks/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /rules & submission requirements/i })
        .closest("article"),
    ).toHaveClass("md:col-span-2");
  });
});
