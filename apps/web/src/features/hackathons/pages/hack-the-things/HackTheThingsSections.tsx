import { Link } from "react-router-dom";
import { formatCompactCountdown, type HackathonDto } from "@iot-club/shared";
import { ArrowRight, Calendar, Clock, Lock, MapPin, Users } from "lucide-react";
import heroPixelSky from "../../../../assets/hack-the-things/hero-pixel-sky.webp";
import hackTheThingsLogo from "../../../../assets/hack-the-things/hack-the-things-logo.webp";
import {
  formatDateTime,
  formatScheduleRange,
} from "../../../../lib/format-date";
import { PortalLogo } from "../../../portal/PortalLogo";

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  started: boolean;
}

function formatShortDeadline(value: string): string {
  return formatDateTime(value).replace(/\s+\d{4},/, ",");
}

function formatHeroDateRange(startsAtIso: string, endsAtIso: string): string {
  const { primary, secondary, isSameDay } = formatScheduleRange(
    startsAtIso,
    endsAtIso,
  );
  if (isSameDay && secondary) {
    return `${primary} · ${secondary} IST`;
  }
  const startLabel = formatDateTime(startsAtIso);
  const endLabel = formatDateTime(endsAtIso);
  if (startLabel && endLabel) {
    return `${startLabel} – ${endLabel} IST`;
  }
  return primary;
}

export function HackTheThingsHeader({
  logoSrc,
  logoAlt = "IoT Club",
  registerTo,
  registrationOpen = true,
}: {
  logoSrc?: string | undefined;
  logoAlt?: string | undefined;
  registerTo: string;
  registrationOpen?: boolean | undefined;
}) {
  return (
    <header className="htt-nav">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <PortalLogo logoSrc={logoSrc} logoAlt={logoAlt} />

        <div className="flex items-center gap-2">
          {registrationOpen ? (
            <Link
              to={registerTo}
              className="htt-btn htt-btn--primary text-xs sm:text-sm"
            >
              Register
            </Link>
          ) : null}
        </div>
      </div>
    </header>
  );
}

export function HackTheThingsHero({
  hackathon,
}: {
  hackathon: HackathonDto;
}) {
  const eyebrow =
    hackathon.eyebrowText?.trim() || "SCHOOL OF INSTRUMENTATION PRESENTS";
  const dateRangeLabel = formatHeroDateRange(
    hackathon.startsAt,
    hackathon.endsAt,
  );

  return (
    <section
      id="about"
      className="htt-hero px-4 pt-24 pb-14 sm:px-6 sm:pt-28 sm:pb-16"
      style={{ backgroundImage: `url(${heroPixelSky})` }}
    >
      <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
        <p className="htt-hero-label htt-mono inline-block px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] sm:text-sm">
          {eyebrow}
        </p>

        <div className="htt-hero-logo mt-5 w-full max-w-[520px] px-2">
          <img
            src={hackTheThingsLogo}
            alt={hackathon.title || "Hack The Things"}
            className="htt-hero-logo__img mx-auto h-auto w-full object-contain"
            draggable={false}
          />
        </div>

        <p className="htt-hero-copy htt-hero-backdrop mt-5 max-w-2xl rounded-sm px-4 py-3 text-sm leading-relaxed sm:text-base">
          {hackathon.description}
        </p>

        <div className="htt-hero-meta mt-7 flex flex-wrap items-center justify-center gap-2.5">
          <span className="htt-pill">
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{hackathon.venue}</span>
          </span>
          <span className="htt-pill tabular-nums">
            <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{dateRangeLabel}</span>
          </span>
          <span className="htt-pill tabular-nums">
            <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Team Size: {hackathon.minTeamSize}&ndash;{hackathon.maxTeamSize}
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}

export function HackTheThingsSeaActions({
  hackathon,
  registrationOpen,
  countdown,
  nowMs = Date.now(),
  eventEnded,
  onRegister,
}: {
  hackathon: HackathonDto;
  registrationOpen: boolean;
  countdown: CountdownParts;
  nowMs?: number | undefined;
  eventEnded?: boolean | undefined;
  onRegister: () => void;
}) {
  const opensAtMs = hackathon.registrationOpensAt
    ? new Date(hackathon.registrationOpensAt).getTime()
    : Number.NaN;
  const notOpenedYet =
    (Number.isFinite(opensAtMs) && opensAtMs > nowMs) ||
    hackathon.status === "upcoming";
  const endsAtMs = hackathon.endsAt
    ? new Date(hackathon.endsAt).getTime()
    : Number.NaN;
  const hasEnded = eventEnded ?? (Number.isFinite(endsAtMs) && nowMs >= endsAtMs);
  const closingRemaining = registrationOpen
    ? formatCompactCountdown(hackathon.registrationClosesAt, nowMs)
    : null;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-5 px-4 pt-10 pb-8 text-center sm:px-6">
      {registrationOpen ? (
        <div className="flex w-full max-w-xl flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onRegister}
            className="htt-btn htt-btn--primary px-7 py-3.5 text-sm sm:text-base"
          >
            Register Team
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
          {closingRemaining ? (
            <p className="htt-mono htt-pill htt-pill--deadline w-fit max-w-full text-center text-xs font-bold leading-snug">
              <span className="flex flex-col items-center gap-0.5 sm:flex-row sm:items-center sm:gap-1.5">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Closes {formatShortDeadline(hackathon.registrationClosesAt)}</span>
                </span>
                <span className="tabular-nums whitespace-nowrap">
                  ({closingRemaining})
                </span>
              </span>
            </p>
          ) : null}
        </div>
      ) : (
        <>
          {notOpenedYet && hackathon.registrationOpensAt ? (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="htt-btn htt-btn--secondary max-w-full whitespace-normal text-center cursor-default opacity-95 text-sm"
            >
              Registration Opens{" "}
              {formatDateTime(hackathon.registrationOpensAt)} IST
            </button>
          ) : (
            <div
              role="status"
              className="htt-btn htt-btn--secondary max-w-full whitespace-normal text-center cursor-default text-sm"
            >
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Registration Closed</span>
              </span>
            </div>
          )}

          <div className="htt-countdown-box inline-flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-3 tabular-nums sm:px-5">
            <span className="htt-mono htt-countdown-text text-xs font-extrabold uppercase tracking-wider">
              {notOpenedYet
                ? "Registration Opens In [IST]"
                : countdown.started
                  ? "Sprint Status"
                  : "Starts In [IST]"}
            </span>
            {countdown.started ? (
              <span className="htt-mono htt-countdown-text text-sm font-extrabold uppercase">
                {hasEnded ? "EVENT ENDED" : "HACKATHON LIVE"}
              </span>
            ) : (
              <div className="htt-mono htt-countdown-text flex items-center gap-2.5 text-base font-extrabold sm:gap-3 sm:text-xl">
                <span>{String(countdown.days).padStart(2, "0")}d</span>
                <span aria-hidden="true">:</span>
                <span>{String(countdown.hours).padStart(2, "0")}h</span>
                <span aria-hidden="true">:</span>
                <span>{String(countdown.minutes).padStart(2, "0")}m</span>
                <span aria-hidden="true">:</span>
                <span>{String(countdown.seconds).padStart(2, "0")}s</span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
