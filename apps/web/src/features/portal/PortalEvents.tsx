import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Calendar,
  Mic,
  Trophy,
  Users,
  Wrench,
  X,
} from "lucide-react";
import type { EventDto, EventType, HomePageConfigDto } from "@iot-club/shared";
import buttonYellow from "../../assets/portal/button_y1.webp";
import eventCardFrame from "../../assets/portal/event_card_frame.webp";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";

function formatBadgeDate(iso: string): { day: string; month: string } {
  const date = new Date(iso);
  const day = date.toLocaleDateString("en-IN", { day: "2-digit" });
  const month = date
    .toLocaleDateString("en-IN", { month: "short" })
    .toUpperCase();
  return { day, month };
}

function formatFullDateTime(iso: string): string {
  return formatDateTime(iso);
}

const HOME_EVENT_ICONS: Record<EventType, typeof Calendar> = {
  workshop: Wrench,
  seminar: Mic,
  competition: Trophy,
  meetup: Users,
  session: Calendar,
};

function EventPortalCard({
  event,
  kind,
  onViewPast,
}: {
  event: EventDto;
  kind: "upcoming" | "past";
  onViewPast?: (event: EventDto) => void;
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const badge = formatBadgeDate(event.startsAt);
  const EventIcon = HOME_EVENT_ICONS[event.type];

  return (
    <article className="event-card">
      <div className="event-card__photo-slot">
        {event.banner?.url ? (
          <img
            src={event.banner.url}
            alt={event.banner.alt || event.title}
            className="event-card__photo"
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="event-card__photo-placeholder">
            <EventIcon className="h-8 w-8" aria-hidden="true" />
            <span className="event-card__photo-badge">
              {event.type.replace("_", " ")}
            </span>
          </div>
        )}
      </div>

      <div className="event-card__frame-wrap" aria-hidden="true">
        <img
          src={eventCardFrame}
          alt=""
          className="event-card__frame-img"
          draggable={false}
        />
      </div>

      <div className="event-card__date tabular-nums">
        <span>{badge.day}</span>
        <span>{badge.month}</span>
      </div>

      <div className="event-card__meta">
        <h4 className="event-card__title" title={event.title}>
          {event.title}
        </h4>
        <p className="event-card__desc">{event.description}</p>
      </div>

      {kind === "upcoming" ? (
        <Link
          to={`/events/${event.id}`}
          className="event-card__action"
          aria-label={
            isAdmin
              ? `View ${event.title} details`
              : `Register for ${event.title}`
          }
        >
          <img
            src={buttonYellow}
            alt=""
            className="event-card__action-bg"
            aria-hidden="true"
            draggable={false}
          />
          <span className="event-card__action-label">
            {isAdmin ? "View" : "Register"}
          </span>
        </Link>
      ) : (
        <button
          type="button"
          className="event-card__action"
          aria-label={`View ${event.title} details`}
          onClick={() => {
            onViewPast?.(event);
          }}
        >
          <img
            src={buttonYellow}
            alt=""
            className="event-card__action-bg"
            aria-hidden="true"
            draggable={false}
          />
          <span className="event-card__action-label">View</span>
        </button>
      )}
    </article>
  );
}

export function PortalEvents({
  eventsSection,
}: {
  eventsSection: HomePageConfigDto["eventsSection"];
}) {
  const [selectedEvent, setSelectedEvent] = useState<EventDto | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const eventsQuery = useQuery({
    queryKey: ["public-home-events"],
    queryFn: async () => {
      const res = await apiRequest<EventDto[]>("/events?limit=50");
      return res.data;
    },
  });

  const { upcomingEvents, pastEvents } = useMemo(() => {
    const all = eventsQuery.data ?? [];
    const now = Date.now();
    const upcoming: EventDto[] = [];
    const past: EventDto[] = [];

    for (const ev of all) {
      const endsMs = new Date(ev.endsAt).getTime();
      if (ev.status === "published" && endsMs >= now) {
        upcoming.push(ev);
      } else if (
        ev.status === "completed" ||
        (ev.status === "published" && endsMs < now)
      ) {
        past.push(ev);
      }
    }

    upcoming.sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    );
    past.sort(
      (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
    );

    return {
      upcomingEvents: upcoming.slice(0, 6),
      pastEvents: past.slice(0, 6),
    };
  }, [eventsQuery.data]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (selectedEvent && !dialog.open) {
      dialog.showModal();
    } else if (!selectedEvent && dialog.open) {
      dialog.close();
    }
  }, [selectedEvent]);

  const handleClose = () => {
    setSelectedEvent(null);
  };

  return (
    <section
      id="events"
      tabIndex={-1}
      className="portal-events"
      aria-labelledby="events-heading"
    >
      <div className="portal-events__inner">
        <div className="portal-events__header">
          <div>
            <h2
              id="events-heading"
              className="portal-section-heading portal-section-heading--events"
            >
              {eventsSection.title}
            </h2>
          </div>
          <div className="portal-section-header__right">
            <Link
              to="/events"
              className="portal-section-all-link portal-section-all-link--events"
            >
              <span>All events</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/hackathons"
              className="portal-section-all-link portal-section-all-link--events"
            >
              <span>Hackathons</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {eventsQuery.isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : eventsQuery.isError ? (
          <ErrorBanner
            message={
              eventsQuery.error instanceof ApiClientError
                ? eventsQuery.error.message
                : "Failed to load club events."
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
        ) : (
          <>
            <div className="portal-events-group">
              <h3 className="portal-events-group__heading">Upcoming Events</h3>
              {upcomingEvents.length === 0 ? (
                <div className="portal-empty-box">
                  <p className="portal-empty-box__title">
                    No upcoming events scheduled right now
                  </p>
                  <p className="portal-empty-box__desc">
                    Check the events directory or announcements for newly
                    published workshops and hardware sprints.
                  </p>
                  <Link to="/events" className="portal-empty-box__btn">
                    Open Events Page
                  </Link>
                </div>
              ) : (
                <div className="portal-events-group__grid">
                  {upcomingEvents.map((ev) => (
                    <EventPortalCard key={ev.id} event={ev} kind="upcoming" />
                  ))}
                </div>
              )}
            </div>

            <div className="portal-events-group">
              <h3 className="portal-events-group__heading">Past Events</h3>
              {pastEvents.length === 0 ? (
                <div className="portal-empty-box">
                  <p className="portal-empty-box__title">
                    No completed events recorded yet
                  </p>
                  <p className="portal-empty-box__desc">
                    Completed workshops and club showcases will appear here
                    automatically after their scheduled end date.
                  </p>
                </div>
              ) : (
                <div className="portal-events-group__grid">
                  {pastEvents.map((ev) => (
                    <EventPortalCard
                      key={ev.id}
                      event={ev}
                      kind="past"
                      onViewPast={setSelectedEvent}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <dialog
        ref={dialogRef}
        className="portal-dialog"
        aria-labelledby="event-dialog-title"
        onClose={handleClose}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            handleClose();
          }
        }}
      >
        {selectedEvent ? (
          <div className="portal-dialog__box">
            <div className="portal-dialog__top">
              <span className="portal-dialog__badge tabular-nums">
                {formatFullDateTime(selectedEvent.startsAt)}
              </span>
              <button
                type="button"
                className="portal-dialog__close"
                onClick={handleClose}
                aria-label="Close event preview"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {selectedEvent.banner?.url ? (
              <div className="portal-dialog__media">
                <img src={selectedEvent.banner.url} alt={selectedEvent.title} />
              </div>
            ) : null}

            <h3 id="event-dialog-title" className="portal-dialog__title">
              {selectedEvent.title}
            </h3>
            <p className="portal-dialog__meta">
              {selectedEvent.mode.replace("_", " ").toUpperCase()}
              {selectedEvent.venue ? ` · ${selectedEvent.venue}` : ""}
            </p>
            <p className="portal-dialog__desc">{selectedEvent.description}</p>

            <Link
              to={`/events/${selectedEvent.id}`}
              className="portal-dialog__footer-link"
              onClick={handleClose}
            >
              <span>Open Event Details</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
