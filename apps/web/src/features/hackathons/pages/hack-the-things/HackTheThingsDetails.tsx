import { useState } from "react";
import {
  getEligibilityDisplayLabel,
  type HackathonDto,
} from "@iot-club/shared";
import {
  CheckCircle2,
  ExternalLink,
  Minus,
  Plus,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import {
  normalizePrizeItems,
  PRIZE_ICON_MAP,
} from "../../../../lib/structured-text";

export function HackTheThingsDetails({
  hackathon,
}: {
  hackathon: HackathonDto;
}) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const faqs = hackathon.faqs ?? [];
  const prizeItems = normalizePrizeItems(hackathon.prizes);
  const hasPrizes = prizeItems.length > 0;
  const faqMidpoint = Math.ceil(faqs.length / 2);
  const leftFaqs = faqs.slice(0, faqMidpoint);
  const rightFaqs = faqs.slice(faqMidpoint);
  const totalWeight = hackathon.rubric.reduce(
    (sum, item) => sum + item.weight,
    0,
  );

  const renderFaqItem = (faq: (typeof faqs)[number], idx: number) => {
    const isOpen = openFaqIndex === idx;
    return (
      <div key={`${faq.question}-${idx}`} className="py-2.5">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => {
            setOpenFaqIndex(isOpen ? null : idx);
          }}
          className="htt-faq__trigger flex w-full items-center justify-between gap-3 px-2 py-1.5 text-left text-sm font-bold sm:text-base"
        >
          <span>{faq.question}</span>
          <span className="htt-faq__toggle inline-flex h-6 w-6 shrink-0 items-center justify-center">
            {isOpen ? (
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
        </button>
        {isOpen ? (
          <p className="htt-card__muted mt-2 whitespace-pre-line px-2 text-sm leading-relaxed">
            {faq.answer}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <section
      id="rules-faq"
      className="htt-navy-section px-4 pt-6 pb-16 sm:px-6 sm:pt-8 sm:pb-24"
    >
      <div className="mx-auto max-w-6xl">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-stretch">
          <article
            className={`htt-card htt-card--static flex flex-col justify-between gap-4 p-4 sm:p-5${
              hasPrizes ? "" : " md:col-span-2"
            }`}
          >
            <div className="space-y-5">
              <div className="flex items-center gap-2.5">
                <ShieldCheck
                  className="htt-card__title h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <h2 className="htt-display htt-card__title text-2xl font-extrabold uppercase sm:text-3xl">
                  Rules &amp; Submission Requirements
                </h2>
              </div>

              <ul className="htt-card__muted space-y-2.5 text-sm">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="htt-card__title mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="htt-card__title">Team Size:</strong>{" "}
                    {hackathon.minTeamSize}&ndash;{hackathon.maxTeamSize}{" "}
                    members per team.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="htt-card__title mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="htt-card__title">Eligibility:</strong>{" "}
                    {getEligibilityDisplayLabel(hackathon)}
                    {hackathon.eligibilityNote?.trim()
                      ? ` — ${hackathon.eligibilityNote.trim().replace(/[.,;:!?]+$/, "")}`
                      : ""}
                  </span>
                </li>
                {hackathon.submissionRequirements ? (
                  <>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="htt-card__title mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="htt-card__title">
                          Repository URL:
                        </strong>{" "}
                        {hackathon.submissionRequirements.requireRepoUrl
                          ? "Required"
                          : "Optional"}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="htt-card__title mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="htt-card__title">Demo URL:</strong>{" "}
                        {hackathon.submissionRequirements.requireDemoUrl
                          ? "Required"
                          : "Optional"}
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="htt-card__title mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="htt-card__title">
                          Pitch Deck URL:
                        </strong>{" "}
                        {hackathon.submissionRequirements.requirePitchDeckUrl
                          ? "Required"
                          : "Optional"}
                      </span>
                    </li>
                  </>
                ) : null}
              </ul>

              {hackathon.rubric.length > 0 ? (
                <div className="htt-card__divider space-y-2.5 pt-4">
                  <p className="htt-mono htt-card__title text-xs font-bold uppercase tracking-wider">
                    Judging Rubric
                  </p>
                  <ul className="htt-card__muted space-y-1.5 text-sm">
                    {hackathon.rubric.map((criterion) => {
                      const pct =
                        totalWeight > 0
                          ? Math.round((criterion.weight / totalWeight) * 100)
                          : criterion.weight;
                      return (
                        <li
                          key={criterion.key}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="htt-card__title font-semibold">
                            {criterion.label}
                          </span>
                          <span className="htt-mono htt-card__muted text-xs font-bold tabular-nums">
                            {pct}% (Max {criterion.maxScore})
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </div>

            {hackathon.rulesUrl ? (
              <div className="pt-2">
                <a
                  href={hackathon.rulesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="htt-btn htt-btn--secondary text-xs"
                >
                  Read Official Rules
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : null}
          </article>

          {hasPrizes ? (
            <article className="htt-card htt-card--static flex flex-col gap-4 p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <Trophy
                  className="htt-card__title h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <h2 className="htt-display htt-card__title text-2xl font-extrabold uppercase sm:text-3xl">
                  Prizes &amp; Perks
                </h2>
              </div>

              <ul className="htt-faq__list">
                {prizeItems.map((item, idx) => {
                  const Icon = PRIZE_ICON_MAP[item.iconKey];
                  return (
                    <li
                      key={`${item.title}-${idx}`}
                      className="flex items-start gap-3 py-3 first:pt-1 last:pb-1"
                    >
                      <span className="htt-faq__toggle inline-flex h-8 w-8 shrink-0 items-center justify-center">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="htt-card__title text-sm font-bold">
                          {item.title}
                        </p>
                        {item.description ? (
                          <p className="htt-card__muted mt-0.5 text-sm leading-snug">
                            {item.description}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </article>
          ) : null}
        </div>

        <article className="htt-card htt-card--static mt-6 flex flex-col gap-4 p-4 sm:p-5">
          <h2 className="htt-display htt-card__title text-2xl font-extrabold uppercase sm:text-3xl">
            Frequently Asked Questions
          </h2>

          {faqs.length === 0 ? (
            <p className="htt-card__muted text-sm">
              No FAQs added yet. Reach out to the organizers if you have any
              questions.
            </p>
          ) : (
            <div className="grid grid-cols-1 items-start md:grid-cols-2 md:gap-x-10">
              <div className="htt-faq__list">
                {leftFaqs.map((faq, idx) => renderFaqItem(faq, idx))}
              </div>
              {rightFaqs.length > 0 ? (
                <div className="htt-faq__list border-t-2 border-[var(--htt-card-border-subtle)] md:border-t-0">
                  {rightFaqs.map((faq, idx) =>
                    renderFaqItem(faq, faqMidpoint + idx),
                  )}
                </div>
              ) : null}
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
