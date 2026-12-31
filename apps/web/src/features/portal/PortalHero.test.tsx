import { MemoryRouter } from "react-router-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_HOME_PAGE_CONFIG, type HeroSlideDto } from "@iot-club/shared";
import { PortalHero } from "./PortalHero";

const SAMPLE_SLIDES: HeroSlideDto[] = [
  {
    id: "65a111111111111111111111",
    targetType: "hackathon",
    badge: "Hackathon",
    title: "Hack The Things 2026",
    startsAt: "2026-08-15T04:30:00.000Z",
    venue: "SOI Main Auditorium",
    coverImageUrl: "https://res.cloudinary.com/demo/image/upload/v1/htt.webp",
    ctaLabel: "Register Now",
    ctaPath: "/events/hack-the-things",
  },
  {
    id: "65a222222222222222222222",
    targetType: "event",
    badge: "Workshop",
    title: "ESP32 Firmware Lab",
    startsAt: "2026-09-01T09:00:00.000Z",
    venue: "IoT Lab 2",
    coverImageUrl: null,
    ctaLabel: "Explore Event",
    ctaPath: "/events/esp32-firmware-lab",
  },
];

function dispatchPointer(
  target: Element,
  type: "pointerdown" | "pointermove" | "pointerup",
  {
    pointerId = 1,
    pointerType = "touch",
    clientX = 0,
    clientY = 0,
  }: {
    pointerId?: number;
    pointerType?: string;
    clientX?: number;
    clientY?: number;
  },
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
  });
  Object.defineProperty(event, "pointerId", { value: pointerId });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  act(() => {
    target.dispatchEvent(event);
  });
}

describe("PortalHero Slideshow", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("falls back to default IoT Club hero when effectiveHeroMode is default or heroSlides is empty", () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <PortalHero
          hero={DEFAULT_HOME_PAGE_CONFIG.hero}
          effectiveHeroMode="default"
          heroSlides={SAMPLE_SLIDES}
        />
      </MemoryRouter>,
    );

    expect(
      container.querySelector(".portal-hero__blue-stage--slideshow"),
    ).toBeNull();

    expect(
      screen.getByText("THE COLLEGE COMMUNITY FOR HARDWARE MINDS"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /register now/i }),
    ).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <PortalHero
          hero={DEFAULT_HOME_PAGE_CONFIG.hero}
          effectiveHeroMode="featured"
          heroSlides={[]}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByText("THE COLLEGE COMMUNITY FOR HARDWARE MINDS"),
    ).toBeInTheDocument();
  });

  it("disables arrows, dots, carousel role, and interactive drag classes when only 1 slide is present", () => {
    const { container } = render(
      <MemoryRouter>
        <PortalHero
          hero={DEFAULT_HOME_PAGE_CONFIG.hero}
          effectiveHeroMode="featured"
          heroSlides={SAMPLE_SLIDES.slice(0, 1)}
        />
      </MemoryRouter>,
    );

    expect(
      container.querySelector(".portal-hero__blue-stage--slideshow"),
    ).not.toBeNull();
    expect(
      container.querySelector(".portal-hero__slideshow--interactive"),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: /next slide/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /previous slide/i })).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Hack The Things 2026" }),
    ).toBeInTheDocument();
  });

  it("renders featured slideshow with layered DOM, prev/next, dots, and keyboard navigation", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter>
        <PortalHero
          hero={DEFAULT_HOME_PAGE_CONFIG.hero}
          effectiveHeroMode="featured"
          heroSlides={SAMPLE_SLIDES}
        />
      </MemoryRouter>,
    );

    expect(
      container.querySelector(".portal-hero__blue-stage--slideshow"),
    ).not.toBeNull();
    expect(
      container.querySelector("[data-slide-frame]"),
    ).not.toBeNull();
    expect(
      container.querySelector("[data-slide-bg]"),
    ).not.toBeNull();
    expect(
      container.querySelector("[data-slide-content]"),
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-roledescription="carousel"]'),
    ).not.toBeNull();

    expect(screen.getByText("Hackathon")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Hack The Things 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/SOI Main Auditorium/)).toBeInTheDocument();
    const cta = screen.getByRole("link", { name: /register now/i });
    expect(cta).toHaveAttribute("href", "/events/hack-the-things");
    const bgImg = container.querySelector(".portal-hero__slide-bg");
    expect(bgImg).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/demo/image/upload/v1/htt.webp",
    );

    // Next button
    await user.click(screen.getByRole("button", { name: /next slide/i }));
    expect(
      screen.getByRole("heading", { name: "ESP32 Firmware Lab" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/IoT Lab 2/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /explore event/i }),
    ).toHaveAttribute("href", "/events/esp32-firmware-lab");

    // Prev button wraps back to first slide
    await user.click(screen.getByRole("button", { name: /previous slide/i }));
    expect(
      screen.getByRole("heading", { name: "Hack The Things 2026" }),
    ).toBeInTheDocument();

    // Dot button selects second slide
    await user.click(
      screen.getByRole("tab", { name: /go to slide 2: esp32 firmware lab/i }),
    );
    expect(
      screen.getByRole("heading", { name: "ESP32 Firmware Lab" }),
    ).toBeInTheDocument();

    // Keyboard ArrowLeft returns to first slide
    const carousel = container.querySelector(
      '[aria-roledescription="carousel"]',
    ) as HTMLElement;
    fireEvent.keyDown(carousel, { key: "ArrowLeft" });
    expect(
      screen.getByRole("heading", { name: "Hack The Things 2026" }),
    ).toBeInTheDocument();
  });

  it("handles horizontal pointer swipe commit, snap-back, vertical scroll ignore, and CTA click isolation", () => {
    // Use reduced motion so commit updates activeIndex synchronously without waiting for GSAP RAF
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query === "(prefers-reduced-motion: reduce)",
          media: query,
          onchange: null,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );

    const { container } = render(
      <MemoryRouter>
        <PortalHero
          hero={DEFAULT_HOME_PAGE_CONFIG.hero}
          effectiveHeroMode="featured"
          heroSlides={SAMPLE_SLIDES}
        />
      </MemoryRouter>,
    );

    const viewport = container.querySelector(
      ".portal-hero__slides-viewport",
    ) as HTMLDivElement;
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({
      width: 400,
      height: 600,
      top: 0,
      left: 0,
      right: 400,
      bottom: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // 1. Vertical scroll gesture should NOT change slide
    dispatchPointer(viewport, "pointerdown", {
      pointerId: 1,
      clientX: 200,
      clientY: 200,
    });
    dispatchPointer(viewport, "pointermove", {
      pointerId: 1,
      clientX: 205,
      clientY: 260,
    });
    dispatchPointer(viewport, "pointerup", {
      pointerId: 1,
      clientX: 205,
      clientY: 260,
    });
    expect(
      screen.getByRole("heading", { name: "Hack The Things 2026" }),
    ).toBeInTheDocument();

    let nowMs = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => nowMs);

    // 2. Small slow horizontal drag (< 18% of 400px = 72px, low velocity) snaps back
    dispatchPointer(viewport, "pointerdown", {
      pointerId: 2,
      clientX: 200,
      clientY: 200,
    });
    nowMs += 150;
    dispatchPointer(viewport, "pointermove", {
      pointerId: 2,
      clientX: 160,
      clientY: 202,
    });
    nowMs += 150;
    dispatchPointer(viewport, "pointerup", {
      pointerId: 2,
      clientX: 160,
      clientY: 202,
    });
    expect(
      screen.getByRole("heading", { name: "Hack The Things 2026" }),
    ).toBeInTheDocument();

    // 3. Pointer down on CTA link should not start drag
    const cta = screen.getByRole("link", { name: /register now/i });
    dispatchPointer(cta, "pointerdown", {
      pointerId: 3,
      clientX: 200,
      clientY: 200,
    });
    dispatchPointer(viewport, "pointermove", {
      pointerId: 3,
      clientX: 50,
      clientY: 200,
    });
    dispatchPointer(viewport, "pointerup", {
      pointerId: 3,
      clientX: 50,
      clientY: 200,
    });
    expect(
      screen.getByRole("heading", { name: "Hack The Things 2026" }),
    ).toBeInTheDocument();

    // 4. Horizontal drag > 18% commits to next slide
    dispatchPointer(viewport, "pointerdown", {
      pointerId: 4,
      clientX: 300,
      clientY: 200,
    });
    dispatchPointer(viewport, "pointermove", {
      pointerId: 4,
      clientX: 180,
      clientY: 202,
    });
    dispatchPointer(viewport, "pointerup", {
      pointerId: 4,
      clientX: 180,
      clientY: 202,
    });
    expect(
      screen.getByRole("heading", { name: "ESP32 Firmware Lab" }),
    ).toBeInTheDocument();
  });

  it("auto-advances after 6000ms and pauses on hover", () => {
    vi.useFakeTimers();

    const { container } = render(
      <MemoryRouter>
        <PortalHero
          hero={DEFAULT_HOME_PAGE_CONFIG.hero}
          effectiveHeroMode="featured"
          heroSlides={SAMPLE_SLIDES}
        />
      </MemoryRouter>,
    );

    const carousel = container.querySelector(
      '[aria-roledescription="carousel"]',
    ) as HTMLElement;

    // Hover pauses auto-advance
    fireEvent.mouseEnter(carousel);
    act(() => {
      vi.advanceTimersByTime(6500);
    });
    expect(
      screen.getByRole("heading", { name: "Hack The Things 2026" }),
    ).toBeInTheDocument();

    // Mouse leave resumes 6000ms auto-advance
    fireEvent.mouseLeave(carousel);
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(
      screen.getByRole("heading", { name: "ESP32 Firmware Lab" }),
    ).toBeInTheDocument();
  });

  it("renders active stage end time for time-based slides and hides it when expired", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-28T12:00:00.000Z"));
    const firstSlide = SAMPLE_SLIDES[0];
    const secondSlide = SAMPLE_SLIDES[1];
    if (!firstSlide || !secondSlide) {
      throw new Error("Expected sample slides");
    }

    const timedSlides: HeroSlideDto[] = [
      {
        ...firstSlide,
        status: "registration_open",
        registrationOpensAt: "2026-12-20T00:00:00.000Z",
        registrationClosesAt: "2026-12-30T14:00:00.000Z",
        startsAt: "2027-01-09T09:00:00.000Z",
      },
      {
        ...secondSlide,
        stageLabel: "Submissions close",
        stageEndsAt: "2026-12-29T12:00:00.000Z",
      },
    ];

    const { rerender } = render(
      <MemoryRouter>
        <PortalHero
          hero={DEFAULT_HOME_PAGE_CONFIG.hero}
          effectiveHeroMode="featured"
          heroSlides={timedSlides}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Registration closes/)).toBeInTheDocument();
    expect(screen.getAllByText(/2d 2h left/).length).toBeGreaterThanOrEqual(1);

    rerender(
      <MemoryRouter>
        <PortalHero
          hero={DEFAULT_HOME_PAGE_CONFIG.hero}
          effectiveHeroMode="featured"
          heroSlides={[
            {
              ...secondSlide,
              status: "completed",
              startsAt: "2026-12-01T00:00:00.000Z",
              endsAt: "2026-12-02T00:00:00.000Z",
              stageLabel: "Old stage",
              stageEndsAt: "2026-12-10T00:00:00.000Z",
            },
          ]}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Old stage/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Registration closes/)).not.toBeInTheDocument();
  });
});
