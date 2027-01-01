import type {
  HackathonDto,
  HackathonStatus,
  HackathonSubmissionDto,
} from "@iot-club/shared";
import { Button, Modal } from "../../../components/ui/Primitives";
import {
  PaymentVerificationModals,
  type PaymentVerificationRow,
} from "../../events/components/PaymentVerificationModal";
import {
  HackathonFormModal,
  type HackathonFormPayload,
} from "./HackathonFormModal";
import { HackathonEvaluateModal } from "./HackathonJudgesPanel";

interface HackathonDetailModalsProps {
  hackathon: HackathonDto;
  evalTarget: HackathonSubmissionDto | null;
  evalScores: Record<string, string>;
  setEvalScores: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  evalFeedback: string;
  setEvalFeedback: (v: string) => void;
  evaluating: boolean;
  onCloseEval: () => void;
  onSubmitEval: () => void;
  screenshotTarget: PaymentVerificationRow | null;
  onCloseScreenshot: () => void;
  onPrevScreenshot: (() => void) | undefined;
  onNextScreenshot: (() => void) | undefined;
  confirmTarget: PaymentVerificationRow | null;
  onCloseConfirm: () => void;
  onConfirmPayment: (teamId: string) => void;
  rejectTarget: PaymentVerificationRow | null;
  rejectReason: string;
  setRejectReason: (v: string) => void;
  paymentActionPending: boolean;
  onCloseReject: () => void;
  onConfirmReject: (teamId: string, reason: string) => void;
  holdTarget: PaymentVerificationRow | null;
  holdNote: string;
  setHoldNote: (v: string) => void;
  onCloseHold: () => void;
  onConfirmHold: (teamId: string, note: string) => void;
  deleteOpen: boolean;
  onCloseDelete: () => void;
  deletePending: boolean;
  onConfirmDelete: () => void;
  pendingPhase: HackathonStatus | null;
  onClosePhase: () => void;
  transitionPending: boolean;
  onConfirmPhase: (phase: HackathonStatus) => void;
  editOpen: boolean;
  editPending: boolean;
  editError: { message: string; requestId?: string } | null;
  onCloseEdit: () => void;
  onQrUpdated: () => void;
  onSubmitEdit: (payload: HackathonFormPayload) => void;
}

export function HackathonDetailModals({
  hackathon,
  evalTarget,
  evalScores,
  setEvalScores,
  evalFeedback,
  setEvalFeedback,
  evaluating,
  onCloseEval,
  onSubmitEval,
  screenshotTarget,
  onCloseScreenshot,
  onPrevScreenshot,
  onNextScreenshot,
  confirmTarget,
  onCloseConfirm,
  onConfirmPayment,
  rejectTarget,
  rejectReason,
  setRejectReason,
  paymentActionPending,
  onCloseReject,
  onConfirmReject,
  holdTarget,
  holdNote,
  setHoldNote,
  onCloseHold,
  onConfirmHold,
  deleteOpen,
  onCloseDelete,
  deletePending,
  onConfirmDelete,
  pendingPhase,
  onClosePhase,
  transitionPending,
  onConfirmPhase,
  editOpen,
  editPending,
  editError,
  onCloseEdit,
  onQrUpdated,
  onSubmitEdit,
}: HackathonDetailModalsProps) {
  return (
    <>
      <HackathonEvaluateModal
        evalTarget={evalTarget}
        rubric={hackathon.rubric}
        evalScores={evalScores}
        setEvalScores={setEvalScores}
        evalFeedback={evalFeedback}
        setEvalFeedback={setEvalFeedback}
        evaluating={evaluating}
        onClose={onCloseEval}
        onSubmit={onSubmitEval}
      />

      <PaymentVerificationModals
        entityNoun="team leader"
        referenceLabel="UPI Reference Number"
        screenshotTarget={screenshotTarget}
        onCloseScreenshot={onCloseScreenshot}
        onPrevScreenshot={onPrevScreenshot}
        onNextScreenshot={onNextScreenshot}
        confirmTarget={confirmTarget}
        onCloseConfirm={onCloseConfirm}
        onConfirmPayment={onConfirmPayment}
        rejectTarget={rejectTarget}
        rejectReason={rejectReason}
        setRejectReason={setRejectReason}
        actionPending={paymentActionPending}
        onCloseReject={onCloseReject}
        onConfirmReject={onConfirmReject}
        holdTarget={holdTarget}
        holdNote={holdNote}
        setHoldNote={setHoldNote}
        onCloseHold={onCloseHold}
        onConfirmHold={onConfirmHold}
      />

      <Modal
        open={deleteOpen}
        onClose={onCloseDelete}
        title="Delete Draft Hackathon"
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-secondary">
            This permanently deletes the draft hackathon and cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onCloseDelete}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deletePending}
              onClick={onConfirmDelete}
            >
              Confirm Delete Draft
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={pendingPhase !== null}
        onClose={onClosePhase}
        title="Confirm Hackathon Phase Change"
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-secondary">
            {pendingPhase === "cancelled" ? (
              "Cancel this hackathon? Registration and participation will be disabled. You can republish it later."
            ) : hackathon.status === "cancelled" &&
              pendingPhase === "registration_open" ? (
              "Republish this hackathon and reopen registration?"
            ) : (
              <>
                Change hackathon phase from{" "}
                <strong className="capitalize text-ink-primary">
                  {hackathon.status.replace(/_/g, " ")}
                </strong>{" "}
                to{" "}
                <strong className="capitalize text-ink-primary">
                  {pendingPhase?.replace(/_/g, " ")}
                </strong>
                ?
              </>
            )}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClosePhase}>
              Cancel
            </Button>
            <Button
              loading={transitionPending}
              onClick={() => {
                if (pendingPhase) onConfirmPhase(pendingPhase);
              }}
            >
              {hackathon.status === "cancelled" &&
              pendingPhase === "registration_open"
                ? "Republish Hackathon"
                : pendingPhase === "cancelled"
                  ? "Cancel Hackathon"
                  : "Confirm Phase Change"}
            </Button>
          </div>
        </div>
      </Modal>

      <HackathonFormModal
        open={editOpen}
        mode="edit"
        initial={hackathon}
        submitting={editPending}
        error={editError}
        onClose={onCloseEdit}
        onQrUpdated={onQrUpdated}
        onBannerUpdated={onQrUpdated}
        onSubmit={onSubmitEdit}
      />
    </>
  );
}
