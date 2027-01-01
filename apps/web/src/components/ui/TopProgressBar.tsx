import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { topProgress } from "../../lib/topProgress";

const subscribe = (listener: () => void) => topProgress.subscribe(listener);
const getSnapshot = () => topProgress.getSnapshot();

/**
 * Lightweight, zero-dependency top-of-viewport progress bar wired to
 * `topProgress`. Uses GPU-composited `scaleX` with `origin-left` and
 * Soft Neo-Brutalist flat styling (no glow or spinner).
 */
export function TopProgressBar() {
  const { visible, progress } = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSnapshot,
  );

  return (
    <div
      role="progressbar"
      aria-label="Page loading progress"
      aria-hidden={!visible}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={visible ? Math.round(progress * 100) : undefined}
      className={`ui-soft-brutal pointer-events-none fixed top-0 right-0 left-0 z-[100] h-[3px] overflow-hidden !bg-transparent transition-opacity duration-150 motion-reduce:transition-none ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      <div
        className="h-full w-full origin-left border-b border-black/15 bg-emerald-700 transition-transform duration-150 ease-out motion-reduce:transition-none dark:border-transparent dark:bg-accent"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  );
}

/**
 * Suspense fallback wrapper that signals `topProgress` while a lazy route
 * chunk is loading and cleans up on unmount (including aborted navigations).
 */
export function ProgressFallback({ children }: { children: ReactNode }) {
  useEffect(() => {
    topProgress.start();
    return () => {
      topProgress.done();
    };
  }, []);

  return <>{children}</>;
}
