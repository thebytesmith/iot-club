import { useEffect, useState } from "react";
import type { UserRole } from "@iot-club/shared";
import type { ApiErrorState } from "../../../lib/api-client";
import {
  MemberSearchPicker,
  type MemberPickerOption,
} from "../../../components/ui/MemberSearchPicker";
import {
  Button,
  ErrorBanner,
  Input,
  Modal,
} from "../../../components/ui/Primitives";

export function PointsAdjustmentModal({
  open,
  modalError,
  currentUserId,
  currentUserRole,
  targetUserId,
  setTargetUserId,
  delta,
  setDelta,
  reason,
  setReason,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  modalError: ApiErrorState | null;
  currentUserId: string | undefined;
  currentUserRole: UserRole | undefined;
  targetUserId: string;
  setTargetUserId: (id: string) => void;
  delta: string;
  setDelta: (delta: string) => void;
  reason: string;
  setReason: (reason: string) => void;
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
        targetUserId || delta !== "10" || reason.trim(),
      )}
      title="Manual Point Adjustment"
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
        <Input
          label="Points Delta"
          type="number"
          hint={
            currentUserRole === "core"
              ? "Core members capped at ±100 points"
              : "Positive or negative non-zero integer"
          }
          value={delta}
          onChange={(e) => {
            setDelta(e.target.value);
          }}
        />
        <Input
          label="Reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
          }}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!targetUserId || reason.trim().length < 3}
            loading={pending}
            onClick={onSubmit}
          >
            Record Transaction
          </Button>
        </div>
      </div>
    </Modal>
  );
}
