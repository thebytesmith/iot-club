import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  EVENT_STATUSES,
  EVENT_TYPES,
  type EventDto,
  type EventRegistrationDto,
} from "@iot-club/shared";
import { Calendar, MapPin, Plus, Users } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatRelativeDeadlineCue } from "../../lib/countdown";
import { formatDateTime } from "../../lib/format-date";
import { formatStatusLabel, statusTone } from "../../lib/status-tone";
import { buttonClasses } from "../../components/ui/button-classes";
import { RegisteredStatusButton } from "../../components/ui/RegisteredStatusButton";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingSkeleton,
  Select,
  StatusBadge,
} from "../../components/ui/Primitives";
import { EventBannerMedia } from "../../components/media/MediaPlaceholders";
import { CreateEventModal } from "./components/CreateEventModal";
import { EventParticipationModal } from "./EventParticipationForm";

export function EventsListPage() {
  const { user } = useAuth();
  const isStaff = user?.role === "core" || user?.role === "admin";

  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get("q") ?? "";
  const typeFilter = searchParams.get("tab") ?? "";
  const statusFilter = searchParams.get("status") ?? "";
  const tagFilter = searchParams.get("tag") ?? "";

  const [draftSearch, setDraftSearch] = useState(search);
  const [draftType, setDraftType] = useState(typeFilter);
  const [draftStatus, setDraftStatus] = useState(statusFilter);
  const [draftTag, setDraftTag] = useState(tagFilter);

  useEffect(() => {
    setDraftSearch(search);
    setDraftType(typeFilter);
    setDraftStatus(statusFilter);
    setDraftTag(tagFilter);
  }, [search, typeFilter, statusFilter, tagFilter]);

  const hasActiveFilters = Boolean(
    search.trim() || typeFilter || statusFilter || tagFilter.trim(),
  );

  const syncUrlFilters = (
    nextSearch: string,
    nextTag: string,
    nextType: string,
    nextStatus: string,
  ) => {
    const next = new URLSearchParams();
    if (nextSearch.trim()) next.set("q", nextSearch.trim());
    if (nextType) next.set("tab", nextType);
    if (nextStatus) next.set("status", nextStatus);
    if (nextTag.trim()) next.set("tag", nextTag.trim());
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (draftSearch !== search || draftTag !== tagFilter) {
        const next = new URLSearchParams();
        if (draftSearch.trim()) next.set("q", draftSearch.trim());
        if (draftType) next.set("tab", draftType);
        if (draftStatus) next.set("status", draftStatus);
        if (draftTag.trim()) next.set("tag", draftTag.trim());
        setSearchParams(next, { replace: true });
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
    };
  }, [
    draftSearch,
    draftTag,
    draftType,
    draftStatus,
    search,
    tagFilter,
    setSearchParams,
  ]);

  const clearFilters = () => {
    setDraftSearch("");
    setDraftType("");
    setDraftStatus("");
    setDraftTag("");
    setSearchParams(new URLSearchParams(), { replace: true });
  };
  const [participateEvent, setParticipateEvent] = useState<EventDto | null>(
    null,
  );
  const [createOpen, setCreateOpen] = useState(false);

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

  const visibleStatuses = isStaff
    ? EVENT_STATUSES
    : EVENT_STATUSES.filter((s) => s !== "draft" && s !== "archived");

  const eventsQuery = useQuery({
    queryKey: ["events", { search, typeFilter, statusFilter, tagFilter }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (typeFilter) params.set("type", typeFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (tagFilter.trim()) params.set("tag", tagFilter.trim());
      const qs = params.toString();
      const res = await apiRequest<EventDto[]>(`/events${qs ? `?${qs}` : ""}`);
      return res.data;
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Events &amp; Workshops
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Browse upcoming sessions, technical workshops, and club
            competitions.
          </p>
        </div>
        {isStaff ? (
          <Button
            onClick={() => {
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Event
          </Button>
        ) : null}
      </div>

      <Card tier="utility" className="p-4">
        <div
          className={`grid grid-cols-1 items-end gap-3 sm:grid-cols-2 ${
            hasActiveFilters ? "lg:grid-cols-[1fr_1fr_180px_180px_auto]" : "lg:grid-cols-4"
          }`}
        >
          <Input
            label="Search events"
            placeholder="Title, venue, topic..."
            value={draftSearch}
            onChange={(e) => {
              setDraftSearch(e.target.value);
            }}
          />
          <Input
            label="Tag"
            placeholder="e.g. esp32, mqtt"
            value={draftTag}
            onChange={(e) => {
              setDraftTag(e.target.value);
            }}
          />
          <Select
            label="Type"
            value={draftType}
            onChange={(e) => {
              const val = e.target.value;
              setDraftType(val);
              syncUrlFilters(draftSearch, draftTag, val, draftStatus);
            }}
          >
            <option value="">All types</option>
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
          <Select
            label="Status"
            value={draftStatus}
            onChange={(e) => {
              const val = e.target.value;
              setDraftStatus(val);
              syncUrlFilters(draftSearch, draftTag, draftType, val);
            }}
          >
            <option value="">All visible</option>
            {visibleStatuses.map((s) => (
              <option key={s} value={s}>
                {formatStatusLabel(s)}
              </option>
            ))}
          </Select>
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="!h-11"
              onClick={clearFilters}
            >
              Reset
            </Button>
          ) : null}
        </div>
      </Card>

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
        hasActiveFilters ? (
          <EmptyState
            variant="card"
            icon={Calendar}
            title="No events match your filters"
            description="No events match the active search or filter criteria."
            action={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            variant="card"
            icon={Calendar}
            title="No events scheduled yet"
            description="Published club workshops and sessions will appear here once scheduled."
            action={
              isStaff ? (
                <Button
                  onClick={() => {
                    setCreateOpen(true);
                  }}
                >
                  Create Event
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(() => {
            const hasUpcoming = eventsQuery.data.some(
              (ev) => ev.status === "published",
            );
            return eventsQuery.data.map((event) => {
              const isCompleted = event.status === "completed";
              return (
                <Card
                  key={event.id}
                  tier="interactive"
                  className={`flex flex-col justify-between gap-4 hover:border-line-strong ${
                    isCompleted && hasUpcoming ? "opacity-80" : ""
                  }`}
                >
                  <div className="space-y-3">
                    <EventBannerMedia event={event} variant="dashboard" />
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        tone={isCompleted ? "neutral" : statusTone(event.status)}
                      >
                        {formatStatusLabel(event.status)}
                      </StatusBadge>
                      <StatusBadge tone="neutral">{event.type}</StatusBadge>
                      <StatusBadge tone="neutral">
                        {event.mode.replace("_", " ")}
                      </StatusBadge>
                      {event.requiresPayment && event.feeAmount != null ? (
                        <StatusBadge tone="accent">
                          <span className="tabular-nums">
                            ₹{event.feeAmount}
                          </span>
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="neutral">Free entry</StatusBadge>
                      )}
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-ink-primary">
                        <Link
                          to={`/dashboard/events/${event.id}`}
                          className="hover:text-accent-text hover:underline"
                        >
                          {event.title}
                        </Link>
                      </h2>
                      <p className="mt-1 line-clamp-2 text-sm text-ink-secondary">
                        {event.shortSummary ?? event.description}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-line pt-3 text-xs text-ink-secondary">
                    <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                      <span className="flex items-center gap-2">
                        <Calendar
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{formatDateTime(event.startsAt)}</span>
                      </span>
                      {!isCompleted ? (
                        <span className="text-ink-muted">
                          {formatRelativeDeadlineCue(
                            event.registrationClosesAt,
                            "closes",
                          )}
                        </span>
                      ) : null}
                    </div>
                {event.venue ? (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{event.venue}</span>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="flex items-center gap-1.5 tabular-nums">
                    <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {event.registeredCount}
                    {event.capacity !== null
                      ? ` / ${event.capacity} (${event.spotsLeft ?? Math.max(0, event.capacity - event.registeredCount)} left)`
                      : " registered"}
                  </span>
                  <div className="flex items-center gap-2">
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
                          <Button
                            size="sm"
                            onClick={() => {
                              setParticipateEvent(event);
                            }}
                          >
                            {event.type === "competition"
                              ? "Enter Competition"
                              : "Participate"}
                          </Button>
                        );
                      }
                      return null;
                    })()}
                    <Link
                      to={`/dashboard/events/${event.id}`}
                      className={buttonClasses({
                        variant: "secondary",
                        size: "sm",
                      })}
                    >
                      More Details
                    </Link>
                  </div>
                </div>
              </div>
            </Card>
              );
            });
          })()}
        </div>
      )}

      <CreateEventModal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
        }}
      />

      <EventParticipationModal
        event={participateEvent}
        open={participateEvent !== null}
        onClose={() => {
          setParticipateEvent(null);
        }}
      />
    </div>
  );
}
