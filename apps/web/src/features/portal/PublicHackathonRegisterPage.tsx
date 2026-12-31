import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { getEligibilityDisplayLabel } from "@iot-club/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  MapPin,
  ShieldAlert,
  Users,
} from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";
import { MembersOnlyNotice } from "../../components/ui/MembersOnlyNotice";
import type { HackathonDetailResponse } from "../shared/query-types";
import { HackathonMyTeamCard } from "../hackathons/components/HackathonMyTeamCard";
import { PublicPortalShell } from "./PublicPortalShell";
import { HackathonRegistrationForm } from "./HackathonRegistrationForm";

export function PublicHackathonRegisterPage() {
  const { slug, id } = useParams<{ slug?: string; id?: string }>();
  const { user, isBootstrapping } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: ["public-hackathon-register", slug ?? id],
    queryFn: async () => {
      const endpoint = slug
        ? `/hackathons/slug/${encodeURIComponent(slug)}`
        : `/hackathons/${encodeURIComponent(id ?? "")}`;
      return (await apiRequest<HackathonDetailResponse>(endpoint)).data;
    },
    enabled: Boolean(slug || id),
    retry: false,
  });

  if (slug && detailQuery.isError) {
    return <Navigate to={`/events/${encodeURIComponent(slug)}`} replace />;
  }

  const data = detailQuery.data;
  const hackathon = data?.hackathon;
  const currentRegisterPath = hackathon
    ? `/events/${encodeURIComponent(hackathon.slug)}/register`
    : slug
      ? `/events/${encodeURIComponent(slug)}/register`
      : `/hackathons/${encodeURIComponent(id ?? "")}/register`;

  const isCoreOrAdmin = user?.role === "core" || user?.role === "admin";
  const myTeam =
    user && data
      ? data.teams.find(
          (t) =>
            t.createdBy === user.id ||
            t.members.some(
              (m) => m.userId === user.id && m.status === "active",
            ),
        )
      : undefined;

  const isUpcoming = hackathon?.status === "upcoming";
  const isPastDeadline = Boolean(
    hackathon &&
      Date.now() > new Date(hackathon.registrationClosesAt).getTime(),
  );
  const isRegistrationOpen = Boolean(
    hackathon && hackathon.status === "registration_open" && !isPastDeadline,
  );
  const eventPath = hackathon
    ? `/events/${encodeURIComponent(hackathon.slug)}`
    : slug
      ? `/events/${encodeURIComponent(slug)}`
      : "/events";

  const isTeamLocked = Boolean(
    myTeam && (!isRegistrationOpen || myTeam.paymentStatus === "confirmed"),
  );

  return (
    <PublicPortalShell
      activeRoute="events"
      eyebrow="TEAM REGISTRATION"
      title={hackathon?.title ?? "Hackathon Registration"}
      subtitle={
        myTeam && !isTeamLocked
          ? "Update your team details, roster, or payment proof before registration closes."
          : "Complete your team details and register your squad."
      }
      heroTone="dark"
    >
      <Link to={eventPath} className="brutal-back-link">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Event
      </Link>

      {isBootstrapping || detailQuery.isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : detailQuery.isError || !hackathon ? (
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
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <aside className="space-y-4 lg:sticky lg:top-28">
            {hackathon.banner?.url ? (
              <img
                src={hackathon.banner.url}
                alt={hackathon.banner.alt ?? hackathon.title}
                className="aspect-video w-full rounded border-2 border-dark object-cover"
              />
            ) : null}

            <div className="brutal-card brutal-card--white space-y-3">
              <h2 className="brutal-card__title">Event Brief</h2>
              <div className="space-y-2 font-mono text-xs text-ink-secondary">
                <div className="flex items-start gap-2">
                  <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="whitespace-nowrap tabular-nums">
                      Starts: {formatDateTime(hackathon.startsAt)}
                    </p>
                    <p className="whitespace-nowrap tabular-nums">
                      Closes: {formatDateTime(hackathon.registrationClosesAt)}
                    </p>
                  </div>
                </div>
                {hackathon.venue ? (
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{hackathon.venue}</span>
                  </div>
                ) : null}
                <div className="flex items-start gap-2">
                  <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    {getEligibilityDisplayLabel(hackathon)} · Team Size{" "}
                    {hackathon.minTeamSize}–{hackathon.maxTeamSize} ·{" "}
                    {hackathon.requiresPayment && hackathon.feeAmount
                      ? `₹${hackathon.feeAmount}`
                      : "Free Entry"}
                  </span>
                </div>
              </div>

              {hackathon.contactInfo &&
              (hackathon.contactInfo.name ||
                hackathon.contactInfo.email ||
                hackathon.contactInfo.phone) ? (
                <div className="border-t border-line pt-2 font-mono text-xs text-ink-secondary">
                  <p className="font-bold text-ink-primary">Organizer</p>
                  {hackathon.contactInfo.name ? (
                    <p>{hackathon.contactInfo.name}</p>
                  ) : null}
                  {hackathon.contactInfo.email ? (
                    <p>{hackathon.contactInfo.email}</p>
                  ) : null}
                  {hackathon.contactInfo.phone ? (
                    <p className="tabular-nums">{hackathon.contactInfo.phone}</p>
                  ) : null}
                </div>
              ) : null}

              {hackathon.rulesUrl ? (
                <div className="border-t border-line pt-2 text-xs">
                  <a
                    href={hackathon.rulesUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono font-bold text-accent-text underline"
                  >
                    Official Rules
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              ) : null}
            </div>
          </aside>

          <div>
            {!user ? (
              <article className="brutal-card brutal-card--white space-y-4">
                <h2 className="brutal-card__title">
                  Sign in to register your team
                </h2>
                <p className="brutal-card__desc">
                  Only the team leader needs an account.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link
                    to={`/auth?redirect=${encodeURIComponent(currentRegisterPath)}`}
                    className="brutal-btn"
                  >
                    Sign In
                  </Link>
                  <Link
                    to={`/register-participant?redirect=${encodeURIComponent(currentRegisterPath)}`}
                    className="brutal-btn brutal-btn--secondary"
                  >
                    Participant Sign Up
                  </Link>
                </div>
              </article>
            ) : isCoreOrAdmin ? (
              <article className="brutal-card brutal-card--white space-y-4">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="space-y-1">
                    <h2 className="brutal-card__title">Organizer Account</h2>
                    <p className="brutal-card__desc">
                      Admin and core staff manage hackathons and cannot register
                      as participants.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link
                    to={`/dashboard/hackathons/${hackathon.id}`}
                    className="brutal-btn"
                  >
                    Manage in Dashboard
                  </Link>
                  <Link
                    to={eventPath}
                    className="brutal-btn brutal-btn--secondary"
                  >
                    Back to Event
                  </Link>
                </div>
              </article>
            ) : myTeam && isTeamLocked ? (
              <div className="space-y-4">
                <HackathonMyTeamCard
                  team={myTeam}
                  requiresPayment={hackathon.requiresPayment}
                  postRegistrationMessage={hackathon.postRegistrationMessage}
                  rulesUrl={hackathon.rulesUrl}
                  isRegistrationLocked={!isRegistrationOpen}
                  showDashboardCta={false}
                  variant="portal"
                />
                <div className="flex flex-wrap gap-3">
                  <Link
                    to={eventPath}
                    className="brutal-btn brutal-btn--secondary whitespace-nowrap shrink-0"
                  >
                    Back to Event
                  </Link>
                  <Link
                    to={`/dashboard/hackathons/${hackathon.id}`}
                    className="brutal-btn whitespace-nowrap shrink-0"
                  >
                    Open in Dashboard
                  </Link>
                </div>
              </div>
            ) : !isRegistrationOpen ? (
              <article className="brutal-card brutal-card--white space-y-4">
                <h2 className="brutal-card__title">
                  {isUpcoming
                    ? "Registration Not Open Yet"
                    : "Registration Closed"}
                </h2>
                <p className="brutal-card__desc tabular-nums">
                  {isUpcoming
                    ? `Registration opens on ${formatDateTime(hackathon.registrationOpensAt)}.`
                    : "Team registration for this hackathon is currently closed."}
                </p>
                <Link
                  to={eventPath}
                  className="brutal-btn brutal-btn--secondary"
                >
                  Back to Event
                </Link>
              </article>
            ) : hackathon.eligibility === "members_only" &&
              user.role !== "member" ? (
              <MembersOnlyNotice
                redirectTo={
                  slug
                    ? `/events/${slug}/register`
                    : `/hackathons/${hackathon.id}/register`
                }
              />
            ) : (
              <HackathonRegistrationForm
                hackathon={hackathon}
                profileUser={user}
                existingTeam={myTeam}
                onSuccess={() => {
                  void queryClient.invalidateQueries({
                    queryKey: ["public-hackathon"],
                  });
                  void queryClient.invalidateQueries({
                    queryKey: ["public-hackathon-slug-fallback"],
                  });
                  void queryClient.invalidateQueries({
                    queryKey: ["public-hackathon-register"],
                  });
                  void queryClient.invalidateQueries({
                    queryKey: ["hackathons"],
                  });
                  void navigate(eventPath, { replace: true });
                }}
              />
            )}
          </div>
        </div>
      )}
    </PublicPortalShell>
  );
}
