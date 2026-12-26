import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_HOME_PAGE_CONFIG } from "@iot-club/shared";
import { AuthProvider } from "../../lib/auth-context";
import { PortalAboutProjects } from "./PortalAboutProjects";
import { PortalEvents } from "./PortalEvents";
import { PortalFooter } from "./PortalFooter";
import { PortalHero } from "./PortalHero";
import { PortalNavbar } from "./PortalNavbar";

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PortalNavbar, PortalFooter & Home Sections", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders full-page navbar 3-zone layout, canonical footer order, and Home About/Projects depth & parity", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "No refresh cookie",
            requestId: "r-nav",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    const { container } = renderWithProviders(
      <>
        <PortalNavbar
          activeRoute="events"
          navbarLogo={{
            url: "https://res.cloudinary.com/iot-club/image/upload/v1/logo.png",
            alt: "Custom IoT Emblem",
          }}
        />
        <PortalHero hero={DEFAULT_HOME_PAGE_CONFIG.hero} />
        <PortalAboutProjects
          about={DEFAULT_HOME_PAGE_CONFIG.about}
          statement={DEFAULT_HOME_PAGE_CONFIG.hero.statement}
          projectsSection={DEFAULT_HOME_PAGE_CONFIG.projectsSection}
          featuredProjects={[]}
        />
        <PortalFooter
          copyrightText={DEFAULT_HOME_PAGE_CONFIG.footer.copyrightText}
          links={DEFAULT_HOME_PAGE_CONFIG.footer.links}
        />
      </>,
    );

    const nav = screen.getByRole("navigation", { name: /^primary$/i });
    const logoImg = within(nav).getByRole("img", { name: "Custom IoT Emblem" });
    expect(logoImg).toHaveAttribute(
      "src",
      "https://res.cloudinary.com/iot-club/image/upload/v1/logo.png",
    );

    const centerLinks = Array.from(
      container.querySelectorAll(".portal-nav__pill-links a"),
    ).map((a) => a.textContent.trim());
    expect(centerLinks).toEqual(["Projects", "Events", "Hackathons"]);
    expect(within(nav).getByRole("link", { name: /^join$/i })).toHaveAttribute(
      "href",
      "/join",
    );

    expect(
      screen.getByText("THE COLLEGE COMMUNITY FOR HARDWARE MINDS"),
    ).toBeInTheDocument();
    expect(container.querySelector(".portal-torn-edge")).not.toBeNull();

    expect(
      screen.getByRole("heading", { name: "A place for hardware minds." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("IDEA → EXPERIMENT → SOMETHING REAL"),
    ).toBeInTheDocument();
    expect(screen.getByText("WHAT WE EXPLORE & BUILD")).toBeInTheDocument();

    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText("02")).toBeInTheDocument();
    expect(screen.getByText("03")).toBeInTheDocument();
    expect(screen.getByText("HARDWARE")).toBeInTheDocument();
    expect(screen.getByText("SOFTWARE")).toBeInTheDocument();
    expect(screen.getByText("ARTIFICIAL INTELLIGENCE")).toBeInTheDocument();
    expect(screen.getByText("Sense & connect")).toBeInTheDocument();
    expect(screen.getByText("Code & control")).toBeInTheDocument();
    expect(screen.getByText("Learn & adapt")).toBeInTheDocument();

    const parchmentImgs = container.querySelectorAll(
      ".explore-card--pillar .explore-card__frame-img",
    );
    expect(parchmentImgs).toHaveLength(3);
    parchmentImgs.forEach((img) => {
      expect(img.getAttribute("src")).toContain("parchment_frame");
    });

    expect(screen.getByRole("link", { name: /all projects/i })).toHaveAttribute(
      "href",
      "/projects",
    );

    const footerNav = screen.getByRole("navigation", {
      name: /public portal links/i,
    });
    const footerLabels = Array.from(footerNav.querySelectorAll("a")).map((a) =>
      a.textContent.trim(),
    );
    expect(footerLabels).toEqual([
      "Home",
      "Projects",
      "Events",
      "Hackathons",
      "People",
      "Join",
      "Sign In",
    ]);
  });

  it("streamlines Home navbar to 5 links and surfaces Hackathons next to All events on Home", () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      if (url.includes("/auth/refresh")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: false,
              error: {
                code: "UNAUTHORIZED",
                message: "No refresh cookie",
                requestId: "r-home-nav",
              },
            }),
            { status: 401, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: [],
            meta: { requestId: "r-home-ev" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    });

    const { container } = renderWithProviders(
      <>
        <PortalNavbar navbarLogo={null} />
        <PortalEvents eventsSection={DEFAULT_HOME_PAGE_CONFIG.eventsSection} />
      </>,
    );

    const homeNav = screen.getByRole("navigation", { name: /^primary$/i });
    const homeLogoLink = within(homeNav).getByRole("link", {
      name: "IoT Club Home",
    });
    expect(homeLogoLink).toHaveClass("portal-nav__logo-link");
    expect(
      within(homeLogoLink).getByRole("img", { name: "IoT Club" }),
    ).toBeInTheDocument();

    const homePillLinks = Array.from(
      container.querySelectorAll(".portal-nav__pill-links a"),
    ).map((a) => a.textContent.trim());
    expect(homePillLinks).toEqual([
      "Home",
      "Projects",
      "Events",
      "People",
      "Join",
    ]);

    expect(screen.getByRole("link", { name: /all events/i })).toHaveAttribute(
      "href",
      "/events",
    );
    expect(screen.getByRole("link", { name: /hackathons/i })).toHaveAttribute(
      "href",
      "/hackathons",
    );
  });

  it("renders safe club channels in PortalFooter and hides when empty or unsafe", () => {
    const view = renderWithProviders(
      <PortalFooter
        copyrightText={DEFAULT_HOME_PAGE_CONFIG.footer.copyrightText}
        links={DEFAULT_HOME_PAGE_CONFIG.footer.links}
        socialLinks={[
          {
            id: "gh",
            platform: "github",
            label: "IoT Club GitHub",
            url: "https://github.com/iot-club",
          },
          {
            id: "xss",
            platform: "linkedin",
            label: "Unsafe Link",
            url: "javascript:alert(1)",
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("link", { name: "IoT Club GitHub" }),
    ).toHaveAttribute("href", "https://github.com/iot-club");
    expect(
      screen.queryByRole("link", { name: "Unsafe Link" }),
    ).not.toBeInTheDocument();
    view.unmount();

    renderWithProviders(
      <PortalFooter
        copyrightText={DEFAULT_HOME_PAGE_CONFIG.footer.copyrightText}
        links={DEFAULT_HOME_PAGE_CONFIG.footer.links}
        socialLinks={[]}
      />,
    );
    expect(
      screen.queryByRole("list", { name: /club channels/i }),
    ).not.toBeInTheDocument();
  });
});
