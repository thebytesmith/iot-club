import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { EventRegistrationDto, HackathonDto } from "@iot-club/shared";
import { ArrowRight, QrCode } from "lucide-react";
import { MemberQrTicketCard } from "../events/components/QrCheckInPanel";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { statusTone } from "../../lib/status-tone";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";

export function ParticipantDashboardPage() {
  const { user } = useAuth();
  const [qrTicket, setQrTicket] = useState<{
    eventTitle: string;
    qrToken: string;
    expiresAt: string;
  } | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);

  const hackathonsQuery = useQuery({
    queryKey: ["participant-hackathons"],
    queryFn: async () => (await apiRequest<HackathonDto[]>("/hackathons")).data,
  });

  const registrationsQuery = useQuery({
    queryKey: ["registrations", "me"],
    queryFn: async () =>
      (await apiRequest<EventRegistrationDto[]>("/registrations/me")).data,
  });

  const qrTicketMutation = useMutation({
    mutationFn: async (reg: EventRegistrationDto) => {
      const res = await apiRequest<{ qrToken: string; expiresAt: string }>(
        `/events/${reg.eventId}/qr-ticket`,
      );
      return {
        eventTitle: reg.event?.title ?? "Event",
        ...res.data,
      };
    },
    onSuccess: (data) => {
      setQrError(null);
      setQrTicket(data);
    },
    onError: (err) => {
      setQrError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to generate QR ticket.",
      );
    },
  });

  const activeRegs = (registrationsQuery.data ?? []).filter(
    (r) => r.status === "confirmed" || r.status === "waitlisted",
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Hackathon &amp; Event Participant Dashboard
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage your competition entries, hackathon teams, project
            submissions, and event check-in tickets.
          </p>
        </div>
      </div>

      {user?.role === "participant" ? (
        <Card className="flex flex-col gap-3 border-info-border bg-info-bg/40 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink-primary">
              Signed in with Participant Pass
            </p>
            <p className="text-xs text-ink-secondary">
              You see only your events, hackathon teams, submissions, and
              check-in tickets. Want to become a full club member later?
            </p>
          </div>
          <Link
            to="/join"
            className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-subtle"
          >
            Apply for Club Membership
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Card>
      ) : null}

      {qrError ? <ErrorBanner message={qrError} /> : null}

      {qrTicket ? (
        <MemberQrTicketCard
          qrTicket={qrTicket}
          eventTitle={qrTicket.eventTitle}
          attendeeName={user?.fullName}
          onDismiss={() => {
            setQrTicket(null);
          }}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink-primary">
              Active Hackathons
            </h2>
            <Link
              to="/dashboard/hackathons"
              className="text-xs font-medium text-accent-text hover:underline"
            >
              View All
            </Link>
          </div>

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
            <EmptyState
              title="No active hackathons right now"
              description="Open hackathons will appear here when registration starts."
            />
          ) : (
            <div className="space-y-3">
              {hackathonsQuery.data.map((hack) => (
                <div
                  key={hack.id}
                  className="flex flex-col gap-3 rounded-md border border-line p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink-primary">
                        {hack.title}
                      </span>
                      <StatusBadge tone="accent">
                        {hack.status.replace(/_/g, " ")}
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-ink-secondary tabular-nums">
                      Team size {hack.minTeamSize}-{hack.maxTeamSize} ·
                      Submission due {formatDateTime(hack.submissionDeadline)}
                    </p>
                  </div>
                  <Link
                    to={`/dashboard/hackathons/${hack.id}`}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-ink-inverse hover:bg-accent-hover"
                  >
                    Open Team Hub
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink-primary">
              My Registrations &amp; Check-In Tickets
            </h2>
            <Link
              to="/dashboard/events"
              className="text-xs font-medium text-accent-text hover:underline"
            >
              Register for Events
            </Link>
          </div>

          {registrationsQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : registrationsQuery.isError ? (
            <ErrorBanner
              message={
                registrationsQuery.error instanceof ApiClientError
                  ? registrationsQuery.error.message
                  : "Failed to load registrations."
              }
              onRetry={() => {
                void registrationsQuery.refetch();
              }}
            />
          ) : activeRegs.length === 0 ? (
            <EmptyState
              title="No active event registrations"
              description="Browse the Events Calendar to register for a session or competition."
              action={
                <Link
                  to="/dashboard/events"
                  className="inline-flex min-h-10 items-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-ink-inverse hover:bg-accent-hover"
                >
                  Open Events Calendar
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {activeRegs.map((reg) => (
                <div
                  key={reg.id}
                  className="flex flex-col gap-3 rounded-md border border-line p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/dashboard/events/${reg.eventId}`}
                        className="font-semibold text-ink-primary hover:text-accent-text hover:underline"
                      >
                        {reg.event?.title ?? "Event"}
                      </Link>
                      {reg.paymentStatus !== "not_required" ? (
                        <StatusBadge tone={statusTone(reg.paymentStatus)}>
                          {reg.paymentStatus === "pending_verification"
                            ? "pending verification"
                            : reg.paymentStatus === "rejected"
                              ? "payment rejected"
                              : reg.paymentStatus.replace(/_/g, " ")}
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone={statusTone(reg.status)}>
                          {reg.status.replace(/_/g, " ")}
                        </StatusBadge>
                      )}
                    </div>
                    {reg.utrNumber ? (
                      <p className="font-mono text-xs text-ink-secondary tabular-nums">
                        UPI Reference Number: {reg.utrNumber}
                      </p>
                    ) : null}
                    {reg.paymentStatus === "rejected" && reg.rejectionReason ? (
                      <p className="text-xs font-medium text-danger-text">
                        Rejection reason: {reg.rejectionReason}
                      </p>
                    ) : null}
                    {reg.participationDetails?.teamName ? (
                      <p className="text-xs text-ink-secondary">
                        Team: {reg.participationDetails.teamName} (
                        {reg.participationDetails.participationMode ?? "team"})
                      </p>
                    ) : null}
                    {reg.event?.startsAt ? (
                      <p className="text-xs text-ink-muted tabular-nums">
                        {formatDateTime(reg.event.startsAt)}
                      </p>
                    ) : null}
                  </div>
                  {reg.status === "confirmed" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={qrTicketMutation.isPending}
                      onClick={() => {
                        qrTicketMutation.mutate(reg);
                      }}
                    >
                      <QrCode className="h-4 w-4" aria-hidden="true" />
                      QR Ticket
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
