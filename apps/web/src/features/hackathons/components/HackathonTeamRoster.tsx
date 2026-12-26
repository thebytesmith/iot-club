import { useEffect, useState } from "react";
import { Upload } from "lucide-react";
import type { HackathonTeamDto } from "@iot-club/shared";
import { statusTone } from "../../../lib/status-tone";
import {
  MemberSearchPicker,
  type MemberPickerOption,
} from "../../../components/ui/MemberSearchPicker";
import {
  Button,
  EmptyState,
  StatusBadge,
} from "../../../components/ui/Primitives";

export function TeamScreenshotPicker({
  fileName,
  compressing = false,
  onFileChange,
}: {
  fileName?: string | null;
  compressing?: boolean;
  onFileChange: (file: File | null) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-ink-primary">
        Payment Screenshot *
      </span>
      <label className="inline-flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md border border-line bg-subtle px-3 py-2 text-sm text-ink-primary transition-colors hover:bg-surface">
        <span className="inline-flex min-w-0 items-center gap-2">
          <Upload
            className="h-4 w-4 shrink-0 text-ink-secondary"
            aria-hidden="true"
          />
          <span className="truncate font-medium">
            {compressing
              ? "Uploading…"
              : (fileName ?? "Upload screenshot (JPG, PNG, WebP)")}
          </span>
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={compressing}
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            onFileChange(file);
          }}
        />
      </label>
    </div>
  );
}

export function HackathonInviteMemberPicker({
  currentUserId,
  inviteUserId,
  onSelect,
}: {
  currentUserId: string | undefined;
  inviteUserId: string;
  onSelect: (id: string) => void;
}) {
  const [selected, setSelected] = useState<MemberPickerOption | null>(null);

  useEffect(() => {
    if (!inviteUserId) {
      setSelected(null);
    }
  }, [inviteUserId]);

  return (
    <MemberSearchPicker
      mode="single"
      source="lookup"
      lookupScope="hackathon_team"
      excludeIds={currentUserId ? [currentUserId] : []}
      label="Invite Registered Member / Participant"
      selected={selected ? [selected] : []}
      onChange={(next) => {
        const picked = next[0] ?? null;
        setSelected(picked);
        onSelect(picked?.id ?? "");
      }}
    />
  );
}

export function HackathonTeamRosterList({
  teams,
  myTeamId,
  isAdmin,
  checkingInMemberId,
  onCheckInMember,
}: {
  teams: HackathonTeamDto[];
  myTeamId: string | undefined;
  isAdmin: boolean;
  checkingInMemberId: string | null;
  onCheckInMember: (
    teamId: string,
    memberId: string,
    checkedIn: boolean,
  ) => void;
}) {
  if (teams.length === 0) {
    return (
      <EmptyState
        title="No teams formed yet"
        description="Registered hackathon teams will appear here."
      />
    );
  }

  return (
    <div className="divide-y divide-line">
      {teams.map((team) => (
        <div key={team.id} className="space-y-2 py-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-semibold text-ink-primary">
                {team.name}
              </span>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {team.memberCount} members
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
              {team.track ? (
                <StatusBadge tone="accent">{team.track}</StatusBadge>
              ) : null}
              {team.projectType ? (
                <StatusBadge tone="neutral">{team.projectType}</StatusBadge>
              ) : null}
              {team.needsPowerSocket && (isAdmin || team.id === myTeamId) ? (
                <StatusBadge tone="warning">Power Socket</StatusBadge>
              ) : null}
              <StatusBadge tone={statusTone(team.status)}>
                {team.status}
              </StatusBadge>
            </div>
          </div>
          {isAdmin && team.members.length > 0 ? (
            <div className="space-y-1 rounded border border-line bg-subtle p-2">
              <p className="text-xs font-medium text-ink-secondary">
                Team Check-In
              </p>
              <div className="divide-y divide-line">
                {team.members
                  .filter((m) => m.status === "active")
                  .map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-2 py-1 text-xs"
                    >
                      <span className="text-ink-primary">
                        {member.user?.fullName ?? member.userId} (
                        {member.role})
                      </span>
                      <Button
                        size="sm"
                        variant={member.checkedIn ? "secondary" : "primary"}
                        loading={checkingInMemberId === member.id}
                        onClick={() => {
                          onCheckInMember(
                            team.id,
                            member.id,
                            !member.checkedIn,
                          );
                        }}
                      >
                        {member.checkedIn ? "Present" : "Mark Present"}
                      </Button>
                    </div>
                  ))}
              </div>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
