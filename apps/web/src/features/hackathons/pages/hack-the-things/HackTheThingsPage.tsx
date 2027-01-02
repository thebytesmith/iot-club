import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { HomeNavbarLogoDto } from "@iot-club/shared";
import seaTexture from "../../../../assets/hack-the-things/sea-texture.webp";
import {
  ErrorBanner,
  LoadingSkeleton,
} from "../../../../components/ui/Primitives";
import { ApiClientError, apiRequest } from "../../../../lib/api-client";
import { PortalFooter } from "../../../portal/PortalFooter";
import "../../../portal/styles/layout-shell.css";
import type { HackathonDetailResponse } from "../../../shared/query-types";
import { HackTheThingsDetails } from "./HackTheThingsDetails";
import { HackTheThingsProblemsSection } from "./HackTheThingsProblemsSection";
import {
  HackTheThingsHeader,
  HackTheThingsHero,
  HackTheThingsSeaActions,
  type CountdownParts,
} from "./HackTheThingsSections";
import "./hack-the-things.css";

function computeCountdown(
  startsAtIso: string | undefined,
  nowMs: number,
): CountdownParts {
  if (!startsAtIso) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, started: false };
  }
  const targetMs = new Date(startsAtIso).getTime();
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, started: true };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, started: false };
}

export function HackTheThingsPage() {
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement | null>(null);

  const homeConfigQuery = useQuery({
    queryKey: ["public-home-config"],
    queryFn: async () =>
      (
        await apiRequest<{ config: { navbarLogo?: HomeNavbarLogoDto | null } }>(
          "/home-config",
        )
      ).data,
  });

  const hackathonQuery = useQuery({
    queryKey: ["public", "hackathon-slug", "hack-the-things"],
    queryFn: async () =>
      (
        await apiRequest<HackathonDetailResponse>(
          "/hackathons/slug/hack-the-things",
        )
      ).data,
    retry: false,
  });

  const hackathon = hackathonQuery.data?.hackathon;
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const opensAtMs = hackathon?.registrationOpensAt
    ? new Date(hackathon.registrationOpensAt).getTime()
    : Number.NaN;
  const closesAtMs = hackathon?.registrationClosesAt
    ? new Date(hackathon.registrationClosesAt).getTime()
    : Number.NaN;
  const endsAtMs = hackathon?.endsAt
    ? new Date(hackathon.endsAt).getTime()
    : Number.NaN;
  const notOpenedYet = Boolean(
    hackathon &&
      ((Number.isFinite(opensAtMs) && opensAtMs > nowMs) ||
        hackathon.status === "upcoming"),
  );
  const eventEnded = Boolean(
    hackathon && Number.isFinite(endsAtMs) && nowMs >= endsAtMs,
  );
  const countdownTarget = notOpenedYet
    ? hackathon?.registrationOpensAt
    : hackathon?.startsAt;
  const countdown = computeCountdown(countdownTarget, nowMs);

  useEffect(() => {
    setNowMs(Date.now());
    if (!hackathon) return undefined;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [hackathon]);

  useEffect(() => {
    if (!hackathon || !pageRef.current) return undefined;
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return undefined;
    }

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.from(".htt-hero-label, .htt-hero-logo, .htt-hero-copy, .htt-hero-meta", {
        y: 22,
        opacity: 0,
        duration: 0.65,
        stagger: 0.1,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });

      const cards = gsap.utils.toArray<HTMLElement>(".htt-stagger-card");
      if (cards.length > 0) {
        gsap.from(cards, {
          y: 24,
          opacity: 0,
          duration: 0.55,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: ".htt-stagger-grid",
            start: "top 85%",
            once: true,
          },
        });
      }
    }, pageRef);

    return () => {
      ctx.revert();
    };
  }, [hackathon]);

  const registrationOpen = Boolean(
    hackathon &&
      hackathon.status === "registration_open" &&
      !notOpenedYet &&
      Number.isFinite(closesAtMs) &&
      closesAtMs > nowMs,
  );

  const handleRegister = (track?: string) => {
    const suffix = track ? `?track=${encodeURIComponent(track)}` : "";
    void navigate(`/events/hack-the-things/register${suffix}`);
  };

  const registerTo = "/events/hack-the-things/register";

  const isNotFound =
    hackathonQuery.isError &&
    hackathonQuery.error instanceof ApiClientError &&
    hackathonQuery.error.status === 404;

  return (
    <div ref={pageRef} className="htt-page relative">
      <HackTheThingsHeader
        logoSrc={homeConfigQuery.data?.config.navbarLogo?.url}
        logoAlt={homeConfigQuery.data?.config.navbarLogo?.alt || "IoT Club"}
        registerTo={registerTo}
        registrationOpen={registrationOpen}
      />

      <main>
        {hackathonQuery.isLoading ? (
          <div className="mx-auto max-w-6xl px-4 pt-28 pb-16 sm:px-6">
            <LoadingSkeleton rows={4} />
          </div>
        ) : isNotFound || !hackathon ? (
          <div className="mx-auto max-w-3xl px-4 pt-28 pb-16 sm:px-6">
            <div className="htt-card space-y-4 p-8 text-center">
              <h1 className="htt-display htt-card__title text-4xl font-extrabold uppercase">
                Hack The Things
              </h1>
              <p className="htt-card__muted text-sm">
                This hackathon event is not currently published or open for
                viewing.
              </p>
              <Link to="/events" className="htt-btn htt-btn--primary text-sm">
                Browse Club Events
              </Link>
            </div>
          </div>
        ) : hackathonQuery.isError ? (
          <div className="mx-auto max-w-3xl px-4 pt-28 pb-16 sm:px-6">
            <ErrorBanner
              message={
                hackathonQuery.error instanceof ApiClientError
                  ? hackathonQuery.error.message
                  : "Failed to load Hack The Things details."
              }
              onRetry={() => {
                void hackathonQuery.refetch();
              }}
            />
          </div>
        ) : (
          <>
            <HackTheThingsHero hackathon={hackathon} />

            <div
              className="htt-sea-section"
              style={{ backgroundImage: `url(${seaTexture})` }}
            >
              <HackTheThingsSeaActions
                hackathon={hackathon}
                registrationOpen={registrationOpen}
                countdown={countdown}
                nowMs={nowMs}
                eventEnded={eventEnded}
                onRegister={() => {
                  handleRegister();
                }}
              />
              <HackTheThingsProblemsSection hackathon={hackathon} />
              <HackTheThingsDetails hackathon={hackathon} />
            </div>
          </>
        )}
      </main>

      <PortalFooter />
    </div>
  );
}
