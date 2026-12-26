import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { HackathonDto } from "@iot-club/shared";
import { Calendar, MapPin, Terminal, Users } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";
import { PublicPortalShell } from "./PublicPortalShell";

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
            className="brutal-btn"
          >
            Open Hackathon Dashboard
          </Link>
        ) : (
          <Link to="/register-participant" className="brutal-btn">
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
            <article key={hack.id} className="brutal-card">
              <div className="space-y-3">
                <div className="brutal-card__badges">
                  <span className="brutal-pill brutal-pill--yellow">
                    {hack.status.replace(/_/g, " ")}
                  </span>
                  <span className="brutal-pill">
                    <Terminal className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Hackathon
                  </span>
                </div>

                <h2 className="brutal-card__title">
                  <Link to={`/hackathons/${hack.id}`}>{hack.title}</Link>
                </h2>

                <p className="brutal-card__desc line-clamp-3">
                  {hack.description}
                </p>
              </div>

              <div className="space-y-3">
                <div className="brutal-card__meta tabular-nums">
                  <div className="brutal-card__meta-row">
                    <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Starts {formatDateTime(hack.startsAt)}</span>
                  </div>
                  <div className="brutal-card__meta-row">
                    <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Team size: {hack.minTeamSize}-{hack.maxTeamSize} members
                    </span>
                  </div>
                  {hack.venue ? (
                    <div className="brutal-card__meta-row">
                      <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{hack.venue}</span>
                    </div>
                  ) : null}
                </div>

                <div className="brutal-card__actions">
                  <Link
                    to={
                      hack.slug
                        ? `/events/${hack.slug}`
                        : `/dashboard/hackathons/${hack.id}`
                    }
                    className="brutal-btn"
                  >
                    More Details
                  </Link>
                  {!user &&
                  hack.status === "registration_open" &&
                  new Date(hack.registrationClosesAt).getTime() > Date.now() ? (
                    <Link
                      to="/register-participant"
                      className="brutal-btn brutal-btn--secondary"
                    >
                      Join as Participant
                    </Link>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </PublicPortalShell>
  );
}
