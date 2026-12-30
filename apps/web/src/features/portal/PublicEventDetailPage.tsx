import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getEligibilityDisplayLabel,
  hasSpecificEligibility,
  OBJECT_ID_REGEX,
  type EventDto,
  type EventRegistrationDto,
} from "@iot-club/shared";
import type { HackathonDetailResponse } from "../shared/query-types";
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Users,
} from "lucide-react";
import {
  apiRequest,
  toApiErrorState,
} from "../../lib/api-client";
import { formatDateTime } from "../../lib/format-date";
import { useAuth } from "../../lib/auth-store";
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";
import { RegisteredStatusButton } from "../../components/ui/RegisteredStatusButton";
import { MembersOnlyNotice } from "../../components/ui/MembersOnlyNotice";
import { EventBannerMedia } from "../../components/media/MediaPlaceholders";
import { PublicPortalShell } from "./PublicPortalShell";
import { PublicHackathonDetailPage } from "./PublicHackathonDetailPage";
import {
  PublicEventPaymentInfo,
  RegistrationPaymentStatusCard,
} from "./PublicEventPaymentSection";
import { PublicEventRegistrationForm } from "./PublicEventRegistrationForm";
import { EventExtendedDetailsSections } from "../events/components/EventExtendedDetailsSections";

export function PublicEventDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [eligibilityConfirmed, setEligibilityConfirmed] = useState(false);

  const isObjectId = slug ? OBJECT_ID_REGEX.test(slug) : false;

  const eventQuery = useQuery({
    queryKey: ["public-event", slug],
    queryFn: async () => {
      const endpoint = isObjectId
        ? `/events/${slug ?? ""}`
        : `/events/slug/${encodeURIComponent(slug ?? "")}`;
      const res = await apiRequest<EventDto>(endpoint);
      return res.data;
    },
    enabled: Boolean(slug),
  });

  const hackathonFallbackQuery = useQuery({
    queryKey: ["public-hackathon-slug-fallback", slug],
    queryFn: async () =>
      (
        await apiRequest<HackathonDetailResponse>(
          `/hackathons/slug/${encodeURIComponent(slug ?? "")}`,
        )
      ).data,
    enabled: Boolean(slug) && !isObjectId && eventQuery.isError,
    retry: false,
  });

  const event = eventQuery.data;
  useEffect(() => {
    setEligibilityConfirmed(false);
  }, [event?.id]);

  const needsEligibilityConfirm = event ? hasSpecificEligibility(event) : false;
  const isMembersOnlyBlocked = Boolean(
    event && event.eligibility === "members_only" && user?.role !== "member",
  );

  const myRegsQuery = useQuery({
    queryKey: ["registrations", "me"],
    queryFn: async () => {
      const res = await apiRequest<EventRegistrationDto[]>("/registrations/me");
      return res.data;
    },
    enabled: Boolean(user) && user?.role !== "admin" && user?.role !== "core",
  });

  const activeRegistration = (myRegsQuery.data ?? []).find(
    (r) =>
      event !== undefined &&
      r.eventId === event.id &&
      (r.status === "confirmed" || r.status === "waitlisted"),
  );

  if (!isObjectId && eventQuery.isError && hackathonFallbackQuery.data) {
    return (
      <PublicHackathonDetailPage preloadedData={hackathonFallbackQuery.data} />
    );
  }

  const isLoading =
    eventQuery.isLoading ||
    (!isObjectId && eventQuery.isError && hackathonFallbackQuery.isLoading);

  const loadError =
    eventQuery.isError && !isLoading
      ? toApiErrorState(eventQuery.error, "Event could not be loaded.")
      : null;

  return (
    <PublicPortalShell
      activeRoute="events"
      eyebrow={event ? event.type.toUpperCase() : "EVENT DETAIL"}
      title={event?.title ?? "Event Details"}
      subtitle={
        event
          ? `${event.mode.replace("_", " ").toUpperCase()} - ${formatDateTime(event.startsAt)}`
          : "Loading event schedule and registration details..."
      }
      heroTone="teal"
      heroAction={
        user && event ? (
          <Link
            to={`/dashboard/events/${event.id}`}
            className="brutal-btn brutal-btn--secondary"
          >
            Open in Dashboard
          </Link>
        ) : undefined
      }
    >
      <Link to="/events" className="brutal-back-link">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Events Calendar
      </Link>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : loadError ? (
        <ErrorBanner
          message={loadError.message}
          requestId={loadError.requestId}
          onRetry={() => {
            void eventQuery.refetch();
          }}
        />
      ) : !event ? (
        <EmptyState
          title="Event not found"
          description="This event may have been removed or is not publicly available."
          action={
            <Link to="/events" className="brutal-btn">
              Browse Events
            </Link>
          }
        />
      ) : (
        <div className="brutal-detail-layout">
          <article className="brutal-card brutal-card--white space-y-4">
            <EventBannerMedia event={event} variant="portal" />

            <div className="brutal-card__badges">
              <span className="brutal-pill brutal-pill--yellow">
                {event.type}
              </span>
              <span className="brutal-pill">
                {event.mode.replace("_", " ")}
              </span>
              <span className="brutal-pill brutal-pill--navy">
                {event.status}
              </span>
              <span className="brutal-pill">
                {getEligibilityDisplayLabel(event)}
              </span>
              {event.requiresPayment && event.feeAmount != null ? (
                <StatusBadge tone="accent">
                  <span className="tabular-nums">₹{event.feeAmount}</span>
                </StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Free entry</StatusBadge>
              )}
            </div>

            <p className="brutal-card__desc whitespace-pre-line">
              {event.description}
            </p>

            {event.requiresPayment && !isMembersOnlyBlocked ? (
              <PublicEventPaymentInfo
                event={event}
                locked={needsEligibilityConfirm && !eligibilityConfirmed}
              />
            ) : null}

            <EventExtendedDetailsSections event={event} />
          </article>

          <aside className="brutal-card space-y-4">
            <h2 className="brutal-card__title">Event Details &amp; Registration</h2>

            <div className="brutal-card__meta tabular-nums">
              <div className="brutal-card__meta-row">
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {formatDateTime(event.startsAt)} -{" "}
                  {formatDateTime(event.endsAt)}
                </span>
              </div>
              <div className="brutal-card__meta-row">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{event.venue}</span>
              </div>
              <div className="brutal-card__meta-row">
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {event.registeredCount}
                  {event.capacity !== null
                    ? ` / ${event.capacity} seats filled`
                    : " confirmed (unlimited)"}
                </span>
              </div>
            </div>

            {activeRegistration ? (
              <div className="space-y-3">
                <RegisteredStatusButton
                  requiresPayment={event.requiresPayment}
                  paymentStatus={activeRegistration.paymentStatus}
                  className="w-full"
                />
                <RegistrationPaymentStatusCard
                  event={event}
                  registration={activeRegistration}
                  onUploaded={() => {
                    void queryClient.invalidateQueries({
                      queryKey: ["registrations", "me"],
                    });
                  }}
                />
                {event.postRegistrationMessage ? (
                  <div className="rounded-md border border-line bg-subtle p-3 text-xs text-ink-primary">
                    <p className="font-semibold">Note from Organizers</p>
                    <p className="mt-1 whitespace-pre-line">
                      {event.postRegistrationMessage}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : user?.role === "admin" || user?.role === "core" ? (
              <p className="font-mono text-xs">
                Admin and core staff manage events and cannot register as
                attendees.
              </p>
            ) : event.status !== "published" ? (
              <EmptyState
                title="Registration closed"
                description={`This event is currently ${event.status}.`}
              />
            ) : event.registrationOpensAt &&
              new Date(event.registrationOpensAt) > new Date() ? (
              <EmptyState
                title="Registration opens soon"
                description={`Registration opens on ${formatDateTime(event.registrationOpensAt)}.`}
              />
            ) : new Date(event.registrationClosesAt) < new Date() ||
              new Date(event.endsAt) < new Date() ? (
              <EmptyState
                title="Registration closed"
                description={`Registration closed on ${formatDateTime(event.registrationClosesAt)}.`}
              />
            ) : isMembersOnlyBlocked ? (
              <MembersOnlyNotice redirectTo={`/events/${event.slug}`} />
            ) : (
              <PublicEventRegistrationForm
                event={event}
                slug={slug}
                eligibilityConfirmed={eligibilityConfirmed}
                onEligibilityConfirmedChange={setEligibilityConfirmed}
              />
            )}
          </aside>
        </div>
      )}
    </PublicPortalShell>
  );
}
