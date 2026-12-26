import type {
  HackathonDto,
  HackathonStatus,
  HackathonTeamDto,
  UserRole,
} from "@iot-club/shared";
import { MapPin } from "lucide-react";
import { formatDateTime } from "../../../lib/format-date";
import { CopyButton } from "../../../components/ui/CopyButton";
import { RegisteredStatusButton } from "../../../components/ui/RegisteredStatusButton";
import {
  Button,
  Card,
  Select,
  StatusBadge,
} from "../../../components/ui/Primitives";

const HACKATHON_TRANSITIONS: Record<HackathonStatus, HackathonStatus[]> = {
  draft: ["registration_open", "cancelled", "archived"],
  registration_open: ["in_progress", "cancelled", "archived"],
  in_progress: ["judging", "cancelled", "archived"],
  judging: ["results_published", "cancelled", "archived"],
  results_published: ["archived"],
  cancelled: ["registration_open"],
  archived: [],
};

interface HackathonHeaderCardProps {
  hackathon: HackathonDto;
  isStaff: boolean;
  userRole: UserRole | undefined;
  deletePending: boolean;
  onOpenEdit: () => void;
  onOpenDelete: () => void;
  onSelectPhase: (phase: HackathonStatus) => void;
  myTeam: HackathonTeamDto | undefined;
  myInvitedTeams: HackathonTeamDto[];
  acceptPending: boolean;
  onAcceptInvite: (teamId: string) => void;
}

export function HackathonHeaderCard({
  hackathon,
  isStaff,
  userRole,
  deletePending,
  onOpenEdit,
  onOpenDelete,
  onSelectPhase,
  myTeam,
  myInvitedTeams,
  acceptPending,
  onAcceptInvite,
}: HackathonHeaderCardProps) {
  return (
    <>
      <Card className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <StatusBadge tone="accent">
              {hackathon.status.replace(/_/g, " ")}
            </StatusBadge>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary">
              {hackathon.title}
            </h1>
            <p className="mt-1.5 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-ink-secondary">
              {hackathon.description}
            </p>
          </div>

          {isStaff ? (
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-end">
              {hackathon.status !== "results_published" &&
              hackathon.status !== "archived" ? (
                <Button variant="secondary" size="sm" onClick={onOpenEdit}>
                  Edit Hackathon
                </Button>
              ) : null}
              {userRole === "admin" && hackathon.status === "draft" ? (
                <Button
                  variant="danger"
                  size="sm"
                  loading={deletePending}
                  onClick={onOpenDelete}
                >
                  Delete Draft
                </Button>
              ) : null}
              <div className="w-full sm:w-56">
                <Select
                  label="Transition Phase"
                  value=""
                  onChange={(e) => {
                    const val = e.target.value as HackathonStatus | "";
                    if (val) onSelectPhase(val);
                  }}
                >
                  <option value="">Advance phase...</option>
                  {HACKATHON_TRANSITIONS[hackathon.status].map((s) => (
                    <option key={s} value={s}>
                      {hackathon.status === "cancelled" &&
                      s === "registration_open"
                        ? "republish"
                        : s.replace(/_/g, " ")}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          ) : null}
        </div>
        <div className="grid grid-cols-1 gap-3 border-t border-line pt-3 text-xs text-ink-secondary tabular-nums sm:grid-cols-4">
          <span>Starts: {formatDateTime(hackathon.startsAt)}</span>
          {hackathon.venue ? (
            <span className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {hackathon.venue}
            </span>
          ) : null}
          {hackathon.registrationOpensAt ? (
            <span>Opens: {formatDateTime(hackathon.registrationOpensAt)}</span>
          ) : (
            <span>
              Team size: {hackathon.minTeamSize}&ndash;{hackathon.maxTeamSize}
            </span>
          )}
          <span>
            Submission due: {formatDateTime(hackathon.submissionDeadline)}
          </span>
          {hackathon.registrationOpensAt ? (
            <span>
              Team size: {hackathon.minTeamSize}&ndash;{hackathon.maxTeamSize}
            </span>
          ) : null}
          {hackathon.registrationOpensAt &&
          new Date(hackathon.registrationOpensAt).getTime() > Date.now() ? (
            <div>
              <StatusBadge tone="info">
                Opens {formatDateTime(hackathon.registrationOpensAt)}
              </StatusBadge>
            </div>
          ) : null}
        </div>
      </Card>

      {myTeam && myTeam.status === "registered" ? (
        <Card className="flex flex-col gap-3 border-success-border bg-success-bg/30 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-ink-primary">
                Team Registered: {myTeam.name} ({myTeam.track})
              </p>
              <RegisteredStatusButton
                size="sm"
                requiresPayment={hackathon.requiresPayment}
                paymentStatus={myTeam.paymentStatus}
              />
            </div>
            {hackathon.requiresPayment && myTeam.utrNumber ? (
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-ink-secondary tabular-nums">
                <span>UPI Reference Number: {myTeam.utrNumber}</span>
                <CopyButton
                  value={myTeam.utrNumber}
                  label="Copy UPI Reference Number"
                />
              </div>
            ) : null}
            {hackathon.requiresPayment &&
            myTeam.paymentStatus === "rejected" &&
            myTeam.rejectionReason ? (
              <p className="text-xs text-danger-text">
                Rejection reason: {myTeam.rejectionReason}
              </p>
            ) : null}
            <p className="text-xs text-ink-secondary">
              {hackathon.requiresPayment
                ? myTeam.paymentStatus === "confirmed"
                  ? "Your team payment is confirmed. Submit your project before the submission deadline."
                  : myTeam.paymentStatus === "rejected"
                    ? "Your payment proof was rejected. Open the Teams tab to resubmit."
                    : "Your team payment is under verification."
                : "Your team is confirmed. Submit your project before the submission deadline."}
            </p>
            {hackathon.postRegistrationMessage &&
            (!hackathon.requiresPayment ||
              myTeam.paymentStatus === "confirmed") ? (
              <p className="whitespace-pre-line text-xs font-medium text-ink-primary">
                {hackathon.postRegistrationMessage}
              </p>
            ) : null}
          </div>
          {hackathon.rulesUrl ? (
            <a
              href={hackathon.rulesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-accent-text hover:underline"
            >
              Review Official Rules
            </a>
          ) : null}
        </Card>
      ) : null}

      {userRole !== undefined && !isStaff && myInvitedTeams.length > 0 ? (
        <Card className="space-y-3 border-info-border bg-info-bg/40">
          <h2 className="text-sm font-semibold text-ink-primary">
            Pending Team Invitations
          </h2>
          {myInvitedTeams.map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink-primary">
                {t.name}
              </span>
              <Button
                size="sm"
                loading={acceptPending}
                onClick={() => {
                  onAcceptInvite(t.id);
                }}
              >
                Accept Invite
              </Button>
            </div>
          ))}
        </Card>
      ) : null}
    </>
  );
}
