import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getEligibilityDisplayLabel, type HackathonDto } from "@iot-club/shared";
import { Calendar, Layers, MapPin, Terminal } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { formatStatusLabel } from "../../lib/status-tone";
import { HackathonBannerMedia } from "../../components/media/MediaPlaceholders";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";
import { PublicPortalShell } from "./PublicPortalShell";

function getRegistrationHint(hack: HackathonDto): string {
  const now = Date.now();
  const opensAt = hack.registrationOpensAt
    ? new Date(hack.registrationOpensAt).getTime()
    : null;
  if (
    hack.status === "upcoming" ||
    (hack.status === "registration_open" && opensAt !== null && now < opensAt)
  ) {
    return hack.registrationOpensAt
      ? `Opens ${formatDateTime(hack.registrationOpensAt)}`
      : "Opens TBA";
  }
  if (
    hack.status === "registration_open" &&
    new Date(hack.registrationClosesAt).getTime() > now
  ) {
    return "Open";
  }
  return "Closed";
}

export function PublicHackathonsPage() {
  const { user } = useAuth();

  const hackathonsQuery = useQuery({
    queryKey: ["public-hackathons"],
    queryFn: async () => (await apiRequest<HackathonDto[]>("/hackathons")).data,
  });

  return (
    <PublicPortalShell
      activeRoute="hackathons"
      eyebrow="HACKATHONS & BUILD SPRINTS"
      title="Club Hackathons"
      subtitle="Team hardware sprints, prototype builds, and rubric-judged competitions open to club members and external participants."
      heroTone="dark"
      heroAction={
        user ? (
          <Link
            to={
              user.role === "participant"
                ? "/dashboard/participant"
                : "/dashboard/hackathons"
            }
            className="brutal-btn whitespace-nowrap shrink-0"
          >
            Open Hackathon Dashboard
          </Link>
        ) : (
          <Link
            to="/register-participant"
            className="brutal-btn whitespace-nowrap shrink-0"
          >
            Get Participant Pass
          </Link>
        )
      }
    >
      {hackathonsQuery.isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : hackathonsQuery.isError ? (
        <ErrorBanner
          message={
            hackathonsQuery.error instanceof ApiClientError
              ? hackathonsQuery.error.message
              : "Failed to load hackathons."
          }
          onRetry={() => {
            void hackathonsQuery.refetch();
          }}
        />
      ) : !hackathonsQuery.data || hackathonsQuery.data.length === 0 ? (
        <div className="portal-empty-box">
          <p className="portal-empty-box__title">No hackathons scheduled yet</p>
          <p className="portal-empty-box__desc">
            Upcoming hardware build sprints and hackathon rules will appear here
            when published.
          </p>
        </div>
      ) : (
        <div className="brutal-grid">
          {hackathonsQuery.data.map((hack) => (
            <article key={hack.id} className="brutal-card brutal-card--interactive h-full flex flex-col">
              <div className="space-y-3">
                <HackathonBannerMedia hackathon={hack} variant="portal" />

                <div className="brutal-card__badges">
                  <span className="brutal-pill brutal-pill--navy">
                    {formatStatusLabel(hack.status)}
                  </span>
                  <span className="brutal-pill brutal-pill--yellow">
                    <Terminal className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Hackathon
                  </span>
                  <span className="brutal-pill tabular-nums">
                    Team {hack.minTeamSize}&ndash;{hack.maxTeamSize}
                  </span>
                  <span className="brutal-pill tabular-nums">
                    {hack.requiresPayment && hack.feeAmount != null
                      ? `₹${hack.feeAmount}`
                      : "Free Entry"}
                    </span>
                  <span className="brutal-pill brutal-pill--yellow">
                    {getEligibilityDisplayLabel(hack)}
                  </span>
                </div>

                <h2 className="brutal-card__title">
                  <Link
                    to={
                      hack.slug
                        ? `/events/${hack.slug}`
                        : `/hackathons/${hack.id}`
                    }
                  >
                    {hack.title}
                  </Link>
                </h2>

                <p className="brutal-card__desc line-clamp-2">
                  {hack.description}
                </p>
              </div>

              <div className="mt-auto space-y-3 pt-2">
                <div className="brutal-card__meta tabular-nums">
                  <div className="brutal-card__meta-row justify-between gap-2">
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      <Calendar
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{formatDateTime(hack.startsAt)}</span>
                    </span>
                    <span className="whitespace-nowrap">
                      {getRegistrationHint(hack)}
                    </span>
                  </div>
                  {hack.venue ? (
                    <div className="brutal-card__meta-row">
                      <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{hack.venue}</span>
                    </div>
                  ) : null}
                  {hack.tracks && hack.tracks.length > 0 ? (
                    <div className="brutal-card__meta-row">
                      <Layers
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {hack.tracks.length} track
                        {hack.tracks.length === 1 ? "" : "s"}
                      </span>
                    </div>
                  ) : null}
                </div>

                <div className="brutal-card__actions">
                  {!user &&
                  hack.status === "registration_open" &&
                  new Date(hack.registrationClosesAt).getTime() > Date.now() ? (
                    <Link
                      to="/register-participant"
                      className="brutal-btn whitespace-nowrap shrink-0"
                    >
                      Join as Participant
                    </Link>
                  ) : null}
                  <Link
                    to={
                      hack.slug
                        ? `/events/${hack.slug}`
                        : `/dashboard/hackathons/${hack.id}`
                    }
                    className="brutal-btn brutal-btn--secondary whitespace-nowrap shrink-0"
                  >
                    More Details
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </PublicPortalShell>
  );
}
