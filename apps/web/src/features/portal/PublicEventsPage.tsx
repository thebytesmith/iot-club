import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  EVENT_TYPES,
  getEligibilityDisplayLabel,
  type EventDto,
  type EventRegistrationDto,
} from "@iot-club/shared";
import { Calendar, MapPin, Users } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";
import { RegisteredStatusButton } from "../../components/ui/RegisteredStatusButton";
import { EventBannerMedia } from "../../components/media/MediaPlaceholders";
import { PublicPortalShell } from "./PublicPortalShell";

export function PublicEventsPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");

  const eventsQuery = useQuery({
    queryKey: ["public-events", { search, typeFilter, tagFilter }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (typeFilter) params.set("type", typeFilter);
      if (tagFilter.trim()) params.set("tag", tagFilter.trim());
      const qs = params.toString();
      const res = await apiRequest<EventDto[]>(`/events${qs ? `?${qs}` : ""}`);
      return res.data;
    },
  });

  const canParticipate =
    user !== null && user.role !== "admin" && user.role !== "core";

  const myRegsQuery = useQuery({
    queryKey: ["registrations", "me"],
    queryFn: async () =>
      (await apiRequest<EventRegistrationDto[]>("/registrations/me")).data,
    enabled: canParticipate,
  });

  const activeRegByEventId = new Map(
    (myRegsQuery.data ?? [])
      .filter((r) => r.status === "confirmed" || r.status === "waitlisted")
      .map((r) => [r.eventId, r]),
  );

  return (
    <PublicPortalShell
      activeRoute="events"
      eyebrow="EVENTS CALENDAR"
      title="Events & Competitions"
      subtitle="Browse upcoming sessions, workshops, and hardware competitions. Visitors, non-members, and club members can participate directly below."
      heroTone="teal"
      heroAction={
        user ? (
          <Link to="/dashboard/events" className="brutal-btn">
            Open Dashboard View
          </Link>
        ) : (
          <Link to="/register-participant" className="brutal-btn">
            Get Participant Pass
          </Link>
        )
      }
    >
      <div className="brutal-toolbar">
        <div className="brutal-field">
          <label htmlFor="pub-ev-search" className="brutal-field__label">
            Search Events
          </label>
          <input
            id="pub-ev-search"
            type="search"
            className="brutal-input"
            placeholder="Title, venue, topic..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />
        </div>

        <div className="brutal-field">
          <label htmlFor="pub-ev-type" className="brutal-field__label">
            Event Type
          </label>
          <select
            id="pub-ev-type"
            className="brutal-select"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
            }}
          >
            <option value="">All types</option>
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="brutal-field">
          <label htmlFor="pub-ev-tag" className="brutal-field__label">
            Tag
          </label>
          <input
            id="pub-ev-tag"
            type="search"
            className="brutal-input"
            placeholder="e.g. esp32"
            value={tagFilter}
            onChange={(e) => {
              setTagFilter(e.target.value);
            }}
          />
        </div>
      </div>

      {eventsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : eventsQuery.isError ? (
        <ErrorBanner
          message={
            eventsQuery.error instanceof ApiClientError
              ? eventsQuery.error.message
              : "Failed to load events."
          }
          requestId={
            eventsQuery.error instanceof ApiClientError
              ? eventsQuery.error.requestId
              : undefined
          }
          onRetry={() => {
            void eventsQuery.refetch();
          }}
        />
      ) : !eventsQuery.data || eventsQuery.data.length === 0 ? (
        <div className="portal-empty-box">
          <p className="portal-empty-box__title">
            No events match your current filters
          </p>
          <p className="portal-empty-box__desc">
            Published workshops, technical sessions, and club competitions will
            appear here as soon as they are announced.
          </p>
        </div>
      ) : (
        <div className="brutal-grid">
          {eventsQuery.data.map((event) => (
            <article key={event.id} className="brutal-card brutal-card--interactive">
              <div className="space-y-3">
                <EventBannerMedia event={event} variant="portal" />

                <div className="brutal-card__badges">
                  <span
                    className={`brutal-pill ${
                      event.type === "competition"
                        ? "brutal-pill--yellow"
                        : "brutal-pill--teal"
                    }`}
                  >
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
                  <span className="brutal-pill tabular-nums">
                    {event.requiresPayment && event.feeAmount != null
                      ? `₹${event.feeAmount}`
                      : "Free entry"}
                  </span>
                </div>

                <h2 className="brutal-card__title">
                  <Link to={`/events/${event.slug}`}>{event.title}</Link>
                </h2>

                <p className="brutal-card__desc line-clamp-3">
                  {event.shortSummary ?? event.description}
                </p>
              </div>

              <div className="space-y-3">
                <div className="brutal-card__meta tabular-nums">
                  <div className="brutal-card__meta-row">
                    <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{formatDateTime(event.startsAt)}</span>
                  </div>
                  {event.venue ? (
                    <div className="brutal-card__meta-row">
                      <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{event.venue}</span>
                    </div>
                  ) : null}
                  <div className="brutal-card__meta-row">
                    <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {event.registeredCount}
                      {event.capacity !== null
                        ? ` / ${event.capacity} seats`
                        : " registered"}
                    </span>
                  </div>
                </div>

                <div className="brutal-card__actions">
                  {(() => {
                    const activeReg = activeRegByEventId.get(event.id);
                    if (activeReg) {
                      return (
                        <RegisteredStatusButton
                          size="sm"
                          requiresPayment={event.requiresPayment}
                          paymentStatus={activeReg.paymentStatus}
                        />
                      );
                    }
                    if (
                      event.status === "published" &&
                      new Date(event.registrationClosesAt).getTime() >
                        Date.now() &&
                      new Date(event.endsAt).getTime() > Date.now() &&
                      user?.role !== "admin" &&
                      user?.role !== "core"
                    ) {
                      return (
                        <Link
                          to={`/register-participant?event=${encodeURIComponent(event.id)}`}
                          className="brutal-btn"
                        >
                          {event.type === "competition"
                            ? "Enter Competition"
                            : "Participate"}
                        </Link>
                      );
                    }
                    return null;
                  })()}
                  <Link
                    to={`/events/${event.slug}`}
                    className="brutal-btn brutal-btn--secondary"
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
