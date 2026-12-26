import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { HomeNavbarLogoDto } from "@iot-club/shared";
import iotLogo from "../../../../assets/portal/iot_club_logo.webp";
import {
  ErrorBanner,
  LoadingSkeleton,
} from "../../../../components/ui/Primitives";
import { ApiClientError, apiRequest } from "../../../../lib/api-client";
import { useAuth } from "../../../../lib/auth-store";
import type { HackathonDetailResponse } from "../../../shared/query-types";
import { HackTheThingsDetails } from "./HackTheThingsDetails";
import {
  HackTheThingsHeader,
  HackTheThingsHero,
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
  const { user } = useAuth();

  const homeConfigQuery = useQuery({
    queryKey: ["public-home-config"],
    queryFn: async () =>
      (
        await apiRequest<{ config: { navbarLogo?: HomeNavbarLogoDto | null } }>(
          "/home",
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
  const notOpenedYet = Boolean(
    hackathon?.registrationOpensAt &&
      new Date(hackathon.registrationOpensAt).getTime() > Date.now(),
  );
  const countdownTarget = notOpenedYet
    ? hackathon?.registrationOpensAt
    : hackathon?.startsAt;
  const [countdown, setCountdown] = useState<CountdownParts>(() =>
    computeCountdown(countdownTarget, Date.now()),
  );

  useEffect(() => {
    setCountdown(computeCountdown(countdownTarget, Date.now()));
    if (!countdownTarget) return undefined;
    const timer = window.setInterval(() => {
      setCountdown(computeCountdown(countdownTarget, Date.now()));
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [countdownTarget]);

  const registrationOpen = Boolean(
    hackathon &&
      hackathon.status === "registration_open" &&
      !notOpenedYet &&
      new Date(hackathon.registrationClosesAt).getTime() > Date.now(),
  );

  const handleRegister = (track?: string) => {
    if (!user) {
      void navigate(
        `/login?next=${encodeURIComponent("/events/hack-the-things")}`,
      );
      return;
    }
    if (hackathon?.id) {
      const suffix = track ? `?track=${encodeURIComponent(track)}` : "";
      void navigate(`/dashboard/hackathons/${hackathon.id}${suffix}`);
      return;
    }
    void navigate("/hackathons");
  };

  const registerTo = hackathon?.id
    ? `/register-participant?returnTo=${encodeURIComponent(`/dashboard/hackathons/${hackathon.id}`)}`
    : "/register-participant";

  const isNotFound =
    hackathonQuery.isError &&
    hackathonQuery.error instanceof ApiClientError &&
    hackathonQuery.error.status === 404;

  return (
    <div className="htt-page">
      <HackTheThingsHeader
        logoSrc={homeConfigQuery.data?.config.navbarLogo?.url || iotLogo}
        logoAlt={homeConfigQuery.data?.config.navbarLogo?.alt || "IoT Club"}
        registerTo={registerTo}
        registrationOpensAt={
          notOpenedYet ? hackathon?.registrationOpensAt : undefined
        }
      />

      <main>
        {hackathonQuery.isLoading ? (
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <LoadingSkeleton rows={5} />
          </div>
        ) : isNotFound ? (
          <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
            <div className="htt-card space-y-4 p-6 text-center">
              <h1 className="htt-display text-4xl">Event Not Found</h1>
              <p className="text-sm text-[hsl(220_22%_30%)]">
                This hackathon has not been published yet or is unavailable.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link to="/hackathons" className="htt-btn htt-btn--primary text-xs">
                  Browse Hackathons
                </Link>
                <Link to="/events" className="htt-btn htt-btn--secondary text-xs">
                  Browse Events
                </Link>
              </div>
            </div>
          </div>
        ) : hackathonQuery.isError || !hackathon ? (
          <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
            <ErrorBanner
              message={
                hackathonQuery.error instanceof ApiClientError
                  ? hackathonQuery.error.message
                  : "Failed to load hackathon details."
              }
              requestId={
                hackathonQuery.error instanceof ApiClientError
                  ? hackathonQuery.error.requestId
                  : undefined
              }
              onRetry={() => {
                void hackathonQuery.refetch();
              }}
            />
          </div>
        ) : (
          <>
            <HackTheThingsHero
              hackathon={hackathon}
              registrationOpen={registrationOpen}
              countdown={countdown}
              onRegister={() => {
                handleRegister();
              }}
            />
            <HackTheThingsDetails
              hackathon={hackathon}
              registrationOpen={registrationOpen}
              onSelectTrack={(track) => {
                handleRegister(track || undefined);
              }}
            />
          </>
        )}
      </main>
    </div>
  );
}
