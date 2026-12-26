import type { EventDto } from "@iot-club/shared";
import {
  Award,
  Clock,
  Cpu,
  ExternalLink,
  HelpCircle,
  Mail,
  MapPinned,
  MessageSquare,
  Phone,
  Users,
} from "lucide-react";

export function EventExtendedDetailsSections({
  event,
}: {
  event: EventDto;
}) {
  const hasContactInfo = Boolean(
    event.contactInfo &&
      (event.contactInfo.name ||
        event.contactInfo.email ||
        event.contactInfo.phone ||
        event.contactInfo.socialHandle),
  );
  const hasAgenda = Boolean(event.agenda && event.agenda.length > 0);
  const hasFaqs = Boolean(event.faqs && event.faqs.length > 0);
  const hasTags = Boolean(event.tags && event.tags.length > 0);
  const hasMentors = Boolean(event.mentors && event.mentors.length > 0);
  const hasSponsors = Boolean(event.sponsors && event.sponsors.length > 0);
  const hasProblemStatements = Boolean(
    event.problemStatements && event.problemStatements.length > 0,
  );
  const hasSubmissionReqs = Boolean(
    event.submissionRequirements &&
      (event.submissionRequirements.requireRepoUrl ||
        event.submissionRequirements.requireDemoUrl ||
        event.submissionRequirements.requirePitchDeckUrl),
  );

  const hasAnySection =
    hasTags ||
    hasContactInfo ||
    Boolean(event.venueMapUrl) ||
    Boolean(event.communityGroupUrl) ||
    Boolean(event.feedbackFormUrl) ||
    Boolean(event.hardwareProvided) ||
    Boolean(event.certificateAvailable && event.certificateCriteria) ||
    hasAgenda ||
    hasFaqs ||
    hasMentors ||
    hasSponsors ||
    hasProblemStatements ||
    hasSubmissionReqs;

  if (!hasAnySection) {
    return null;
  }

  return (
    <div className="space-y-5 pt-2">
      {hasTags ? (
        <div className="flex flex-wrap gap-1.5" aria-label="Event tags">
          {(event.tags ?? []).map((tag) => (
            <span
              key={tag}
              className="rounded-md border border-line bg-subtle px-2 py-0.5 text-xs font-medium text-ink-secondary"
            >
              #{tag}
            </span>
          ))}
        </div>
      ) : null}

      {event.venueMapUrl || event.communityGroupUrl || event.feedbackFormUrl ? (
        <div className="flex flex-wrap gap-2">
          {event.venueMapUrl ? (
            <a
              href={event.venueMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line bg-subtle px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-hover"
            >
              <MapPinned className="h-3.5 w-3.5" aria-hidden="true" />
              Venue Map
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          ) : null}
          {event.communityGroupUrl ? (
            <a
              href={event.communityGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line bg-subtle px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-hover"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Community Group
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          ) : null}
          {event.feedbackFormUrl ? (
            <a
              href={event.feedbackFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line bg-subtle px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-hover"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Submit Feedback
            </a>
          ) : null}
        </div>
      ) : null}

      {event.hardwareProvided ? (
        <section className="rounded-md border border-line bg-subtle p-3">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-secondary">
            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
            Hardware Provided
          </h3>
          <p className="mt-1 whitespace-pre-line text-sm text-ink-primary">
            {event.hardwareProvided}
          </p>
        </section>
      ) : null}

      {event.certificateAvailable && event.certificateCriteria ? (
        <section className="rounded-md border border-line bg-subtle p-3">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-secondary">
            <Award className="h-3.5 w-3.5" aria-hidden="true" />
            Certificate Criteria
          </h3>
          <p className="mt-1 whitespace-pre-line text-sm text-ink-primary">
            {event.certificateCriteria}
          </p>
        </section>
      ) : null}

      {hasAgenda ? (
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <Clock className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            Agenda
          </h3>
          <ul className="divide-y divide-line rounded-md border border-line bg-surface">
            {(event.agenda ?? []).map((item, idx) => (
              <li
                key={`${item.time}-${idx}`}
                className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-ink-primary">
                    {item.title}
                  </p>
                  {item.speaker ? (
                    <p className="text-xs text-ink-secondary">{item.speaker}</p>
                  ) : null}
                </div>
                <span className="font-mono text-xs text-ink-secondary tabular-nums">
                  {item.time}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {hasProblemStatements ? (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-ink-primary">
            Problem Statements
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {(event.problemStatements ?? []).map((stmt, idx) => (
              <div
                key={`${stmt.track}-${idx}`}
                className="space-y-1.5 rounded-md border border-line bg-subtle p-3"
              >
                <span className="inline-block rounded border border-line bg-surface px-2 py-0.5 text-xs font-medium text-ink-secondary">
                  {stmt.track}
                </span>
                <p className="text-sm font-semibold text-ink-primary">
                  {stmt.title}
                </p>
                <p className="whitespace-pre-line text-xs text-ink-secondary">
                  {stmt.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {hasSubmissionReqs ? (
        <section className="rounded-md border border-line bg-subtle p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
            Submission Requirements
          </h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-ink-primary">
            {event.submissionRequirements?.requireRepoUrl ? (
              <li>Source Code Repository URL required</li>
            ) : null}
            {event.submissionRequirements?.requireDemoUrl ? (
              <li>Live Demo / Video URL required</li>
            ) : null}
            {event.submissionRequirements?.requirePitchDeckUrl ? (
              <li>Pitch Deck URL required</li>
            ) : null}
          </ul>
        </section>
      ) : null}

      {hasMentors ? (
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <Users className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            Mentors
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(event.mentors ?? []).map((mentor, idx) => (
              <div
                key={`${mentor.name}-${idx}`}
                className="rounded-md border border-line bg-subtle p-3"
              >
                <p className="text-sm font-medium text-ink-primary">
                  {mentor.name}
                </p>
                {mentor.role || mentor.org ? (
                  <p className="text-xs text-ink-secondary">
                    {[mentor.role, mentor.org].filter(Boolean).join(" • ")}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {hasSponsors ? (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-ink-primary">Sponsors</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(event.sponsors ?? []).map((sponsor, idx) => {
              const cardContent = (
                <div className="flex flex-col items-center gap-2 rounded-md border border-line bg-surface p-3 text-center">
                  <img
                    src={sponsor.logoUrl}
                    alt={`${sponsor.name} logo`}
                    loading="lazy"
                    className="h-10 w-auto object-contain"
                  />
                  <span className="text-xs font-medium text-ink-primary">
                    {sponsor.name}
                  </span>
                </div>
              );
              return sponsor.websiteUrl ? (
                <a
                  key={`${sponsor.name}-${idx}`}
                  href={sponsor.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-opacity hover:opacity-80"
                >
                  {cardContent}
                </a>
              ) : (
                <div key={`${sponsor.name}-${idx}`}>{cardContent}</div>
              );
            })}
          </div>
        </section>
      ) : null}

      {hasFaqs ? (
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
            <HelpCircle
              className="h-4 w-4 text-ink-secondary"
              aria-hidden="true"
            />
            Frequently Asked Questions
          </h3>
          <div className="space-y-2">
            {(event.faqs ?? []).map((faq, idx) => (
              <details
                key={`faq-view-${idx}`}
                className="rounded-md border border-line bg-subtle p-3"
              >
                <summary className="cursor-pointer text-sm font-medium text-ink-primary">
                  {faq.question}
                </summary>
                <p className="mt-2 whitespace-pre-line text-xs text-ink-secondary">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      ) : null}

      {hasContactInfo ? (
        <section className="space-y-1.5 rounded-md border border-line bg-subtle p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
            Organizer Contact
          </h3>
          <div className="space-y-1 text-xs text-ink-primary">
            {event.contactInfo?.name ? <p>{event.contactInfo.name}</p> : null}
            {event.contactInfo?.email ? (
              <p className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                <span>{event.contactInfo.email}</span>
              </p>
            ) : null}
            {event.contactInfo?.phone ? (
              <p className="flex items-center gap-1.5 tabular-nums">
                <Phone className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                <span>{event.contactInfo.phone}</span>
              </p>
            ) : null}
            {event.contactInfo?.socialHandle ? (
              <p className="text-ink-secondary">
                {event.contactInfo.socialHandle}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
