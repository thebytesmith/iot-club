import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ScrollToTop } from "./ScrollToTop";

function RouteHarness() {
  const navigate = useNavigate();
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          void navigate("/events");
        }}
      >
        Go Events
      </button>
      <button
        type="button"
        onClick={() => {
          void navigate("/#people");
        }}
      >
        Go People Hash
      </button>
      <div id="people">People Section</div>
    </div>
  );
}

describe("ScrollToTop", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("scrolls to top on route change and scrolls to hash element when hash is present", async () => {
    const user = userEvent.setup();
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    render(
      <MemoryRouter initialEntries={["/projects"]}>
        <ScrollToTop />
        <Routes>
          <Route path="*" element={<RouteHarness />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(scrollToSpy).toHaveBeenCalledWith({
      top: 0,
      left: 0,
      behavior: "instant",
    });

    scrollToSpy.mockClear();
    await user.click(screen.getByRole("button", { name: "Go Events" }));
    expect(scrollToSpy).toHaveBeenCalledWith({
      top: 0,
      left: 0,
      behavior: "instant",
    });

    scrollToSpy.mockClear();
    await user.click(screen.getByRole("button", { name: "Go People Hash" }));
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: "instant",
      block: "start",
    });
    expect(scrollToSpy).not.toHaveBeenCalled();
  });
});
