import { useState } from "react";
import { FileText, Users } from "lucide-react";
import type { ProjectMembershipDto, ProjectUpdateDto } from "@iot-club/shared";
import { formatDateTime } from "../../../lib/format-date";
import { formatStatusLabel } from "../../../lib/status-tone";
import {
  MemberSearchPicker,
  type MemberPickerOption,
} from "../../../components/ui/MemberSearchPicker";
import {
  Button,
  Card,
  EmptyState,
  Input,
  StatusBadge,
  Textarea,
} from "../../../components/ui/Primitives";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";

interface ProjectTeamAndUpdatesGridProps {
  visibleMemberships: ProjectMembershipDto[];
  pendingRequests: ProjectMembershipDto[];
  existingMemberIds: Set<string>;
  canManageProject: boolean;
  myMembership: ProjectMembershipDto | undefined;
  isCore: boolean;
  updates: ProjectUpdateDto[];
  selectedInviteMember: MemberPickerOption | null;
  setSelectedInviteMember: (m: MemberPickerOption | null) => void;
  inviteUserId: string;
  setInviteUserId: (v: string) => void;
  reviewRequestPending: boolean;
  invitePending: boolean;
  onApproveRequest: (membershipId: string) => void;
  onRejectRequest: (membershipId: string) => void;
  onInviteMember: (userId: string) => void;
  updateTitle: string;
  setUpdateTitle: (v: string) => void;
  updateBody: string;
  setUpdateBody: (v: string) => void;
  postUpdatePending: boolean;
  onPostUpdate: () => void;
}

export function ProjectTeamAndUpdatesGrid({
  visibleMemberships,
  pendingRequests,
  existingMemberIds,
  canManageProject,
  myMembership,
  isCore,
  updates,
  selectedInviteMember,
  setSelectedInviteMember,
  inviteUserId,
  setInviteUserId,
  reviewRequestPending,
  invitePending,
  onApproveRequest,
  onRejectRequest,
  onInviteMember,
  updateTitle,
  setUpdateTitle,
  updateBody,
  setUpdateBody,
  postUpdatePending,
  onPostUpdate,
}: ProjectTeamAndUpdatesGridProps) {
  const [rejectTarget, setRejectTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <Card className="space-y-4">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-accent-text" aria-hidden="true" />
          <h2 className="text-base font-semibold text-ink-primary">
            Team Members
          </h2>
        </div>
        {visibleMemberships.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No team members"
            description="Project members will appear here."
          />
        ) : (
          <div className="divide-y divide-line">
            {visibleMemberships.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <p className="text-sm font-medium text-ink-primary">
                    {m.user?.fullName ?? m.userId}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {formatStatusLabel(m.role)}
                  </p>
                </div>
                <StatusBadge
                  tone={m.status === "active" ? "success" : "neutral"}
                >
                  {m.status}
                </StatusBadge>
              </div>
            ))}
          </div>
        )}

        {canManageProject ? (
          <div className="space-y-4 border-t border-line pt-4">
            <h3 className="text-sm font-semibold text-ink-primary">
              Team Requests &amp; Invite Member
            </h3>
            {pendingRequests.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-medium text-ink-secondary">
                  Pending Join Requests ({pendingRequests.length})
                </p>
                <div className="divide-y divide-line rounded-md border border-line bg-subtle px-3">
                  {pendingRequests.map((reqItem) => (
                    <div
                      key={reqItem.id}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <span className="text-sm font-medium text-ink-primary">
                        {reqItem.user?.fullName ?? reqItem.userId}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          loading={reviewRequestPending}
                          onClick={() => {
                            onApproveRequest(reqItem.id);
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          loading={reviewRequestPending}
                          onClick={() => {
                            setRejectTarget({
                              id: reqItem.id,
                              name: reqItem.user?.fullName ?? reqItem.userId,
                            });
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-2.5">
              <MemberSearchPicker
                mode="single"
                source="lookup"
                lookupScope="members"
                liveSearch
                placeholder="Search by name or email..."
                excludeIds={[...existingMemberIds]}
                label="Invite Club Member"
                selected={selectedInviteMember ? [selectedInviteMember] : []}
                onChange={(next) => {
                  const picked = next[0] ?? null;
                  setSelectedInviteMember(picked);
                  setInviteUserId(picked?.id ?? "");
                }}
              />
              <Button
                size="sm"
                disabled={!inviteUserId}
                loading={invitePending}
                onClick={() => {
                  if (inviteUserId) {
                    onInviteMember(inviteUserId);
                  }
                }}
              >
                Invite
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <Card className="space-y-4 lg:col-span-2">
        <h2 className="text-base font-semibold text-ink-primary">
          Progress Updates
        </h2>
        {myMembership?.status === "active" || isCore ? (
          <div className="space-y-3 rounded-md border border-line bg-subtle p-4">
            <Input
              label="Update Title"
              value={updateTitle}
              onChange={(e) => {
                setUpdateTitle(e.target.value);
              }}
            />
            <Textarea
              label="Details"
              value={updateBody}
              onChange={(e) => {
                setUpdateBody(e.target.value);
              }}
            />
            <Button
              size="sm"
              disabled={
                updateTitle.trim().length < 3 || updateBody.trim().length < 10
              }
              loading={postUpdatePending}
              onClick={onPostUpdate}
            >
              Post Update
            </Button>
          </div>
        ) : null}

        {updates.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No updates posted"
            description="Engineering logs and milestone updates will appear here."
          />
        ) : (
          <div className="space-y-3">
            {updates.map((upd) => (
              <div
                key={upd.id}
                className="rounded-md border border-line bg-surface p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink-primary">
                    {upd.title}
                  </h3>
                  <span className="text-xs text-ink-muted tabular-nums">
                    {formatDateTime(upd.createdAt)}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-ink-secondary">
                  {upd.body}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={rejectTarget !== null}
        title={
          rejectTarget
            ? `Reject join request from ${rejectTarget.name}?`
            : "Reject join request?"
        }
        description="They will not be added to this project team."
        confirmLabel="Reject Request"
        loadingLabel="Rejecting..."
        loading={reviewRequestPending}
        onCancel={() => {
          setRejectTarget(null);
        }}
        onConfirm={() => {
          if (rejectTarget) {
            onRejectRequest(rejectTarget.id);
            setRejectTarget(null);
          }
        }}
      />
    </div>
  );
}
