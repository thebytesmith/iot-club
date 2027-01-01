import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ProgressFallback,
  TopProgressBar,
} from "../components/ui/TopProgressBar";
import { apiRequest } from "./api-client";
import { topProgress } from "./topProgress";

describe("topProgress store & TopProgressBar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    topProgress.reset();
  });

  afterEach(() => {
    topProgress.reset();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("does not flash when requests complete within 120ms", () => {
    topProgress.start();
    vi.advanceTimersByTime(100);
    expect(topProgress.getSnapshot()).toEqual({ visible: false, progress: 0 });

    topProgress.done();
    vi.advanceTimersByTime(500);
    expect(topProgress.getSnapshot()).toEqual({ visible: false, progress: 0 });
  });

  it("shows after 120ms, trickles smoothly, and completes cleanly", () => {
    topProgress.start();
    vi.advanceTimersByTime(120);
    expect(topProgress.getSnapshot()).toEqual({ visible: true, progress: 0.15 });

    vi.advanceTimersByTime(600);
    const trickled = topProgress.getSnapshot();
    expect(trickled.visible).toBe(true);
    expect(trickled.progress).toBeGreaterThan(0.15);
    expect(trickled.progress).toBeLessThanOrEqual(0.88);

    topProgress.done();
    expect(topProgress.getSnapshot()).toEqual({ visible: true, progress: 1 });

    vi.advanceTimersByTime(180);
    expect(topProgress.getSnapshot()).toEqual({ visible: false, progress: 1 });

    vi.advanceTimersByTime(160);
    expect(topProgress.getSnapshot()).toEqual({ visible: false, progress: 0 });
  });

  it("reference-counts concurrent starts and guards against negative activeCount", () => {
    topProgress.done();
    expect(topProgress.getActiveCount()).toBe(0);

    topProgress.start();
    topProgress.start();
    expect(topProgress.getActiveCount()).toBe(2);

    vi.advanceTimersByTime(120);
    expect(topProgress.getSnapshot().visible).toBe(true);

    topProgress.done();
    expect(topProgress.getActiveCount()).toBe(1);
    expect(topProgress.getSnapshot().visible).toBe(true);
    expect(topProgress.getSnapshot().progress).toBeLessThan(1);

    topProgress.done();
    expect(topProgress.getActiveCount()).toBe(0);
    expect(topProgress.getSnapshot().progress).toBe(1);
  });

  it("auto-completes after 15s safety timeout if done() is never called", () => {
    topProgress.start();
    vi.advanceTimersByTime(120);
    expect(topProgress.getSnapshot().visible).toBe(true);

    vi.advanceTimersByTime(15_000);
    expect(topProgress.getActiveCount()).toBe(0);
    expect(topProgress.getSnapshot().progress).toBe(1);

    vi.advanceTimersByTime(400);
    expect(topProgress.getSnapshot()).toEqual({ visible: false, progress: 0 });
  });

  it("always calls done() on failed apiRequest and respects silent: true", async () => {
    vi.useRealTimers();
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "INTERNAL_ERROR",
              message: "Boom",
              requestId: "req-1",
            },
          }),
          { status: 500, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    await expect(apiRequest("/test-fail")).rejects.toThrow("Boom");
    expect(topProgress.getActiveCount()).toBe(0);

    const startSpy = vi.spyOn(topProgress, "start");
    await expect(
      apiRequest("/test-silent", { silent: true }),
    ).rejects.toThrow("Boom");
    expect(startSpy).not.toHaveBeenCalled();
  });

  it("renders TopProgressBar and wires ProgressFallback mount/unmount", () => {
    const { unmount } = render(
      <>
        <TopProgressBar />
        <ProgressFallback>
          <span>Loading route</span>
        </ProgressFallback>
      </>,
    );

    expect(screen.getByText("Loading route")).toBeInTheDocument();
    expect(topProgress.getActiveCount()).toBe(1);

    const bar = screen.getByRole("progressbar", { hidden: true });
    expect(bar).toHaveAttribute("aria-hidden", "true");

    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(bar).toHaveAttribute("aria-hidden", "false");

    unmount();
    expect(topProgress.getActiveCount()).toBe(0);
  });
});
