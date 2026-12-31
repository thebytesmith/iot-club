import { useEffect, useRef, type RefObject } from "react";

const INTERACTIVE_SELECTOR =
  'a, button, [role="button"], .portal-event-card, .portal-home-join-cta__card, article';

/**
 * Updates CSS custom properties (--dot-x, --dot-y, --dot-active) directly on
 * the section DOM node inside requestAnimationFrame so pointer spotlights
 * trigger zero React re-renders. Disabled on touch and reduced-motion devices.
 */
export function useDotSpotlight<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") {
      return undefined;
    }

    if (typeof window.matchMedia !== "function") {
      return undefined;
    }

    const canHover = window.matchMedia(
      "(hover: hover) and (pointer: fine)",
    ).matches;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (!canHover || reducedMotion) {
      return undefined;
    }

    let rafId = 0;
    let lastX = -999;
    let lastY = -999;
    let lastTarget: HTMLElement | null = null;

    const flush = () => {
      rafId = 0;
      const rect = el.getBoundingClientRect();
      const x = lastX - rect.left;
      const y = lastY - rect.top;
      const overInteractive = Boolean(lastTarget?.closest(INTERACTIVE_SELECTOR));

      el.style.setProperty("--dot-x", `${x}px`);
      el.style.setProperty("--dot-y", `${y}px`);
      el.style.setProperty("--dot-active", overInteractive ? "0.35" : "1");
    };

    const onPointerMove = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      lastTarget = e.target instanceof HTMLElement ? e.target : null;
      if (!rafId) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const onPointerLeave = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      el.style.setProperty("--dot-active", "0");
    };

    el.addEventListener("pointermove", onPointerMove, { passive: true });
    el.addEventListener("pointerleave", onPointerLeave);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  return ref;
}
