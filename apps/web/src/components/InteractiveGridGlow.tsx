import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  generateAmbientPcbBurst,
  generateCardEdgeBurst,
  generatePcbBurst,
  type PcbBurst,
} from "./pcb-trace-utils";
import "./InteractiveGridGlow.css";

interface OrbState {
  x: number;
  y: number;
  size: number;
  opacity: number;
}

const MAX_ACTIVE_CIRCUITS = 4;

const INITIAL_ORBS: readonly OrbState[] = [
  { x: 22, y: 26, size: 190, opacity: 0.82 },
  { x: 76, y: 34, size: 270, opacity: 0.62 },
  { x: 48, y: 76, size: 220, opacity: 0.92 },
];

const CARD_HOVER_SELECTOR =
  ".explore-card, .event-card, .portal-event-card, .photo-card, .portal-home-join-cta__card";

function readCellSize(el: HTMLElement): number {
  const raw = window
    .getComputedStyle(el)
    .getPropertyValue("--portal-grid-size")
    .trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 28;
}

function pickNextOrb(others: readonly OrbState[]): OrbState {
  const size = 140 + Math.round(Math.random() * 180);
  const opacity = Number((0.45 + Math.random() * 0.55).toFixed(2));

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const x = 12 + Math.round(Math.random() * 76);
    const y = 10 + Math.round(Math.random() * 80);
    const tooClose = others.some(
      (other) => Math.hypot(other.x - x, other.y - y) < 20,
    );
    if (!tooClose) return { x, y, size, opacity };
  }
  return {
    x: 12 + Math.round(Math.random() * 76),
    y: 10 + Math.round(Math.random() * 80),
    size,
    opacity,
  };
}

/**
 * Ambient shifting glowing grid orbs + grid-snapped PCB copper traces
 * (random ambient circuits, card-edge hover traces, and click-to-fire bursts).
 */
export function InteractiveGridGlow() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [orbs, setOrbs] = useState<readonly OrbState[]>(INITIAL_ORBS);
  const [isVisible, setIsVisible] = useState(true);
  const [isTabVisible, setIsTabVisible] = useState(() =>
    typeof document !== "undefined" ? !document.hidden : true,
  );
  const [bursts, setBursts] = useState<readonly PcbBurst[]>([]);
  const burstSeqRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const ambientTimerRef = useRef<number | null>(null);

  const enqueueBurst = useCallback((burst: PcbBurst) => {
    setBursts((prev) => [...prev.slice(-(MAX_ACTIVE_CIRCUITS - 1)), burst]);
    const timerId = window.setTimeout(() => {
      setBursts((prev) => prev.filter((item) => item.id !== burst.id));
      timersRef.current = timersRef.current.filter((id) => id !== timerId);
    }, 1550);
    timersRef.current.push(timerId);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { threshold: 0 },
    );
    observer.observe(root);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      setIsTabVisible(!document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const parent = root?.parentElement;
    if (!root || !parent || typeof window.matchMedia !== "function") {
      return undefined;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (reducedMotion.matches || !finePointer.matches) {
      return undefined;
    }

    const cardCooldowns = new WeakMap<HTMLElement, number>();
    const handlePointerOver = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      const card = target?.closest(CARD_HOVER_SELECTOR) as HTMLElement | null;
      if (!card) return;
      if (event.relatedTarget && card.contains(event.relatedTarget as Node)) {
        return;
      }

      const now = performance.now();
      const last = cardCooldowns.get(card) ?? 0;
      if (now - last < 1200) return;
      cardCooldowns.set(card, now);

      const parentRect = parent.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const cellSize = readCellSize(parent);
      burstSeqRef.current += 1;
      enqueueBurst(
        generateCardEdgeBurst(
          cardRect,
          parentRect,
          event.clientX,
          event.clientY,
          cellSize,
          `pcb-card-${burstSeqRef.current}`,
        ),
      );
    };

    parent.addEventListener("pointerover", handlePointerOver, { passive: true });
    return () => {
      parent.removeEventListener("pointerover", handlePointerOver);
    };
  }, [enqueueBurst]);

  const scheduleAmbient = useCallback(() => {
    if (ambientTimerRef.current !== null) {
      window.clearTimeout(ambientTimerRef.current);
      ambientTimerRef.current = null;
    }

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!isVisible || !isTabVisible || reducedMotion) return;

    const delay = 2800 + Math.round(Math.random() * 2000);
    ambientTimerRef.current = window.setTimeout(() => {
      const parent = rootRef.current?.parentElement;
      if (parent) {
        const rect = parent.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const cellSize = readCellSize(parent);
          burstSeqRef.current += 1;
          enqueueBurst(
            generateAmbientPcbBurst(
              rect.width,
              rect.height,
              cellSize,
              `pcb-amb-${burstSeqRef.current}`,
            ),
          );
        }
      }
      scheduleAmbient();
    }, delay);
  }, [enqueueBurst, isTabVisible, isVisible]);

  useEffect(() => {
    scheduleAmbient();
    return () => {
      if (ambientTimerRef.current !== null) {
        window.clearTimeout(ambientTimerRef.current);
        ambientTimerRef.current = null;
      }
    };
  }, [scheduleAmbient]);

  useEffect(() => {
    const root = rootRef.current;
    const parent = root?.parentElement;
    if (!root || !parent) return undefined;

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) return undefined;

    let downState: {
      x: number;
      y: number;
      time: number;
      pointerId: number;
    } | null = null;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          'a, button, input, select, textarea, label, [role="button"], [data-no-pcb]',
        )
      ) {
        downState = null;
        return;
      }
      downState = {
        x: event.clientX,
        y: event.clientY,
        time: performance.now(),
        pointerId: event.pointerId,
      };
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!downState || downState.pointerId !== event.pointerId) return;
      const elapsed = performance.now() - downState.time;
      const distance = Math.hypot(
        event.clientX - downState.x,
        event.clientY - downState.y,
      );
      downState = null;

      if (elapsed >= 350 || distance >= 8) return;
      if (window.getSelection()?.toString().trim()) return;

      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          'a, button, input, select, textarea, label, [role="button"], [data-no-pcb]',
        )
      ) {
        return;
      }

      const rect = parent.getBoundingClientRect();
      const cellSize = readCellSize(parent);
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;
      const snappedX = Math.round(localX / cellSize) * cellSize;
      const snappedY = Math.round(localY / cellSize) * cellSize;

      burstSeqRef.current += 1;
      enqueueBurst(
        generatePcbBurst(
          snappedX,
          snappedY,
          rect.width,
          rect.height,
          cellSize,
          `pcb-${burstSeqRef.current}`,
        ),
      );
      scheduleAmbient();
    };

    parent.addEventListener("pointerdown", handlePointerDown, { passive: true });
    parent.addEventListener("pointerup", handlePointerUp, { passive: true });

    return () => {
      parent.removeEventListener("pointerdown", handlePointerDown);
      parent.removeEventListener("pointerup", handlePointerUp);
      timersRef.current.forEach((id) => {
        window.clearTimeout(id);
      });
      timersRef.current = [];
    };
  }, [enqueueBurst, scheduleAmbient]);

  const handleOrbIteration = (index: number) => {
    setOrbs((prev) =>
      prev.map((orb, i) =>
        i === index
          ? pickNextOrb(prev.filter((_, otherIdx) => otherIdx !== index))
          : orb,
      ),
    );
  };

  return (
    <div
      ref={rootRef}
      className={`interactive-grid-glow ${
        isVisible ? "" : "interactive-grid-glow--paused"
      }`.trim()}
      aria-hidden="true"
    >
      {orbs.map((orb, index) => (
        <div
          key={index}
          className={`interactive-grid-glow__layer interactive-grid-glow__orb interactive-grid-glow__orb--${index + 1}`}
          style={
            {
              "--orb-x": `${orb.x}%`,
              "--orb-y": `${orb.y}%`,
              "--orb-size": `${orb.size}px`,
              "--orb-opacity": `${orb.opacity}`,
            } as CSSProperties
          }
          onAnimationIteration={() => {
            handleOrbIteration(index);
          }}
        />
      ))}
      {bursts.length > 0 ? (
        <svg className="interactive-grid-glow__pcb-svg" aria-hidden="true">
          {bursts.map((burst) => (
            <g
              key={burst.id}
              className={
                burst.variant === "ambient"
                  ? "pcb-burst--ambient"
                  : burst.variant === "card"
                    ? "pcb-burst--card"
                    : undefined
              }
            >
              {burst.traces.map((trace) => (
                <g
                  key={trace.id}
                  style={
                    {
                      "--trace-len": `${trace.length}`,
                      "--trace-delay": `${trace.delayMs}ms`,
                    } as CSSProperties
                  }
                >
                  <path d={trace.d} className="pcb-trace__glow" />
                  <path d={trace.d} className="pcb-trace__line" />
                  <path d={trace.d} className="pcb-trace__pulse" />
                  <circle
                    cx={trace.endX}
                    cy={trace.endY}
                    r={3.2}
                    className="pcb-trace__pad"
                  />
                </g>
              ))}
              <circle
                cx={burst.originX}
                cy={burst.originY}
                r={4.5}
                className="pcb-trace__via"
                style={{
                  transformOrigin: `${burst.originX}px ${burst.originY}px`,
                }}
              />
            </g>
          ))}
        </svg>
      ) : null}
    </div>
  );
}
