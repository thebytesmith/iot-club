import { Link } from "react-router-dom";
import {
  getEligibilityDisplayLabel,
  type EventDto,
  type EventRegistrationDto,
  type UserPublicDto,
} from "@iot-club/shared";
import {
  Calendar,
  ExternalLink,
  MapPin,
  QrCode,
  Users,
} from "lucide-react";
import { formatDateTime } from "../../../lib/format-date";
import { formatStatusLabel, statusTone } from "../../../lib/status-tone";
import { EventBannerMedia } from "../../../components/media/MediaPlaceholders";
import { RegisteredStatusButton } from "../../../components/ui/RegisteredStatusButton";
import { Button, Card, StatusBadge } from "../../../components/ui/Primitives";
import { getPaymentStatusDisplay } from "../../../utils/paymentStatus";
import { EventExtendedDetailsSections } from "./EventExtendedDetailsSections";

interface EventDetailMetadataCardProps {
  event: EventDto;
  user: UserPublicDto | null;
  canParticipate: boolean;
  isStaffRole: boolean;
  activeRegistration: EventRegistrationDto | undefined;
  qrTicketPending: boolean;
  registerPending: boolean;
  onGetQrTicket: () => void;
  onOpenCancel: () => void;
  onOpenParticipate: () => void;
}

export function EventDetailMetadataCard({
  event,
  user,
  canParticipate,
  isStaffRole,
  activeRegistration,
  qrTicketPending,
  registerPending,
  onGetQrTicket,
  onOpenCancel,
  onOpenParticipate,
}: EventDetailMetadataCardProps) {
  const registrationOpen =
    event.status === "published" &&
    new Date(event.registrationClosesAt).getTime() > Date.now() &&
    new Date(event.endsAt).getTime() > Date.now();

  return (
    <Card className="space-y-5">
      <EventBannerMedia
        event={event}
        variant="dashboard"
        className="max-h-80"
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={statusTone(event.status)}>
              {formatStatusLabel(event.status)}
            </StatusBadge>
            <StatusBadge tone="neutral">{event.type}</StatusBadge>
            <StatusBadge tone="neutral">
              {event.mode.replace("_", " ")}
            </StatusBadge>
            {event.attendancePoints > 0 ? (
              <StatusBadge tone="info">
                <span className="tabular-nums">
                  {event.attendancePoints} pts
                </span>
              </StatusBadge>
            ) : null}
            {event.requiresPayment && event.feeAmount != null ? (
              <StatusBadge tone="accent">
                <span className="tabular-nums">₹{event.feeAmount}</span>
              </StatusBadge>
            ) : (
              <StatusBadge tone="neutral">Free entry</StatusBadge>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            {event.title}
          </h1>
          {event.shortSummary ? (
            <p className="text-sm text-ink-secondary">{event.shortSummary}</p>
          ) : null}
        </div>

        {canParticipate ? (
          <div className="flex flex-wrap items-center gap-2">
            {activeRegistration ? (
              <>
                <RegisteredStatusButton
                  size="sm"
                  requiresPayment={event.requiresPayment}
                  paymentStatus={activeRegistration.paymentStatus}
                />
                {event.requiresPayment &&
                activeRegistration.paymentStatus !== "not_required" ? (
                  (() => {
                    const display = getPaymentStatusDisplay(
                      activeRegistration.paymentStatus,
                      {
                        utrNumber: activeRegistration.utrNumber,
                        paymentScreenshotUrl:
                          activeRegistration.paymentScreenshotUrl,
                      },
                    );
                    return (
                      <StatusBadge tone={display.tone}>
                        {display.label}
                      </StatusBadge>
                    );
                  })()
                ) : (
                  <StatusBadge tone={statusTone(activeRegistration.status)}>
                    {activeRegistration.status.replace(/_/g, " ")}
                  </StatusBadge>
                )}
                {activeRegistration.status === "confirmed" &&
                (!event.requiresPayment ||
                  activeRegistration.paymentStatus === "confirmed") ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={qrTicketPending}
                    onClick={onGetQrTicket}
                  >
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    Get QR Ticket
                  </Button>
                ) : null}
                {!event.requiresPayment ? (
                  <Button variant="danger" size="sm" onClick={onOpenCancel}>
                    Cancel Registration
                  </Button>
                ) : (
                  <span className="text-xs text-ink-muted">
                    Non-refundable
                  </span>
                )}
              </>
            ) : registrationOpen ? (
              <Button loading={registerPending} onClick={onOpenParticipate}>
                {event.type === "competition"
                  ? "Enter Competition"
                  : "Participate Now"}
              </Button>
            ) : null}
          </div>
        ) : isStaffRole ? (
          <p className="text-xs text-ink-muted">
            Admin and core staff manage events and cannot register as attendees.
          </p>
        ) : !user && registrationOpen ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={onOpenParticipate}>
              {event.type === "competition"
                ? "Enter Competition"
                : "Register as Visitor / Member"}
            </Button>
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center rounded-md border border-line bg-surface px-4 py-2 text-sm font-medium text-ink-primary hover:bg-subtle"
            >
              Sign In
            </Link>
          </div>
        ) : !user ? (
          <Link
            to="/login"
            className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-ink-inverse hover:bg-accent-hover"
          >
            Sign in
          </Link>
        ) : null}
      </div>

      <p className="max-w-3xl whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
        {event.description}
      </p>

      {activeRegistration &&
      event.requiresPayment &&
      activeRegistration.paymentStatus !== "not_required" ? (
        <div className="space-y-2 rounded-md border border-line bg-subtle p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink-primary">
              Payment Verification
            </span>
            {(() => {
              const display = getPaymentStatusDisplay(
                activeRegistration.paymentStatus,
                {
                  utrNumber: activeRegistration.utrNumber,
                  paymentScreenshotUrl:
                    activeRegistration.paymentScreenshotUrl,
                },
              );
              return (
                <StatusBadge tone={display.tone}>{display.label}</StatusBadge>
              );
            })()}
          </div>
          {activeRegistration.paymentStatus !== "rejected" ? (
            <p className="text-ink-secondary">
              {
                getPaymentStatusDisplay(activeRegistration.paymentStatus, {
                  utrNumber: activeRegistration.utrNumber,
                  paymentScreenshotUrl:
                    activeRegistration.paymentScreenshotUrl,
                }).helperCopy
              }
            </p>
          ) : null}
          {activeRegistration.utrNumber ? (
            <p className="font-mono text-ink-secondary tabular-nums">
              UPI Transaction ID: {activeRegistration.utrNumber}
            </p>
          ) : null}
          {activeRegistration.paymentStatus === "rejected" &&
          activeRegistration.rejectionReason ? (
            <p className="font-medium text-danger-text">
              Rejection reason: {activeRegistration.rejectionReason}
            </p>
          ) : null}
          {activeRegistration.adminNote ? (
            <p className="text-ink-secondary">
              Reviewer note: {activeRegistration.adminNote}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 text-sm sm:grid-cols-3">
        <div className="flex items-start gap-2.5">
          <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary" />
          <div>
            <p className="font-medium text-ink-primary">Schedule</p>
            <p className="text-xs text-ink-secondary tabular-nums">
              {formatDateTime(event.startsAt)} &ndash;{" "}
              {formatDateTime(event.endsAt)}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary" />
          <div>
            <p className="font-medium text-ink-primary">Location</p>
            <p className="text-xs text-ink-secondary">{event.venue}</p>
            {event.meetingUrl ? (
              <a
                href={event.meetingUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
              >
                Join Meeting
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <Users className="mt-0.5 h-4 w-4 shrink-0 text-ink-secondary" />
          <div>
            <p className="font-medium text-ink-primary">Capacity</p>
            <p className="text-xs text-ink-secondary tabular-nums">
              {event.registeredCount}
              {event.capacity !== null
                ? ` / ${event.capacity} filled (${event.spotsLeft ?? Math.max(0, event.capacity - event.registeredCount)} left)`
                : " confirmed (unlimited)"}
            </p>
          </div>
        </div>
      </div>

      {event.eligibility ||
      event.instructor ||
      event.prerequisites ||
      event.toolsRequired ||
      event.resourcesUrl ||
      event.certificateAvailable ||
      event.minTeamSize != null ||
      event.maxTeamSize != null ||
      event.submissionDeadline ||
      (event.tracks?.length ?? 0) > 0 ||
      event.prizes ||
      event.judgingRubric ||
      event.rulesUrl ? (
        <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 text-sm md:grid-cols-2">
          <div>
            <p className="font-medium text-ink-primary">Who Can Join</p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {getEligibilityDisplayLabel(event)}
            </p>
            {event.eligibilityNote ? (
              <p className="mt-0.5 whitespace-pre-line text-xs text-ink-muted">
                {event.eligibilityNote}
              </p>
            ) : null}
            {event.allowedColleges && event.allowedColleges.length > 0 ? (
              <p className="mt-0.5 text-xs text-ink-muted">
                Colleges: {event.allowedColleges.join("; ")}
              </p>
            ) : null}
            {event.allowedDepartments && event.allowedDepartments.length > 0 ? (
              <p className="mt-0.5 text-xs text-ink-muted">
                Departments: {event.allowedDepartments.join("; ")}
              </p>
            ) : null}
          </div>
          {event.instructor ? (
            <div>
              <p className="font-medium text-ink-primary">Instructor</p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {event.instructor.name}
                {event.instructor.org ? ` (${event.instructor.org})` : ""}
                {event.instructor.bio ? ` — ${event.instructor.bio}` : ""}
              </p>
            </div>
          ) : null}
          {event.prerequisites ? (
            <div>
              <p className="font-medium text-ink-primary">Prerequisites</p>
              <p className="mt-0.5 whitespace-pre-line text-xs text-ink-secondary">
                {event.prerequisites}
              </p>
            </div>
          ) : null}
          {event.toolsRequired ? (
            <div>
              <p className="font-medium text-ink-primary">Tools Required</p>
              <p className="mt-0.5 whitespace-pre-line text-xs text-ink-secondary">
                {event.toolsRequired}
              </p>
            </div>
          ) : null}
          {event.certificateAvailable ? (
            <div>
              <p className="font-medium text-ink-primary">Certificate</p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Participation certificate available for attendees.
              </p>
            </div>
          ) : null}
          {event.resourcesUrl ? (
            <div>
              <p className="font-medium text-ink-primary">Session Resources</p>
              <a
                href={event.resourcesUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
              >
                Open Resources
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          ) : null}
          {event.minTeamSize != null || event.maxTeamSize != null ? (
            <div>
              <p className="font-medium text-ink-primary">Team Size</p>
              <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                {event.minTeamSize ?? 1} &ndash;{" "}
                {event.maxTeamSize ?? "Unlimited"} members
              </p>
            </div>
          ) : null}
          {event.submissionDeadline ? (
            <div>
              <p className="font-medium text-ink-primary">
                Submission Deadline
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                {formatDateTime(event.submissionDeadline)}
              </p>
            </div>
          ) : null}
          {event.tracks && event.tracks.length > 0 ? (
            <div className="md:col-span-2">
              <p className="font-medium text-ink-primary">Tracks</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {event.tracks.map((track) => (
                  <StatusBadge key={track} tone="neutral">
                    {track}
                  </StatusBadge>
                ))}
              </div>
            </div>
          ) : null}
          {event.prizes ? (
            <div>
              <p className="font-medium text-ink-primary">Prizes</p>
              <p className="mt-0.5 whitespace-pre-line text-xs text-ink-secondary">
                {event.prizes}
              </p>
            </div>
          ) : null}
          {event.judgingRubric ? (
            <div>
              <p className="font-medium text-ink-primary">Judging Rubric</p>
              <p className="mt-0.5 whitespace-pre-line text-xs text-ink-secondary">
                {event.judgingRubric}
              </p>
            </div>
          ) : null}
          {event.rulesUrl ? (
            <div>
              <p className="font-medium text-ink-primary">Rules &amp; Guide</p>
              <a
                href={event.rulesUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
              >
                View Rules
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          ) : null}
        </div>
      ) : null}
      <EventExtendedDetailsSections event={event} />
    </Card>
  );
}
