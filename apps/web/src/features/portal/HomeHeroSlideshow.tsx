import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import {
  formatCompactCountdown,
  resolveActiveStage,
  type HeroSlideDto,
} from "@iot-club/shared";
import blueBg from "../../assets/portal/blue_bg.webp";
import { resolveAssetUrl } from "../../components/media/media-utils";
import {
  applyParallaxScrub,
  getSlideLayers,
  resetLayerTransforms,
  runDragReleaseAnimation,
  runParallaxTransition,
} from "./hero-slideshow-motion";

const AUTO_ADVANCE_MS = 6000;
const DRAG_LOCK_THRESHOLD_PX = 10;
const COMMIT_WIDTH_RATIO = 0.18;
const COMMIT_VELOCITY_PX_PER_MS = 0.45;

function formatSlideDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const datePart = date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timePart = date
    .toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
    .toUpperCase();
  return `${datePart}, ${timePart}`;
}

const NEAR_CYCLE_MS = 180 * 86_400_000;

function formatHeroDeadline(
  value: Date | string,
  nowMs: number,
  includeTime = true,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const nearCycle = Math.abs(date.getTime() - nowMs) < NEAR_CYCLE_MS;
  const datePart = date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    ...(nearCycle ? {} : { year: "numeric" }),
  });
  if (!includeTime) {
    return datePart;
  }
  const timePart = date
    .toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
    .toUpperCase();
  return `${datePart}, ${timePart}`;
}

function shortenStageLabel(label: string): string {
  return label
    .replace(/\bRegistration\b/i, "Reg")
    .replace(/\bSubmissions?\b/i, "Sub");
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface DragState {
  peekIndex: number;
  direction: 1 | -1;
}

interface GestureTracker {
  active: boolean;
  locked: "horizontal" | "vertical" | null;
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  prevX: number;
  prevTime: number;
  deltaX: number;
  direction: 1 | -1;
  peekIndex: number;
  stageWidth: number;
}

export function HomeHeroSlideshow({
  heroSlides,
}: {
  heroSlides: HeroSlideDto[];
}) {
  const slideCount = heroSlides.length;
  const isInteractive = slideCount > 1;

  const [activeIndex, setActiveIndex] = useState(0);
  const [outgoingIndex, setOutgoingIndex] = useState<number | null>(null);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [transitionTick, setTransitionTick] = useState(0);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [paused, setPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    getPrefersReducedMotion,
  );

  const safeIndex = slideCount > 0 ? activeIndex % slideCount : 0;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const frameRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const activeTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const pendingCommitIndexRef = useRef<number | null>(null);

  const gestureRef = useRef<GestureTracker>({
    active: false,
    locked: null,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    prevX: 0,
    prevTime: 0,
    deltaX: 0,
    direction: 1,
    peekIndex: 0,
    stageWidth: 1,
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => {
      setPrefersReducedMotion(mq.matches);
    };
    onChange();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => {
        mq.removeEventListener("change", onChange);
      };
    }
    return undefined;
  }, []);

  const killActiveAnimations = useCallback(() => {
    if (activeTimelineRef.current) {
      activeTimelineRef.current.kill();
      activeTimelineRef.current = null;
    }
    const viewport = viewportRef.current;
    if (viewport) {
      const targets = viewport.querySelectorAll(
        "[data-slide-frame], [data-slide-bg], [data-slide-content]",
      );
      if (targets.length > 0) {
        gsap.killTweensOf(targets);
      }
    }
  }, []);

  const goToSlide = useCallback(
    (targetIndex: number, dir: 1 | -1) => {
      if (!isInteractive) return;
      const normalized = ((targetIndex % slideCount) + slideCount) % slideCount;
      const currentBase =
        pendingCommitIndexRef.current !== null
          ? pendingCommitIndexRef.current
          : safeIndex;
      pendingCommitIndexRef.current = null;

      if (normalized === currentBase) return;

      killActiveAnimations();
      setDragState(null);
      setOutgoingIndex(currentBase);
      setDirection(dir);
      setActiveIndex(normalized);
      setTransitionTick((t) => t + 1);
    },
    [isInteractive, slideCount, safeIndex, killActiveAnimations],
  );

  const goNext = useCallback(() => {
    const currentBase =
      pendingCommitIndexRef.current !== null
        ? pendingCommitIndexRef.current
        : safeIndex;
    goToSlide(currentBase + 1, 1);
  }, [goToSlide, safeIndex]);

  const goPrev = useCallback(() => {
    const currentBase =
      pendingCommitIndexRef.current !== null
        ? pendingCommitIndexRef.current
        : safeIndex;
    goToSlide(currentBase - 1, -1);
  }, [goToSlide, safeIndex]);

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    const hasUnderHour = heroSlides.some((slide) => {
      const stage = resolveActiveStage(slide, new Date());
      if (!stage) return false;
      const diff = stage.endsAt.getTime() - Date.now();
      return diff > 0 && diff < 3_600_000;
    });
    const intervalMs = hasUnderHour ? 1000 : 60_000;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => {
      window.clearInterval(timer);
    };
  }, [heroSlides]);

  useEffect(() => {
    if (
      !isInteractive ||
      paused ||
      dragState !== null ||
      prefersReducedMotion
    ) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      goNext();
    }, AUTO_ADVANCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    isInteractive,
    paused,
    dragState,
    prefersReducedMotion,
    safeIndex,
    transitionTick,
    goNext,
  ]);

  useLayoutEffect(() => {
    if (
      !isInteractive ||
      transitionTick === 0 ||
      outgoingIndex === null ||
      outgoingIndex === safeIndex
    ) {
      return undefined;
    }

    const incomingLayers = getSlideLayers(frameRefs.current.get(safeIndex));
    const outgoingLayers = getSlideLayers(frameRefs.current.get(outgoingIndex));

    if (!incomingLayers || !outgoingLayers) {
      setOutgoingIndex(null);
      return undefined;
    }

    const ctx = gsap.context(() => {
      killActiveAnimations();
      activeTimelineRef.current = runParallaxTransition({
        outgoingLayers,
        incomingLayers,
        direction,
        prefersReducedMotion,
        onComplete: () => {
          activeTimelineRef.current = null;
          resetLayerTransforms(incomingLayers);
          setOutgoingIndex(null);
        },
      });
    }, viewportRef);

    return () => {
      ctx.revert();
    };
  }, [
    isInteractive,
    transitionTick,
    outgoingIndex,
    safeIndex,
    direction,
    prefersReducedMotion,
    killActiveAnimations,
  ]);

  useLayoutEffect(() => {
    if (!dragState || prefersReducedMotion) return;
    const g = gestureRef.current;
    if (g.locked !== "horizontal") return;
    const activeLayers = getSlideLayers(frameRefs.current.get(safeIndex));
    if (!activeLayers) return;
    const peekLayers = getSlideLayers(
      frameRefs.current.get(dragState.peekIndex),
    );
    const progress = Math.min(
      1,
      Math.abs(g.deltaX) / Math.max(1, g.stageWidth),
    );
    applyParallaxScrub(activeLayers, peekLayers, progress, dragState.direction);
  }, [dragState, prefersReducedMotion, safeIndex]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!isInteractive) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        "a, button, input, select, textarea, [role='button'], [role='tab']",
      )
    ) {
      return;
    }

    const viewport = viewportRef.current;
    const stageWidth = viewport ? viewport.getBoundingClientRect().width : 1;
    const now = performance.now();

    gestureRef.current = {
      active: true,
      locked: null,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: now,
      prevX: e.clientX,
      prevTime: now,
      deltaX: 0,
      direction: 1,
      peekIndex: (safeIndex + 1) % slideCount,
      stageWidth: Math.max(1, stageWidth),
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || e.pointerId !== g.pointerId) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (g.locked === null) {
      if (
        Math.abs(dx) < DRAG_LOCK_THRESHOLD_PX &&
        Math.abs(dy) < DRAG_LOCK_THRESHOLD_PX
      ) {
        return;
      }
      if (Math.abs(dx) > Math.abs(dy)) {
        g.locked = "horizontal";
        killActiveAnimations();
        pendingCommitIndexRef.current = null;
        setOutgoingIndex(null);
        const dir: 1 | -1 = dx < 0 ? 1 : -1;
        const peekIdx = (safeIndex + dir + slideCount) % slideCount;
        g.direction = dir;
        g.peekIndex = peekIdx;
        g.deltaX = dx;
        setDragState({ peekIndex: peekIdx, direction: dir });

        try {
          viewportRef.current?.setPointerCapture(e.pointerId);
        } catch {
          // Ignore capture errors on unsupported environments or synthetic events
        }
      } else {
        g.locked = "vertical";
        g.active = false;
        return;
      }
    }

    if (g.locked !== "horizontal") return;

    const now = performance.now();
    g.prevX = g.lastX;
    g.prevTime = g.lastTime;
    g.lastX = e.clientX;
    g.lastTime = now;
    g.deltaX = dx;

    const dir: 1 | -1 = dx < 0 ? 1 : -1;
    const peekIdx = (safeIndex + dir + slideCount) % slideCount;

    if (dir !== g.direction) {
      g.direction = dir;
      g.peekIndex = peekIdx;
      setDragState({ peekIndex: peekIdx, direction: dir });
    } else if (!prefersReducedMotion) {
      const activeLayers = getSlideLayers(frameRefs.current.get(safeIndex));
      if (!activeLayers) return;
      const peekLayers = getSlideLayers(frameRefs.current.get(peekIdx));
      const progress = Math.min(1, Math.abs(dx) / Math.max(1, g.stageWidth));
      applyParallaxScrub(activeLayers, peekLayers, progress, dir);
    }
  };

  const finishDrag = (e: PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || e.pointerId !== g.pointerId) return;

    const wasHorizontal = g.locked === "horizontal";
    g.active = false;
    g.locked = null;

    try {
      if (viewportRef.current?.hasPointerCapture(e.pointerId)) {
        viewportRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors on unsupported environments or synthetic events
    }

    if (!wasHorizontal) return;

    const absDelta = Math.abs(g.deltaX);
    const dt = Math.max(1, performance.now() - g.prevTime);
    const recentVelocity = Math.abs(e.clientX - g.prevX) / dt;
    const overallVelocity =
      absDelta / Math.max(1, performance.now() - g.lastTime + dt);
    const velocity = Math.max(recentVelocity, overallVelocity);

    const shouldCommit =
      absDelta > g.stageWidth * COMMIT_WIDTH_RATIO ||
      velocity > COMMIT_VELOCITY_PX_PER_MS;

    const dir = g.direction;
    const peekIdx = g.peekIndex;

    if (prefersReducedMotion) {
      setDragState(null);
      if (shouldCommit) {
        setActiveIndex(peekIdx);
      }
      return;
    }

    const activeLayers = getSlideLayers(frameRefs.current.get(safeIndex));
    const peekLayers = getSlideLayers(frameRefs.current.get(peekIdx));

    if (!activeLayers || !peekLayers) {
      setDragState(null);
      if (shouldCommit) {
        setActiveIndex(peekIdx);
      }
      return;
    }

    killActiveAnimations();
    const progress = Math.min(1, absDelta / Math.max(1, g.stageWidth));
    if (shouldCommit) {
      pendingCommitIndexRef.current = peekIdx;
    }

    activeTimelineRef.current = runDragReleaseAnimation({
      activeLayers,
      peekLayers,
      direction: dir,
      shouldCommit,
      progress,
      onComplete: () => {
        activeTimelineRef.current = null;
        pendingCommitIndexRef.current = null;
        resetLayerTransforms(shouldCommit ? peekLayers : activeLayers);
        setDragState(null);
        if (shouldCommit) {
          setActiveIndex(peekIdx);
        }
      },
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!isInteractive) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goNext();
    }
  };

  const visibleIndices: number[] = [safeIndex];
  if (isInteractive) {
    if (
      outgoingIndex !== null &&
      outgoingIndex !== safeIndex &&
      outgoingIndex < slideCount
    ) {
      visibleIndices.unshift(outgoingIndex);
    } else if (
      dragState !== null &&
      dragState.peekIndex !== safeIndex &&
      dragState.peekIndex < slideCount
    ) {
      visibleIndices.push(dragState.peekIndex);
    }
  }

  return (
    <div
      className={`portal-hero__slideshow ${
        isInteractive ? "portal-hero__slideshow--interactive" : ""
      }`.trim()}
      role={isInteractive ? "region" : undefined}
      aria-roledescription={isInteractive ? "carousel" : undefined}
      aria-label={isInteractive ? "Featured highlights" : undefined}
      onMouseEnter={
        isInteractive
          ? () => {
              setPaused(true);
            }
          : undefined
      }
      onMouseLeave={
        isInteractive
          ? () => {
              setPaused(false);
            }
          : undefined
      }
      onFocusCapture={
        isInteractive
          ? () => {
              setPaused(true);
            }
          : undefined
      }
      onBlurCapture={
        isInteractive
          ? () => {
              setPaused(false);
            }
          : undefined
      }
      onKeyDown={isInteractive ? handleKeyDown : undefined}
    >
      <div
        ref={viewportRef}
        className="portal-hero__slides-viewport"
        onPointerDown={isInteractive ? handlePointerDown : undefined}
        onPointerMove={isInteractive ? handlePointerMove : undefined}
        onPointerUp={isInteractive ? finishDrag : undefined}
        onPointerCancel={isInteractive ? finishDrag : undefined}
      >
        {visibleIndices.map((index) => {
          const slide = heroSlides[index];
          if (!slide) return null;
          const isCurrent = index === safeIndex;
          const resolvedCoverUrl = resolveAssetUrl(slide.coverImageUrl);
          const activeStage = resolveActiveStage(slide, new Date(nowMs));
          const stageCountdown = activeStage
            ? formatCompactCountdown(activeStage.endsAt, nowMs)
            : null;

          return (
            <div
              key={`${slide.targetType}:${slide.id}`}
              ref={(el) => {
                if (el) {
                  frameRefs.current.set(index, el);
                } else {
                  frameRefs.current.delete(index);
                }
              }}
              data-slide-frame=""
              className="portal-hero__slide-frame"
              aria-hidden={!isCurrent}
            >
              <div
                data-slide-bg=""
                className="portal-hero__slide-bg-layer"
                aria-hidden="true"
              >
                <img
                  src={resolvedCoverUrl ?? blueBg}
                  alt=""
                  className="portal-hero__blue-bg portal-hero__slide-bg"
                  draggable={false}
                />
              </div>
              <div className="portal-hero__slide-scrim" aria-hidden="true" />

              <div
                data-slide-content=""
                className="portal-hero__slide-content"
              >
                <div className="portal-hero__slide-header">
                  <span className="portal-hero__slide-badge">{slide.badge}</span>
                  {isCurrent ? (
                    <h1 id="home-heading" className="portal-hero__slide-title">
                      {slide.title}
                    </h1>
                  ) : (
                    <p className="portal-hero__slide-title" aria-hidden="true">
                      {slide.title}
                    </p>
                  )}
                  <p className="portal-hero__slide-meta tabular-nums">
                    {formatSlideDateTime(slide.startsAt)} &bull; {slide.venue}
                  </p>
                </div>

                <div className="portal-hero__slide-actions">
                  {activeStage ? (
                    <p className="portal-hero__slide-stage tabular-nums">
                      <span
                        className="portal-hero__slide-stage-dot"
                        aria-hidden="true"
                      />
                      <span className="portal-hero__slide-stage-desktop">
                        <span className="portal-hero__slide-stage-context">
                          {activeStage.label}{" "}
                          {formatHeroDeadline(activeStage.endsAt, nowMs, true)}
                        </span>
                        {stageCountdown ? (
                          <>
                            <span
                              className="portal-hero__slide-stage-divider"
                              aria-hidden="true"
                            />
                            <span className="portal-hero__slide-stage-countdown">
                              {stageCountdown}
                            </span>
                          </>
                        ) : null}
                      </span>
                      <span className="portal-hero__slide-stage-mobile">
                        <span className="portal-hero__slide-stage-context">
                          {shortenStageLabel(activeStage.label)}{" "}
                          {formatHeroDeadline(activeStage.endsAt, nowMs, true)}
                        </span>
                        {stageCountdown ? (
                          <>
                            <span
                              className="portal-hero__slide-stage-divider"
                              aria-hidden="true"
                            />
                            <span className="portal-hero__slide-stage-countdown">
                              {stageCountdown}
                            </span>
                          </>
                        ) : null}
                      </span>
                    </p>
                  ) : null}

                  <Link
                    to={slide.ctaPath}
                    className="portal-hero__slide-cta"
                    tabIndex={isCurrent ? undefined : -1}
                  >
                    <span>{slide.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {isInteractive ? (
        <>
          <button
            type="button"
            className="portal-hero__slide-arrow portal-hero__slide-arrow--prev"
            aria-label="Previous slide"
            onClick={goPrev}
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="portal-hero__slide-arrow portal-hero__slide-arrow--next"
            aria-label="Next slide"
            onClick={goNext}
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
          <div
            className="portal-hero__slide-dots"
            role="tablist"
            aria-label="Hero slides"
          >
            {heroSlides.map((slide, index) => (
              <button
                key={`${slide.targetType}:${slide.id}`}
                type="button"
                role="tab"
                aria-selected={index === safeIndex}
                aria-label={`Go to slide ${index + 1}: ${slide.title}`}
                className={`portal-hero__slide-dot ${
                  index === safeIndex ? "is-active" : ""
                }`.trim()}
                onClick={() => {
                  if (index === safeIndex) return;
                  const dir: 1 | -1 = index > safeIndex ? 1 : -1;
                  goToSlide(index, dir);
                }}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
