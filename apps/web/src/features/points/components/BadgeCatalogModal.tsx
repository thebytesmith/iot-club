import { useEffect, useState } from "react";
import type { BadgeDto } from "@iot-club/shared";
import {
  MemberSearchPicker,
  type MemberPickerOption,
} from "../../../components/ui/MemberSearchPicker";
import type { ApiErrorState } from "../../../lib/api-client";
import {
  Button,
  ErrorBanner,
  Input,
  Modal,
  Select,
} from "../../../components/ui/Primitives";

export function CreateBadgeModal({
  open,
  modalError,
  badgeSlug,
  setBadgeSlug,
  badgeName,
  setBadgeName,
  badgeDesc,
  setBadgeDesc,
  badgePoints,
  setBadgePoints,
  badgeCriteria,
  setBadgeCriteria,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  modalError: ApiErrorState | null;
  badgeSlug: string;
  setBadgeSlug: (v: string) => void;
  badgeName: string;
  setBadgeName: (v: string) => void;
  badgeDesc: string;
  setBadgeDesc: (v: string) => void;
  badgePoints: string;
  setBadgePoints: (v: string) => void;
  badgeCriteria: string;
  setBadgeCriteria: (v: string) => void;
  pending: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      confirmOnClose
      hasUnsavedChanges={Boolean(
        badgeSlug.trim() ||
          badgeName.trim() ||
          badgeDesc.trim() ||
          badgeCriteria.trim() ||
          badgePoints !== "25",
      )}
      title="Create Badge"
    >
      {modalError ? (
        <div className="mb-4">
          <ErrorBanner
            message={modalError.message}
            requestId={modalError.requestId}
          />
        </div>
      ) : null}
      <div className="space-y-4">
        <Input
          label="Slug"
          placeholder="pcb-master"
          value={badgeSlug}
          onChange={(e) => {
            setBadgeSlug(e.target.value);
          }}
        />
        <Input
          label="Name"
          value={badgeName}
          onChange={(e) => {
            setBadgeName(e.target.value);
          }}
        />
        <Input
          label="Description"
          value={badgeDesc}
          onChange={(e) => {
            setBadgeDesc(e.target.value);
          }}
        />
        <Input
          label="Bonus Points"
          type="number"
          value={badgePoints}
          onChange={(e) => {
            setBadgePoints(e.target.value);
          }}
        />
        <Input
          label="Criteria Summary"
          value={badgeCriteria}
          onChange={(e) => {
            setBadgeCriteria(e.target.value);
          }}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={pending} onClick={onSubmit}>
            Create Badge
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function AwardBadgeModal({
  open,
  modalError,
  currentUserId,
  badges,
  targetUserId,
  setTargetUserId,
  awardBadgeId,
  setAwardBadgeId,
  awardReason,
  setAwardReason,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  modalError: ApiErrorState | null;
  currentUserId: string | undefined;
  badges: BadgeDto[];
  targetUserId: string;
  setTargetUserId: (v: string) => void;
  awardBadgeId: string;
  setAwardBadgeId: (v: string) => void;
  awardReason: string;
  setAwardReason: (v: string) => void;
  pending: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const [selectedMember, setSelectedMember] =
    useState<MemberPickerOption | null>(null);

  useEffect(() => {
    if (!open || !targetUserId) {
      setSelectedMember(null);
    }
  }, [open, targetUserId]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      confirmOnClose
      hasUnsavedChanges={Boolean(
        targetUserId || awardBadgeId || awardReason.trim(),
      )}
      title="Award Badge"
    >
      {modalError ? (
        <div className="mb-4">
          <ErrorBanner
            message={modalError.message}
            requestId={modalError.requestId}
          />
        </div>
      ) : null}
      <div className="space-y-4">
        <MemberSearchPicker
          mode="single"
          source="directory"
          allowedRoles={["member"]}
          excludeIds={currentUserId ? [currentUserId] : []}
          label="Member"
          selected={selectedMember ? [selectedMember] : []}
          onChange={(next) => {
            const picked = next[0] ?? null;
            setSelectedMember(picked);
            setTargetUserId(picked?.id ?? "");
          }}
        />
        <Select
          label="Badge"
          value={awardBadgeId}
          onChange={(e) => {
            setAwardBadgeId(e.target.value);
          }}
        >
          <option value="">Select badge...</option>
          {badges.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} (+{b.bonusPoints} pts)
            </option>
          ))}
        </Select>
        <Input
          label="Reason"
          value={awardReason}
          onChange={(e) => {
            setAwardReason(e.target.value);
          }}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={
              !targetUserId || !awardBadgeId || awardReason.trim().length < 3
            }
            loading={pending}
            onClick={onSubmit}
          >
            Award Badge
          </Button>
        </div>
      </div>
    </Modal>
  );
}
