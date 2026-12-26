import type { HackathonDto, HackathonPrizeItemDto } from "@iot-club/shared";
import { Award, ExternalLink, Mail, Phone, Tag } from "lucide-react";
import { Card } from "../../../components/ui/Primitives";

function renderPrizes(prizes: string | HackathonPrizeItemDto[]) {
  if (typeof prizes === "string") {
    return (
      <p className="whitespace-pre-line text-sm text-ink-secondary">
        {prizes}
      </p>
    );
  }
  return (
    <ul className="space-y-1.5 text-sm text-ink-secondary">
      {prizes.map((p, idx) => (
        <li key={idx} className="flex items-center justify-between gap-2">
          <span className="font-medium text-ink-primary">{p.place}</span>
          <span>{p.reward}</span>
        </li>
      ))}
    </ul>
  );
}

export function HackathonDetailsSections({
  hackathon,
}: {
  hackathon: HackathonDto;
}) {
  const hasTracks = Boolean(hackathon.tracks && hackathon.tracks.length > 0);
  const hasSchedule = Boolean(
    hackathon.schedule && hackathon.schedule.length > 0,
  );
  const hasProblems = Boolean(
    hackathon.problemStatements && hackathon.problemStatements.length > 0,
  );
  const hasPrizes = Boolean(
    hackathon.prizes &&
      (typeof hackathon.prizes === "string"
        ? hackathon.prizes.trim().length > 0
        : hackathon.prizes.length > 0),
  );
  const hasContact = Boolean(
    hackathon.contactInfo &&
      (hackathon.contactInfo.name ||
        hackathon.contactInfo.email ||
        hackathon.contactInfo.phone ||
        hackathon.contactInfo.socialHandle),
  );
  const hasPayment = hackathon.requiresPayment;

  if (
    !hasTracks &&
    !hasSchedule &&
    !hasProblems &&
    !hasPrizes &&
    !hackathon.rulesUrl &&
    !hasContact &&
    !hasPayment &&
    !hackathon.submissionRequirements
  ) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {hasTracks ? (
        <Card className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <Tag className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            Tracks
          </h2>
          <div className="flex flex-wrap gap-2">
            {(hackathon.tracks ?? []).map((track) => (
              <span
                key={track}
                className="rounded-md border border-line bg-subtle px-2.5 py-1 text-xs font-medium text-ink-primary"
              >
                {track}
              </span>
            ))}
          </div>
        </Card>
      ) : null}

      {hasPrizes ? (
        <Card className="space-y-2">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <Award className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            Prizes
          </h2>
          {hackathon.prizes ? renderPrizes(hackathon.prizes) : null}
        </Card>
      ) : null}

      {hasSchedule ? (
        <Card className="space-y-3 lg:col-span-2">
          <h2 className="text-sm font-semibold text-ink-primary">Schedule</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {(hackathon.schedule ?? []).map((slot, idx) => (
              <div
                key={`${slot.time}-${idx}`}
                className="rounded-md border border-line bg-subtle p-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-accent-text tabular-nums">
                  {slot.time}
                </p>
                <p className="mt-0.5 font-semibold text-ink-primary">
                  {slot.title}
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-ink-secondary">
                  {slot.detail}
                </p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {hasProblems ? (
        <Card className="space-y-3 lg:col-span-2">
          <h2 className="text-sm font-semibold text-ink-primary">
            Problem Statements
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(hackathon.problemStatements ?? []).map((ps, idx) => (
              <div
                key={idx}
                className="rounded-md border border-line bg-subtle p-3"
              >
                <span className="text-xs font-medium uppercase tracking-wide text-accent-text">
                  {ps.track}
                </span>
                <p className="mt-0.5 font-semibold text-ink-primary">
                  {ps.title}
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-ink-secondary">
                  {ps.description}
                </p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {hackathon.rulesUrl || hackathon.submissionRequirements ? (
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold text-ink-primary">
            Rules &amp; Submission Requirements
          </h2>
          {hackathon.submissionRequirements ? (
            <ul className="space-y-1 text-xs text-ink-secondary">
              <li>
                Repository URL:{" "}
                <strong className="text-ink-primary">
                  {hackathon.submissionRequirements.requireRepoUrl
                    ? "Required"
                    : "Optional"}
                </strong>
              </li>
              <li>
                Demo URL:{" "}
                <strong className="text-ink-primary">
                  {hackathon.submissionRequirements.requireDemoUrl
                    ? "Required"
                    : "Optional"}
                </strong>
              </li>
              <li>
                Pitch Deck URL:{" "}
                <strong className="text-ink-primary">
                  {hackathon.submissionRequirements.requirePitchDeckUrl
                    ? "Required"
                    : "Optional"}
                </strong>
              </li>
            </ul>
          ) : null}
          {hackathon.rulesUrl ? (
            <a
              href={hackathon.rulesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-text hover:underline"
            >
              Read Official Rules
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </Card>
      ) : null}

      {hasContact ? (
        <Card className="space-y-2">
          <h2 className="text-sm font-semibold text-ink-primary">
            Organizer Contact
          </h2>
          <div className="space-y-1 text-sm text-ink-secondary">
            {hackathon.contactInfo?.name ? (
              <p className="font-medium text-ink-primary">
                {hackathon.contactInfo.name}
              </p>
            ) : null}
            {hackathon.contactInfo?.email ? (
              <p className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                {hackathon.contactInfo.email}
              </p>
            ) : null}
            {hackathon.contactInfo?.phone ? (
              <p className="flex items-center gap-1.5 tabular-nums">
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                {hackathon.contactInfo.phone}
              </p>
            ) : null}
            {hackathon.contactInfo?.socialHandle ? (
              <p>{hackathon.contactInfo.socialHandle}</p>
            ) : null}
          </div>
        </Card>
      ) : null}

      {hasPayment ? (
        <Card className="space-y-2">
          <h2 className="text-sm font-semibold text-ink-primary">
            Registration Fee Details
          </h2>
          <div className="space-y-1 text-sm text-ink-secondary">
            {hackathon.feeAmount != null ? (
              <p className="tabular-nums">
                Fee:{" "}
                <strong className="text-ink-primary">
                  INR {hackathon.feeAmount.toFixed(2)}
                </strong>
              </p>
            ) : null}
            {hackathon.upiId ? <p>UPI ID: {hackathon.upiId}</p> : null}
            {hackathon.bankingName ? (
              <p>Banking Name: {hackathon.bankingName}</p>
            ) : null}
            {hackathon.paymentInstructions ? (
              <p className="whitespace-pre-line text-xs">
                {hackathon.paymentInstructions}
              </p>
            ) : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
