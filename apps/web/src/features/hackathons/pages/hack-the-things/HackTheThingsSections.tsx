import { Link } from "react-router-dom";
import type { HackathonDto } from "@iot-club/shared";
import { Calendar, Clock, MapPin, Users } from "lucide-react";
import { formatRelativeDeadlineCue } from "../../../../lib/countdown";
import { formatDateTime } from "../../../../lib/format-date";

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  started: boolean;
}

export function HackTheThingsHeader({
  logoSrc,
  logoAlt,
  registerTo,
  registrationOpensAt,
}: {
  logoSrc: string;
  logoAlt: string;
  registerTo: string;
  registrationOpensAt?: string | undefined;
}) {
  return (
    <header className="htt-nav">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 font-bold tracking-wide text-[hsl(0_0%_100%)]"
        >
          <span className="inline-flex h-11 w-[100px] items-center justify-center border-2 border-[hsl(222_47%_11%)] bg-[hsl(48_96%_56%)] p-1 shadow-[2px_2px_0_hsl(222_47%_11%)]">
            <img
              src={logoSrc}
              alt={logoAlt}
              className="max-h-full max-w-full object-contain"
              draggable={false}
            />
          </span>
          <span className="hidden text-sm sm:inline">SOI · DAVV</span>
        </Link>

        <div className="flex items-center gap-2">
          {registrationOpensAt ? (
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="htt-btn htt-btn--secondary cursor-default opacity-80 text-xs sm:text-sm"
            >
              Opens {formatDateTime(registrationOpensAt)}
            </button>
          ) : (
            <Link
              to={registerTo}
              className="htt-btn htt-btn--primary text-xs sm:text-sm"
            >
              Register
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export function HackTheThingsHero({
  hackathon,
  registrationOpen,
  countdown,
  onRegister,
}: {
  hackathon: HackathonDto;
  registrationOpen: boolean;
  countdown: CountdownParts;
  onRegister: () => void;
}) {
  const tracksCount = hackathon.tracks?.length ?? 0;
  const notOpenedYet = Boolean(
    hackathon.registrationOpensAt &&
      new Date(hackathon.registrationOpensAt).getTime() > Date.now(),
  );
  const regCue = formatRelativeDeadlineCue(
    hackathon.registrationClosesAt,
    "closes",
  );
  const subCue = formatRelativeDeadlineCue(
    hackathon.submissionDeadline,
    "closes",
  );

  return (
    <>
      <section id="about" className="htt-hero px-4 py-10 sm:px-6 lg:py-14">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block border-2 border-[hsl(222_47%_11%)] bg-[hsl(48_96%_56%)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[hsl(222_47%_11%)]">
                School of Instrumentation | DAVV Presents
              </span>
              <span className="inline-block border-2 border-[hsl(222_47%_11%)] bg-[hsl(0_0%_100%)] px-3 py-1 text-xs font-bold uppercase text-[hsl(222_47%_11%)]">
                {hackathon.status.replace(/_/g, " ")}
              </span>
              {notOpenedYet && hackathon.registrationOpensAt ? (
                <span className="inline-block border-2 border-[hsl(222_47%_11%)] bg-[hsl(214_90%_95%)] px-3 py-1 text-xs font-bold text-[hsl(214_80%_32%)] tabular-nums">
                  Opens {formatDateTime(hackathon.registrationOpensAt)}
                </span>
              ) : null}
            </div>

            <h1 className="htt-display text-5xl leading-none text-[hsl(0_0%_100%)] drop-shadow-[4px_4px_0_hsl(222_47%_11%)] sm:text-6xl lg:text-7xl">
              {hackathon.title}
            </h1>

            <p className="max-w-2xl whitespace-pre-line text-base leading-relaxed text-[hsl(45_55%_96%)] sm:text-lg">
              {hackathon.description}
            </p>

            <div className="flex flex-wrap gap-2">
              <span className="htt-pill">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                Venue: {hackathon.venue}
              </span>
              <span className="htt-pill tabular-nums">
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                Starts: {formatDateTime(hackathon.startsAt)}
              </span>
              <span className="htt-pill tabular-nums">
                <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                Ends: {formatDateTime(hackathon.endsAt)}
              </span>
              <span className="htt-pill tabular-nums">
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                Team Size: {hackathon.minTeamSize}&ndash;{hackathon.maxTeamSize}
              </span>
            </div>

            <div className="htt-countdown-box inline-flex flex-wrap items-center gap-4 px-4 py-3 tabular-nums">
              <span className="text-xs font-extrabold uppercase tracking-wider">
                {notOpenedYet
                  ? "Registration Opens In (IST)"
                  : countdown.started
                    ? "Sprint Status"
                    : "Starts In (IST)"}
              </span>
              {countdown.started ? (
                <span className="text-base font-extrabold">
                  {hackathon.status === "results_published"
                    ? "Results Published"
                    : "Event Underway / Completed"}
                </span>
              ) : (
                <div className="flex items-center gap-3 text-center">
                  {[
                    { val: countdown.days, unit: "Days" },
                    { val: countdown.hours, unit: "Hrs" },
                    { val: countdown.minutes, unit: "Min" },
                    { val: countdown.seconds, unit: "Sec" },
                  ].map((item) => (
                    <div key={item.unit} className="min-w-11">
                      <div className="text-xl font-extrabold leading-none">
                        {String(item.val).padStart(2, "0")}
                      </div>
                      <div className="text-[11px] font-bold uppercase">
                        {item.unit}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1 text-xs font-medium text-[hsl(45_55%_96%)] tabular-nums">
              {hackathon.registrationOpensAt ? (
                <p>
                  Registration opens:{" "}
                  {formatDateTime(hackathon.registrationOpensAt)}
                </p>
              ) : null}
              <p>
                Registration closes:{" "}
                {formatDateTime(hackathon.registrationClosesAt)}
                {regCue ? ` (${regCue})` : ""}
              </p>
              <p>
                Submission deadline:{" "}
                {formatDateTime(hackathon.submissionDeadline)}
                {subCue ? ` (${subCue})` : ""}
              </p>
            </div>

            {registrationOpen ? (
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={onRegister}
                  className="htt-btn htt-btn--primary text-sm"
                >
                  Register Team
                </button>
              </div>
            ) : notOpenedYet && hackathon.registrationOpensAt ? (
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="htt-btn htt-btn--secondary cursor-default opacity-85 text-sm"
                >
                  Opens {formatDateTime(hackathon.registrationOpensAt)}
                </button>
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-5">
            <div className="overflow-hidden border-4 border-[hsl(222_47%_11%)] bg-[hsl(222_76%_24%)] shadow-[6px_6px_0_hsl(222_47%_11%)]">
              <img
                src="/events/hack-the-things/cover.webp"
                alt={`${hackathon.title} event cover graphic`}
                width={1600}
                height={900}
                className="aspect-video w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Event highlights" className="htt-highlights">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-5 sm:px-6 md:grid-cols-4">
          <div className="text-center">
            <div className="htt-display text-3xl leading-none uppercase sm:text-4xl">
              {hackathon.status.replace(/_/g, " ")}
            </div>
            <div className="mt-1 text-xs font-bold uppercase tracking-wider">
              Live Phase
            </div>
          </div>
          <div className="text-center">
            <div className="htt-display text-3xl leading-none tabular-nums sm:text-4xl">
              {tracksCount}
            </div>
            <div className="mt-1 text-xs font-bold uppercase tracking-wider">
              Innovation Tracks
            </div>
          </div>
          <div className="text-center">
            <div className="htt-display text-3xl leading-none tabular-nums sm:text-4xl">
              {hackathon.minTeamSize}&ndash;{hackathon.maxTeamSize}
            </div>
            <div className="mt-1 text-xs font-bold uppercase tracking-wider">
              Members / Team
            </div>
          </div>
          <div className="text-center">
            <div className="htt-display text-3xl leading-none tabular-nums sm:text-4xl">
              {hackathon.requiresPayment && hackathon.feeAmount != null
                ? `Rs. ${hackathon.feeAmount}`
                : "FREE"}
            </div>
            <div className="mt-1 text-xs font-bold uppercase tracking-wider">
              Team Entry
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
