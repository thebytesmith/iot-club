import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Mic,
  Trophy,
  Users,
  Wrench,
  X,
} from "lucide-react";
import {
  getEligibilityDisplayLabel,
  type EventDto,
  type EventType,
  type HackathonDto,
  type HomePageConfigDto,
  type MediaAssetDto,
} from "@iot-club/shared";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";
import { useDotSpotlight } from "./useDotSpotlight";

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

interface HomePortalItem {
  kind: "event" | "hackathon";
  id: string;
  title: string;
  slug: string;
  description: string;
  status: string;
  startsAt: string;
  endsAt: string;
  registrationOpensAt?: string;
  venue?: string;
  banner?: MediaAssetDto | null;
  eventType?: EventType;
  eligibility?: string;
  eligibilityLabel?: string;
  detailPath: string;
  rawEvent?: EventDto;
}

function EventPortalCard({
  item,
  sectionKind,
  onViewPast,
}: {
  item: HomePortalItem;
  sectionKind: "upcoming" | "past";
  onViewPast?: (event: EventDto) => void;
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const badge = formatBadgeDate(item.startsAt);
  const EventIcon =
    item.kind === "hackathon"
      ? Trophy
      : HOME_EVENT_ICONS[item.eventType ?? "session"];
  const isUpcomingStatus = item.status === "upcoming";
  const categoryLabel =
    item.kind === "hackathon"
      ? "Hackathon"
      : (item.eventType ?? "event").replace("_", " ");

  return (
    <article className="portal-event-card">
      <div className="portal-event-card__poster">
        {item.banner?.url ? (
          <img
            src={item.banner.url}
            alt={item.banner.alt || item.title}
            className="portal-event-card__photo"
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="portal-event-card__photo-placeholder">
            <EventIcon className="h-8 w-8" aria-hidden="true" />
            <span className="portal-event-card__photo-badge">
              {categoryLabel}
            </span>
          </div>
        )}

        <div
          className={`portal-event-card__date tabular-nums ${
            sectionKind === "upcoming"
              ? "portal-event-card__date--upcoming"
              : "portal-event-card__date--past"
          }`}
        >
          <span className="portal-event-card__date-day">{badge.day}</span>
          <span className="portal-event-card__date-month">{badge.month}</span>
        </div>
      </div>

      <div className="portal-event-card__body">
        <div className="portal-event-card__badges">
          <span className="portal-event-card__chip">{categoryLabel}</span>
          <span className="portal-event-card__chip">
            {getEligibilityDisplayLabel(item)}
          </span>
          {isUpcomingStatus ? (
            <span className="portal-event-card__chip portal-event-card__chip--upcoming">
              Upcoming
            </span>
          ) : null}
        </div>

        <h4 className="portal-event-card__title" title={item.title}>
          {item.title}
        </h4>

        {isUpcomingStatus && item.registrationOpensAt ? (
          <p className="portal-event-card__opens tabular-nums">
            Opens {formatDateTime(item.registrationOpensAt)}
          </p>
        ) : (
          <p className="portal-event-card__desc">{item.description}</p>
        )}
      </div>

      <div className="portal-event-card__footer">
        {sectionKind === "upcoming" ? (
          <Link
            to={item.detailPath}
            className="portal-event-card__action portal-event-card__action--upcoming"
            aria-label={
              isAdmin || isUpcomingStatus
                ? `View ${item.title} details`
                : `Register for ${item.title}`
            }
          >
            <span>{isAdmin || isUpcomingStatus ? "View Details" : "Register"}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : item.rawEvent ? (
          <button
            type="button"
            className="portal-event-card__action portal-event-card__action--past"
            aria-label={`View ${item.title} details`}
            onClick={() => {
              if (item.rawEvent) onViewPast?.(item.rawEvent);
            }}
          >
            <span>View Details</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <Link
            to={item.detailPath}
            className="portal-event-card__action portal-event-card__action--past"
            aria-label={`View ${item.title} details`}
          >
            <span>View Details</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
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
  const dotRef = useDotSpotlight<HTMLElement>();

  const eventsQuery = useQuery({
    queryKey: ["public-home-events"],
    queryFn: async () => {
      const [eventsRes, hackathonsRes] = await Promise.all([
        apiRequest<EventDto[]>("/events?limit=50"),
        apiRequest<HackathonDto[]>("/hackathons").catch(() => ({
          data: [] as HackathonDto[],
        })),
      ]);
      return {
        events: Array.isArray(eventsRes.data) ? eventsRes.data : [],
        hackathons: Array.isArray(hackathonsRes.data) ? hackathonsRes.data : [],
      };
    },
  });

  const { upcomingEvents, pastEvents } = useMemo(() => {
    const events = eventsQuery.data?.events ?? [];
    const hackathons = eventsQuery.data?.hackathons ?? [];
    const now = Date.now();
    const upcoming: HomePortalItem[] = [];
    const past: HomePortalItem[] = [];

    for (const ev of events) {
      const endsMs = new Date(ev.endsAt).getTime();
      const item: HomePortalItem = {
        kind: "event",
        id: ev.id,
        title: ev.title,
        slug: ev.slug,
        description: ev.description,
        status: ev.status,
        startsAt: ev.startsAt,
        endsAt: ev.endsAt,
        registrationOpensAt: ev.registrationOpensAt,
        venue: ev.venue,
        banner: ev.banner ?? null,
        eventType: ev.type,
        ...(ev.eligibility ? { eligibility: ev.eligibility } : {}),
        ...(ev.eligibilityLabel
          ? { eligibilityLabel: ev.eligibilityLabel }
          : {}),
        detailPath: `/events/${ev.id}`,
        rawEvent: ev,
      };
      if (ev.status === "published" && endsMs >= now) {
        upcoming.push(item);
      } else if (
        ev.status === "completed" ||
        (ev.status === "published" && endsMs < now)
      ) {
        past.push(item);
      }
    }

    for (const hack of hackathons) {
      if (
        !("submissionDeadline" in hack) ||
        hack.status === "draft" ||
        hack.status === "cancelled" ||
        hack.status === "archived"
      ) {
        continue;
      }
      const endsMs = new Date(hack.endsAt).getTime();
      const item: HomePortalItem = {
        kind: "hackathon",
        id: hack.id,
        title: hack.title,
        slug: hack.slug,
        description: hack.description,
        status: hack.status,
        startsAt: hack.startsAt,
        endsAt: hack.endsAt,
        registrationOpensAt: hack.registrationOpensAt,
        venue: hack.venue,
        banner: hack.banner ?? null,
        eligibility: hack.eligibility,
        ...(hack.eligibilityLabel
          ? { eligibilityLabel: hack.eligibilityLabel }
          : {}),
        detailPath: `/events/${hack.slug}`,
      };
      if (
        hack.status === "upcoming" ||
        (hack.status !== "results_published" && endsMs >= now)
      ) {
        upcoming.push(item);
      } else {
        past.push(item);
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
      ref={dotRef}
      id="events"
      tabIndex={-1}
      className="portal-events dot-paper-surface"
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
                  {upcomingEvents.map((item) => (
                    <EventPortalCard
                      key={`${item.kind}-${item.id}`}
                      item={item}
                      sectionKind="upcoming"
                    />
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
                  {pastEvents.map((item) => (
                    <EventPortalCard
                      key={`${item.kind}-${item.id}`}
                      item={item}
                      sectionKind="past"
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
