import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_HOME_PAGE_CONFIG } from "@iot-club/shared";
import { AuthContext, type AuthState } from "../../lib/auth-store";
import { PortalJoinSection } from "./PortalJoinSection";
import { PortalFooter } from "./PortalFooter";

afterEach(() => {
  vi.restoreAllMocks();
});

function stubMatchMedia(options: { hoverFine: boolean; reducedMotion: boolean }) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches:
          query.includes("hover: hover")
            ? options.hoverFine
            : query.includes("prefers-reduced-motion")
              ? options.reducedMotion
              : false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  );
}

function renderWithRouter(ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const authValue: AuthState = {
    user: null,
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
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

function dispatchPointerMove(el: HTMLElement, clientX: number, clientY: number) {
  const event = new MouseEvent("pointermove", {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
  });
  el.dispatchEvent(event);
}

describe("DotPaperSpotlight", () => {
  it("applies dot-paper-surface to Join, keeps Footer solid, and attenuates spotlight over interactive cards", () => {
    vi.useFakeTimers();
    stubMatchMedia({ hoverFine: true, reducedMotion: false });
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) =>
      window.setTimeout(() => {
        cb(0);
      }, 0),
    );

    const { container } = renderWithRouter(
      <>
        <PortalJoinSection joinSection={DEFAULT_HOME_PAGE_CONFIG.joinSection} />
        <PortalFooter />
      </>,
    );

    const joinSection = container.querySelector("#join") as HTMLElement;
    const footer = container.querySelector("footer") as HTMLElement;
    const card = container.querySelector(".portal-home-join-cta__card") as HTMLElement;

    expect(joinSection).toHaveClass("dot-paper-surface");
    expect(footer).not.toHaveClass("dot-paper-surface");

    vi.spyOn(joinSection, "getBoundingClientRect").mockReturnValue({
      left: 100,
      top: 200,
      right: 1100,
      bottom: 600,
      width: 1000,
      height: 400,
      x: 100,
      y: 200,
      toJSON: () => ({}),
    });

    // Hover over open section space -> full spotlight
    dispatchPointerMove(joinSection, 250, 320);
    vi.runAllTimers();
    expect(joinSection.style.getPropertyValue("--dot-x")).toBe("150px");
    expect(joinSection.style.getPropertyValue("--dot-y")).toBe("120px");
    expect(joinSection.style.getPropertyValue("--dot-active")).toBe("1");

    // Hover over interactive card -> attenuated spotlight (0.35)
    dispatchPointerMove(card, 400, 350);
    vi.runAllTimers();
    expect(joinSection.style.getPropertyValue("--dot-active")).toBe("0.35");

    // Leave section -> fades out
    fireEvent.pointerLeave(joinSection);
    expect(joinSection.style.getPropertyValue("--dot-active")).toBe("0");
    vi.useRealTimers();
  });

  it("does not attach pointer spotlight when reduced motion is preferred", () => {
    stubMatchMedia({ hoverFine: true, reducedMotion: true });
    const { container } = renderWithRouter(
      <PortalJoinSection joinSection={DEFAULT_HOME_PAGE_CONFIG.joinSection} />,
    );
    const joinSection = container.querySelector("#join") as HTMLElement;
    dispatchPointerMove(joinSection, 250, 320);
    expect(joinSection.style.getPropertyValue("--dot-active")).toBe("");
  });
});
