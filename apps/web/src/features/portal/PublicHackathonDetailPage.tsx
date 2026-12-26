import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Calendar, ExternalLink, MapPin, Users } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";
import type { HackathonDetailResponse } from "../shared/query-types";
import { PublicPortalShell } from "./PublicPortalShell";

export function PublicHackathonDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const detailQuery = useQuery({
    queryKey: ["public-hackathon", id],
    queryFn: async () =>
      (await apiRequest<HackathonDetailResponse>(`/hackathons/${id ?? ""}`))
        .data,
    enabled: Boolean(id),
  });

  const data = detailQuery.data;

  return (
    <PublicPortalShell
      activeRoute="hackathons"
      eyebrow={
        data
          ? data.hackathon.status.replace(/_/g, " ").toUpperCase()
          : "HACKATHON"
      }
      title={data?.hackathon.title ?? "Hackathon Details"}
      subtitle={
        data
          ? `Team size ${data.hackathon.minTeamSize}-${data.hackathon.maxTeamSize} - Submission deadline ${formatDateTime(data.hackathon.submissionDeadline)}`
          : "Loading hackathon brief, judging rubric, and registered teams..."
      }
      heroTone="dark"
      heroAction={
        user ? (
          <Link to={`/dashboard/hackathons/${id ?? ""}`} className="brutal-btn">
            Open in Dashboard
          </Link>
        ) : data?.hackathon.status === "registration_open" &&
          new Date(data.hackathon.registrationClosesAt).getTime() >
            Date.now() ? (
          <Link to="/register-participant" className="brutal-btn">
            Create Participant Pass
          </Link>
        ) : undefined
      }
    >
      <Link to="/hackathons" className="brutal-back-link">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Hackathons
      </Link>

      {detailQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : detailQuery.isError || !data ? (
        <ErrorBanner
          message={
            detailQuery.error instanceof ApiClientError
              ? detailQuery.error.message
              : "Hackathon could not be loaded."
          }
          onRetry={() => {
            void detailQuery.refetch();
          }}
        />
      ) : (
        <div className="brutal-detail-layout">
          <div className="space-y-6">
            <article className="brutal-card brutal-card--white">
              <div className="brutal-card__badges">
                <span className="brutal-pill brutal-pill--yellow">
                  {data.hackathon.status.replace(/_/g, " ")}
                </span>
              </div>
              <h2 className="brutal-card__title">Overview</h2>
              <p className="brutal-card__desc whitespace-pre-line">
                {data.hackathon.description}
              </p>
              {data.hackathon.venue ? (
                <p className="mt-3 flex items-start gap-2 font-mono text-xs">
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{data.hackathon.venue}</span>
                </p>
              ) : null}
              {data.hackathon.tracks && data.hackathon.tracks.length > 0 ? (
                <div className="mt-4 space-y-2">
                  <p className="font-mono text-xs font-bold uppercase">Tracks</p>
                  <div className="brutal-card__badges">
                    {data.hackathon.tracks.map((track) => (
                      <span key={track} className="brutal-pill">
                        {track}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
              {data.hackathon.rulesUrl ? (
                <div className="mt-4">
                  <a
                    href={data.hackathon.rulesUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-xs font-bold underline"
                  >
                    Official Rules
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              ) : null}
            </article>

            {data.hackathon.problemStatements &&
            data.hackathon.problemStatements.length > 0 ? (
              <article className="brutal-card brutal-card--white">
                <h2 className="brutal-card__title">Problem Statements</h2>
                <div className="space-y-3">
                  {data.hackathon.problemStatements.map((ps, idx) => (
                    <div
                      key={idx}
                      className="border-2 border-dark bg-surface p-3"
                    >
                      <span className="brutal-pill brutal-pill--yellow">
                        {ps.track}
                      </span>
                      <p className="mt-2 font-mono text-sm font-bold">
                        {ps.title}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-sm">
                        {ps.description}
                      </p>
                    </div>
                  ))}
                </div>
              </article>
            ) : null}

            {data.hackathon.prizes &&
            (typeof data.hackathon.prizes === "string"
              ? data.hackathon.prizes.trim().length > 0
              : data.hackathon.prizes.length > 0) ? (
              <article className="brutal-card brutal-card--white">
                <h2 className="brutal-card__title">Prizes</h2>
                {typeof data.hackathon.prizes === "string" ? (
                  <p className="brutal-card__desc whitespace-pre-line">
                    {data.hackathon.prizes}
                  </p>
                ) : (
                  <ul className="space-y-1 font-mono text-xs">
                    {data.hackathon.prizes.map((p, idx) => (
                      <li key={idx}>
                        <strong>{p.place}:</strong> {p.reward}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ) : null}

            <article className="brutal-card">
              <h2 className="brutal-card__title">Judging Rubric</h2>
              <div className="space-y-2">
                {data.hackathon.rubric.map((crit) => (
                  <div
                    key={crit.key}
                    className="flex flex-wrap items-center justify-between gap-2 border-2 border-dark bg-surface px-3 py-2 font-mono text-xs"
                  >
                    <span className="font-bold">{crit.label}</span>
                    <span className="tabular-nums">
                      Max {crit.maxScore} pts (weight {crit.weight})
                    </span>
                  </div>
                ))}
              </div>
            </article>

            {data.submissions.length > 0 ? (
              <article className="brutal-card brutal-card--white">
                <h2 className="brutal-card__title">Project Submissions</h2>
                <div className="space-y-3">
                  {data.submissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="border-2 border-dark bg-surface p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="font-mono text-sm">
                          {sub.projectTitle}
                        </strong>
                        {sub.averageScore !== undefined &&
                        sub.averageScore !== null ? (
                          <span className="brutal-pill brutal-pill--yellow tabular-nums">
                            {sub.averageScore} / 100
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm">{sub.summary}</p>
                      <div className="mt-2 flex flex-wrap gap-3">
                        {sub.repositoryUrl ? (
                          <a
                            href={sub.repositoryUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs font-bold underline"
                          >
                            Repository
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </a>
                        ) : null}
                        {sub.demoUrl ? (
                          <a
                            href={sub.demoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs font-bold underline"
                          >
                            Demo
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </a>
                        ) : null}
                        {sub.pitchDeckUrl ? (
                          <a
                            href={sub.pitchDeckUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs font-bold underline"
                          >
                            Pitch Deck
                            <ExternalLink
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            ) : null}
          </div>

          <aside className="space-y-6">
            <div className="brutal-card">
              <h2 className="brutal-card__title">Schedule</h2>
              <div className="brutal-card__meta tabular-nums">
                <div className="brutal-card__meta-row">
                  <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Starts: {formatDateTime(data.hackathon.startsAt)}</span>
                </div>
                <div className="brutal-card__meta-row">
                  <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Ends: {formatDateTime(data.hackathon.endsAt)}</span>
                </div>
                <div className="brutal-card__meta-row">
                  <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Team size: {data.hackathon.minTeamSize}-
                    {data.hackathon.maxTeamSize}
                  </span>
                </div>
              </div>

              {user ? (
                <Link
                  to={`/dashboard/hackathons/${data.hackathon.id}`}
                  className="brutal-btn"
                >
                  Open in Dashboard
                </Link>
              ) : data.hackathon.status === "registration_open" &&
                new Date(data.hackathon.registrationClosesAt).getTime() >
                  Date.now() ? (
                <div className="space-y-2">
                  <Link
                    to="/register-participant"
                    className="brutal-btn w-full"
                  >
                    Join as Participant
                  </Link>
                  <Link
                    to="/login"
                    className="brutal-btn brutal-btn--secondary w-full"
                  >
                    Member / Participant Sign In
                  </Link>
                </div>
              ) : (
                <Link
                  to="/login"
                  className="brutal-btn brutal-btn--secondary w-full"
                >
                  Member / Participant Sign In
                </Link>
              )}
            </div>

            {data.hackathon.contactInfo &&
            (data.hackathon.contactInfo.name ||
              data.hackathon.contactInfo.email ||
              data.hackathon.contactInfo.phone ||
              data.hackathon.contactInfo.socialHandle) ? (
              <div className="brutal-card brutal-card--white">
                <h2 className="brutal-card__title">Organizer Contact</h2>
                <div className="space-y-1 font-mono text-xs">
                  {data.hackathon.contactInfo.name ? (
                    <p className="font-bold">
                      {data.hackathon.contactInfo.name}
                    </p>
                  ) : null}
                  {data.hackathon.contactInfo.email ? (
                    <p>{data.hackathon.contactInfo.email}</p>
                  ) : null}
                  {data.hackathon.contactInfo.phone ? (
                    <p className="tabular-nums">
                      {data.hackathon.contactInfo.phone}
                    </p>
                  ) : null}
                  {data.hackathon.contactInfo.socialHandle ? (
                    <p>{data.hackathon.contactInfo.socialHandle}</p>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="brutal-card brutal-card--white">
              <h2 className="brutal-card__title">
                Teams ({data.teams.length})
              </h2>
              {data.teams.length === 0 ? (
                <p className="font-mono text-xs">No teams formed yet.</p>
              ) : (
                <ul className="space-y-2">
                  {data.teams.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between border-2 border-dark px-3 py-2 font-mono text-xs"
                    >
                      <span className="font-bold">{t.name}</span>
                      <span className="tabular-nums">
                        {t.memberCount} members
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </PublicPortalShell>
  );
}
