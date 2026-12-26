import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import arduinoImg from "../../assets/portal/arduino_uno.webp";
import blueBg from "../../assets/portal/blue_bg.webp";
import buttonYellow from "../../assets/portal/button_y1.webp";
import headerPill from "../../assets/portal/header_pill.webp";
import iotLogo from "../../assets/portal/iot_club_logo.webp";
import loadingScreenBg from "../../assets/portal/loading_screen_bg.webp";
import multimeterImg from "../../assets/portal/multimeter.webp";
import tornPageImg from "../../assets/portal/torn_page.webp";
import { playArcadeChime } from "./audio";
import { SPARKLE_TOKEN_VARS } from "./portal-constants";

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  isStar: boolean;
  color: string;
  alpha: number;
  decay: number;
}

function PixelSparkleCanvas({
  burstEmitterRef,
}: {
  burstEmitterRef: RefObject<((x: number, y: number) => void) | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<SparkleParticle[]>([]);
  const sparkleColorsRef = useRef<string[]>([]);
  const lastPointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const styles = getComputedStyle(document.documentElement);
    const resolved = SPARKLE_TOKEN_VARS.map((v) =>
      styles.getPropertyValue(v).trim(),
    ).filter((c) => c.length > 0);
    const fallbackWhite =
      styles.getPropertyValue("--portal-white").trim() || "white";
    sparkleColorsRef.current = resolved.length > 0 ? resolved : [fallbackWhite];
  }, []);

  const addParticle = useCallback(
    (x: number, y: number, vx: number, vy: number, isStar = false) => {
      const particles = particlesRef.current;
      if (particles.length > 120) {
        particles.shift();
      }
      const palette = sparkleColorsRef.current;
      const color =
        palette[Math.floor(Math.random() * palette.length)] ?? "white";
      particles.push({
        x,
        y,
        vx,
        vy,
        isStar,
        color,
        alpha: 1,
        decay: 0.025 + Math.random() * 0.02,
      });
    },
    [],
  );

  const triggerBurst = useCallback(
    (x: number, y: number) => {
      for (let i = 0; i < 30; i += 1) {
        const angle = (i / 30) * Math.PI * 2 + Math.random() * 0.3;
        const speed = 2.0 + Math.random() * 4.5;
        addParticle(
          x,
          y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          i % 2 === 0,
        );
      }
    },
    [addParticle],
  );

  useEffect(() => {
    burstEmitterRef.current = triggerBurst;
  }, [burstEmitterRef, triggerBurst]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let animId = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });

    const render = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const particles = particlesRef.current;

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        if (!p) continue;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.04;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          const last = particles[particles.length - 1];
          if (last) {
            particles[i] = last;
          }
          particles.pop();
          continue;
        }

        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;

        if (p.isStar) {
          ctx.fillRect(p.x - 2, p.y, 5, 1);
          ctx.fillRect(p.x, p.y - 2, 1, 5);
        } else {
          ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
        }
      }

      ctx.globalAlpha = 1;
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    const onPointerMove = (e: PointerEvent) => {
      if (
        Math.hypot(
          e.clientX - lastPointerRef.current.x,
          e.clientY - lastPointerRef.current.y,
        ) > 10
      ) {
        const angle = Math.random() * Math.PI * 2;
        addParticle(
          e.clientX,
          e.clientY,
          Math.cos(angle) * 1.1,
          Math.sin(angle) * 1.1,
          Math.random() > 0.6,
        );
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
      }
    };

    const onGlobalPointerDown = (e: PointerEvent) => {
      playArcadeChime();
      triggerBurst(e.clientX, e.clientY);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onGlobalPointerDown);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onGlobalPointerDown);
    };
  }, [addParticle, triggerBurst]);

  return (
    <canvas
      ref={canvasRef}
      className="portal-splash__canvas"
      aria-hidden="true"
    />
  );
}

export function LoadingScreen({ onStart }: { onStart: () => void }) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const burstEmitterRef = useRef<((x: number, y: number) => void) | null>(null);
  const [isPressed, setIsPressed] = useState(false);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const preloadSources = [
      iotLogo,
      blueBg,
      multimeterImg,
      arduinoImg,
      tornPageImg,
      headerPill,
      buttonYellow,
    ];
    preloadSources.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => {
        window.clearTimeout(id);
      });
    };
  }, []);

  const handleStart = useCallback(() => {
    if (isFadingOut) return;
    playArcadeChime();
    setIsPressed(true);
    timersRef.current.push(
      window.setTimeout(() => {
        setIsPressed(false);
      }, 200),
    );

    if (burstEmitterRef.current) {
      const rect = buttonRef.current?.getBoundingClientRect();
      const centerX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const centerY = rect
        ? rect.top + rect.height / 2
        : window.innerHeight * 0.9;
      burstEmitterRef.current(centerX, centerY);
    }

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reducedMotion) {
      onStart();
      return;
    }

    timersRef.current.push(
      window.setTimeout(() => {
        setIsFadingOut(true);
        timersRef.current.push(
          window.setTimeout(() => {
            onStart();
          }, 350),
        );
      }, 450),
    );
  }, [isFadingOut, onStart]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [handleStart]);

  return (
    <div
      className={`portal-splash ${isFadingOut ? "portal-splash--fade-out" : ""}`}
    >
      <img
        src={loadingScreenBg}
        alt="IoT Club Pixel Art Loading Screen"
        className="portal-splash__bg"
        draggable={false}
      />

      <div className="press-start-wrap">
        <button
          ref={buttonRef}
          type="button"
          className={`press-start-btn ${isPressed ? "is-pressed" : ""}`}
          onClick={handleStart}
          aria-label="Press Start to enter IoT Club portal"
        >
          <span className="pixel-bracket" aria-hidden="true">
            [
          </span>
          <span className="press-start-btn__label">PRESS START</span>
          <span className="pixel-bracket" aria-hidden="true">
            ]
          </span>
        </button>
      </div>

      <PixelSparkleCanvas burstEmitterRef={burstEmitterRef} />
    </div>
  );
}
