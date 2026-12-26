import type { HackathonDto, HackathonPrizeItemDto } from "@iot-club/shared";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  Phone,
  ShieldAlert,
} from "lucide-react";

const TRACK_BADGE_CLASSES = [
  "htt-track-badge--0",
  "htt-track-badge--1",
  "htt-track-badge--2",
  "htt-track-badge--3",
] as const;

function renderPrizesSummary(prizes: string | HackathonPrizeItemDto[]) {
  if (typeof prizes === "string") {
    return <p className="whitespace-pre-line text-sm">{prizes}</p>;
  }
  return (
    <ul className="space-y-1.5 text-sm">
      {prizes.map((p, idx) => (
        <li key={idx} className="flex items-center justify-between gap-2">
          <span className="font-bold">{p.place}</span>
          <span>{p.reward}</span>
        </li>
      ))}
    </ul>
  );
}

export function HackTheThingsDetails({
  hackathon,
  registrationOpen,
  onSelectTrack,
}: {
  hackathon: HackathonDto;
  registrationOpen: boolean;
  onSelectTrack: (track: string) => void;
}) {
  const tracks = hackathon.tracks ?? [];
  const schedule = hackathon.schedule ?? [];
  const trackDescriptions = hackathon.trackDescriptions ?? {};
  const hasPrizes = Boolean(
    hackathon.prizes &&
      (typeof hackathon.prizes === "string"
        ? hackathon.prizes.trim().length > 0
        : hackathon.prizes.length > 0),
  );
  const contact = hackathon.contactInfo;
  const socialHref = contact?.socialHandle
    ? contact.socialHandle.startsWith("http")
      ? contact.socialHandle
      : `https://instagram.com/${contact.socialHandle.replace(/^@/, "")}`
    : null;

  return (
    <>
      {tracks.length > 0 ? (
        <section id="domains" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-6 space-y-2">
            <span className="htt-marker text-sm text-[hsl(345_86%_50%)]">
              Pick Your Track
            </span>
            <h2 className="htt-display text-4xl sm:text-5xl">
              {tracks.length} Innovation Domains
            </h2>
            <p className="max-w-2xl text-sm text-[hsl(220_22%_30%)] sm:text-base">
              {registrationOpen
                ? "Select a domain below to jump directly into team registration with that track pre-selected."
                : "Tracks defined for this hackathon."}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {tracks.map((track, index) => {
              const badgeClass =
                TRACK_BADGE_CLASSES[index % TRACK_BADGE_CLASSES.length] ??
                TRACK_BADGE_CLASSES[0];
              const trackDescription = trackDescriptions[track];
              return (
                <article
                  key={track}
                  className="htt-card flex flex-col justify-between gap-4 p-5"
                >
                  <div className="space-y-2">
                    <span
                      className={`inline-block border-2 border-[hsl(222_47%_11%)] px-2.5 py-0.5 text-xs font-extrabold uppercase tabular-nums ${badgeClass}`}
                    >
                      Track {String(index + 1).padStart(2, "0")}
                    </span>
                    <h3 className="text-lg font-extrabold leading-snug">
                      {track}
                    </h3>
                    {trackDescription ? (
                      <p className="whitespace-pre-line text-sm leading-relaxed text-[hsl(220_22%_30%)]">
                        {trackDescription}
                      </p>
                    ) : null}
                  </div>
                  {registrationOpen ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTrack(track);
                      }}
                      className="htt-btn htt-btn--secondary w-full text-xs"
                    >
                      Select Track
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {schedule.length > 0 ? (
        <section
          id="schedule"
          className="border-y-4 border-[hsl(222_47%_11%)] bg-[hsl(0_0%_100%)] px-4 py-12 sm:px-6"
        >
          <div className="mx-auto max-w-6xl">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="htt-marker text-sm text-[hsl(219_79%_46%)]">
                  Event Day Flow
                </span>
                <h2 className="htt-display text-4xl sm:text-5xl">
                  Event Schedule
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {schedule.map((slot, idx) => (
                <div
                  key={`${slot.time}-${idx}`}
                  className="htt-card space-y-1.5 p-4"
                >
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[hsl(219_79%_46%)] tabular-nums">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {slot.time}
                  </div>
                  <h3 className="text-base font-extrabold">{slot.title}</h3>
                  <p className="whitespace-pre-line text-sm text-[hsl(220_22%_30%)]">
                    {slot.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section id="rules" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="htt-card space-y-4 p-6 lg:col-span-7">
            <h2 className="htt-display text-3xl sm:text-4xl">
              Rules &amp; Submission Requirements
            </h2>
            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(174_72%_34%)]"
                  aria-hidden="true"
                />
                <span>
                  Team size: {hackathon.minTeamSize} to {hackathon.maxTeamSize}{" "}
                  members per team.
                </span>
              </li>
              {hackathon.submissionRequirements ? (
                <li className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(174_72%_34%)]"
                    aria-hidden="true"
                  />
                  <span>
                    Submissions — Repository URL:{" "}
                    <strong>
                      {hackathon.submissionRequirements.requireRepoUrl
                        ? "Required"
                        : "Optional"}
                    </strong>
                    , Demo URL:{" "}
                    <strong>
                      {hackathon.submissionRequirements.requireDemoUrl
                        ? "Required"
                        : "Optional"}
                    </strong>
                    , Pitch Deck:{" "}
                    <strong>
                      {hackathon.submissionRequirements.requirePitchDeckUrl
                        ? "Required"
                        : "Optional"}
                    </strong>
                    .
                  </span>
                </li>
              ) : null}
              {hackathon.rubric.length > 0 ? (
                <li className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(174_72%_34%)]"
                    aria-hidden="true"
                  />
                  <span>
                    Judging Rubric:{" "}
                    {hackathon.rubric
                      .map((r) => `${r.label} (${r.weight}%)`)
                      .join(", ")}
                    .
                  </span>
                </li>
              ) : null}
            </ul>

            {hackathon.rulesUrl ? (
              <a
                href={hackathon.rulesUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="htt-btn htt-btn--secondary text-xs"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Official Rules Document
              </a>
            ) : null}

            {hasPrizes && hackathon.prizes ? (
              <div className="space-y-2 border-t-2 border-[hsl(222_47%_11%)] pt-4">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase">
                  <Award className="h-4 w-4" aria-hidden="true" />
                  Prizes
                </div>
                {renderPrizesSummary(hackathon.prizes)}
              </div>
            ) : null}
          </div>

          <div className="htt-card flex flex-col justify-between gap-4 bg-[hsl(48_96%_56%)] p-6 lg:col-span-5">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase">
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                Registration &amp; Payment Info
              </div>
              <h3 className="text-xl font-extrabold tabular-nums">
                {hackathon.requiresPayment && hackathon.feeAmount != null
                  ? `Rs. ${hackathon.feeAmount} per Team`
                  : "Free Team Registration"}
              </h3>
              {hackathon.requiresPayment ? (
                <div className="space-y-1.5 text-sm">
                  <p className="whitespace-pre-line">
                    {hackathon.paymentInstructions ||
                      "One 12-digit UPI Reference Number and payment screenshot covers the entire team."}
                  </p>
                  <p className="text-xs text-[hsl(220_22%_25%)]">
                    Paid registrations are verified by core staff before
                    check-in.
                  </p>
                  {hackathon.upiId ? (
                    <p className="font-mono text-xs">
                      UPI ID: <strong>{hackathon.upiId}</strong>
                    </p>
                  ) : null}
                  {hackathon.bankingName ? (
                    <p className="text-xs">
                      Banking Name: <strong>{hackathon.bankingName}</strong>
                    </p>
                  ) : null}
                  {hackathon.paymentQrUrl ? (
                    <img
                      src={hackathon.paymentQrUrl}
                      alt="Hackathon payment QR code"
                      className="mt-2 h-32 w-32 border-2 border-[hsl(222_47%_11%)] bg-[hsl(0_0%_100%)] object-contain p-1"
                    />
                  ) : null}
                </div>
              ) : (
                <p className="text-sm">
                  Form a team of {hackathon.minTeamSize}&ndash;
                  {hackathon.maxTeamSize} members and finalize registration in
                  the portal.
                </p>
              )}
            </div>

            {registrationOpen ? (
              <button
                type="button"
                onClick={() => {
                  onSelectTrack("");
                }}
                className="htt-btn htt-btn--secondary w-full text-sm"
              >
                Proceed to Registration
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <footer id="contact" className="htt-footer px-4 py-10 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <p className="htt-display text-3xl text-[hsl(48_96%_56%)]">
              IoT Club · School of Instrumentation
            </p>
            <p className="text-sm text-[hsl(220_15%_78%)]">
              {hackathon.venue}
            </p>
            {contact?.name ? (
              <p className="text-xs text-[hsl(220_15%_78%)]">
                Coordinator: {contact.name}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {contact?.phone ? (
              <a
                href={`tel:${contact.phone.replace(/\s+/g, "")}`}
                className="htt-btn htt-btn--secondary text-xs tabular-nums"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                {contact.phone}
              </a>
            ) : null}
            {contact?.email ? (
              <a
                href={`mailto:${contact.email}`}
                className="htt-btn htt-btn--secondary text-xs"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                {contact.email}
              </a>
            ) : null}
            {contact?.socialHandle && socialHref ? (
              <a
                href={socialHref}
                target="_blank"
                rel="noopener noreferrer"
                className="htt-btn htt-btn--primary text-xs"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                {contact.socialHandle}
              </a>
            ) : null}
          </div>
        </div>
      </footer>
    </>
  );
}
