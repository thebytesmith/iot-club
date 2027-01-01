import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import type {
  EventRegistrationDto,
  HackathonDto,
  HackathonTeamDto,
} from "@iot-club/shared";
import { ArrowRight, Calendar, CheckCircle2, QrCode, Terminal } from "lucide-react";
import { MemberQrTicketCard } from "../events/components/QrCheckInPanel";
import { HackathonMyTeamCard } from "./components/HackathonMyTeamCard";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatDateTime } from "../../lib/format-date";
import { formatStatusLabel, statusTone } from "../../lib/status-tone";
import { getPaymentStatusDisplay } from "../../utils/paymentStatus";
import { buttonClasses } from "../../components/ui/button-classes";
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

  const myTeamsQuery = useQuery({
    queryKey: ["hackathons", "teams", "me"],
    queryFn: async () =>
      (await apiRequest<HackathonTeamDto[]>("/hackathons/teams/me")).data,
    enabled: Boolean(user) && user?.role !== "admin" && user?.role !== "core",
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
  const myTeamHackathonIds = new Set(
    (myTeamsQuery.data ?? []).map((t) => t.hackathonId),
  );
  const allHackathons = hackathonsQuery.data ?? [];
  const otherActiveHackathons = allHackathons.filter(
    (h) => !myTeamHackathonIds.has(h.id),
  );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
        Participant Dashboard
      </h1>

      {user?.role === "participant" ? (
        <Card
          tier="utility"
          className="flex flex-col gap-3 border-info-border bg-info-bg/40 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="text-sm font-semibold text-ink-primary">
              Signed in with Participant Pass
            </p>
            <p className="text-xs text-ink-secondary">
              Want full club membership perks, workshops, and project tracks?
            </p>
          </div>
          <Link
            to="/join"
            className={buttonClasses({ variant: "secondary", size: "sm" })}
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

      {myTeamsQuery.data && myTeamsQuery.data.length > 0 ? (
        <div className="space-y-3">
          <h2 className="text-base font-semibold text-ink-primary">
            My Hackathon Teams
          </h2>
          <div className="space-y-3">
            {myTeamsQuery.data.map((team) => {
              const isLocked =
                team.hackathonStatus !== "registration_open" ||
                Boolean(
                  team.registrationClosesAt &&
                    Date.now() > new Date(team.registrationClosesAt).getTime(),
                );
              return (
                <HackathonMyTeamCard
                  key={team.id}
                  team={team}
                  requiresPayment={Boolean(team.requiresPayment)}
                  isRegistrationLocked={isLocked}
                  actionTo={`/dashboard/hackathons/${team.hackathonId}`}
                  actionLabel={
                    team.status === "forming"
                      ? "Finish Setup"
                      : "Open Hub"
                  }
                />
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
        <Card className="flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink-primary">
              Active Hackathons
            </h2>
            <Link
              to="/dashboard/hackathons"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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
          ) : allHackathons.length === 0 ? (
            <EmptyState
              className="py-6"
              icon={Terminal}
              title="No active hackathons"
            />
          ) : otherActiveHackathons.length === 0 ? (
            <EmptyState
              className="py-6"
              icon={CheckCircle2}
              title="All caught up"
            />
          ) : (
            <div className="space-y-3">
              {otherActiveHackathons.map((hack) => (
                <div
                  key={hack.id}
                  className="flex flex-col gap-3 rounded-md border border-line p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink-primary">
                        {hack.title}
                      </span>
                      <StatusBadge tone={statusTone(hack.status)}>
                        {formatStatusLabel(hack.status)}
                      </StatusBadge>
                    </div>
                    <p className="text-xs text-ink-secondary tabular-nums">
                      Team size {hack.minTeamSize}&ndash;{hack.maxTeamSize} ·{" "}
                      {hack.status === "registration_open"
                        ? `Reg. closes ${formatDateTime(hack.registrationClosesAt)}`
                        : `Submission due ${formatDateTime(hack.submissionDeadline)}`}
                    </p>
                  </div>
                  <Link
                    to={`/dashboard/hackathons/${hack.id}`}
                    className={buttonClasses({ variant: "primary", size: "sm" })}
                  >
                    Open Team Hub
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="flex flex-col space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink-primary">
              My Registrations
            </h2>
            <Link
              to={
                activeRegs.length > 0
                  ? "/dashboard/registrations"
                  : "/dashboard/events"
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
            >
              {activeRegs.length > 0 ? "View All" : "Browse Events"}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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
              className="py-6"
              icon={Calendar}
              title="No active registrations"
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
                        (() => {
                          const display = getPaymentStatusDisplay(
                            reg.paymentStatus,
                            {
                              utrNumber: reg.utrNumber,
                              paymentScreenshotUrl: reg.paymentScreenshotUrl,
                            },
                          );
                          return (
                            <StatusBadge tone={display.tone}>
                              {display.label}
                            </StatusBadge>
                          );
                        })()
                      ) : (
                        <StatusBadge tone={statusTone(reg.status)}>
                          {reg.status.replace(/_/g, " ")}
                        </StatusBadge>
                      )}
                    </div>
                    {reg.utrNumber ? (
                      <p className="font-mono text-xs text-ink-secondary tabular-nums">
                        UPI Transaction ID: {reg.utrNumber}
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
