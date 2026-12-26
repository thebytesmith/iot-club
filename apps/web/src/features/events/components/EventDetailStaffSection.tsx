import type {
  EventDto,
  EventRegistrationDto,
  EventStatus,
  UserRole,
} from "@iot-club/shared";
import { Button, Card } from "../../../components/ui/Primitives";
import { AttendanceRosterPanel } from "./AttendanceRosterPanel";
import { PaymentVerificationQueue } from "./PaymentVerificationQueue";
import { QrCheckInPanel, type QrScanFeedback } from "./QrCheckInPanel";

interface EventDetailStaffSectionProps {
  event: EventDto;
  userRole: UserRole | undefined;
  canManageBanner: boolean;
  isStaffRole: boolean;
  transitionPending: boolean;
  deletePending: boolean;
  roster: EventRegistrationDto[] | undefined;
  rosterLoading: boolean;
  presentUserIds: Set<string>;
  qrScanInput: string;
  setQrScanInput: (value: string) => void;
  qrCheckingIn: boolean;
  scanFeedback: QrScanFeedback | null;
  outOfWindowToken: string | null;
  onCancelOutOfWindow: () => void;
  onQrCheckIn: (token: string, reason?: string) => void;
  verifyPaymentPending: boolean;
  resendConfirmationPending: boolean;
  onConfirmPayment: (registrationId: string) => void;
  onOpenRejectPayment: (reg: EventRegistrationDto) => void;
  onOpenHoldPayment: (reg: EventRegistrationDto) => void;
  onResendConfirmation: (registrationId: string) => void;
  onPreviewScreenshot: (reg: EventRegistrationDto) => void;
  walkInUserId: string;
  setWalkInUserId: (value: string) => void;
  walkInPending: boolean;
  onWalkIn: (userId: string) => void;
  onCsvExport: () => void;
  markingAttendance: boolean;
  onMarkPresent: (userId: string) => void;
  onOpenRevoke: (target: { userId: string; name: string }) => void;
  onOpenEdit: () => void;
  onPendingStatus: (status: EventStatus) => void;
  onOpenDeleteDraft: () => void;
}

export function EventDetailStaffSection({
  event,
  userRole,
  canManageBanner,
  isStaffRole,
  transitionPending,
  deletePending,
  roster,
  rosterLoading,
  presentUserIds,
  qrScanInput,
  setQrScanInput,
  qrCheckingIn,
  scanFeedback,
  outOfWindowToken,
  onCancelOutOfWindow,
  onQrCheckIn,
  verifyPaymentPending,
  resendConfirmationPending,
  onConfirmPayment,
  onOpenRejectPayment,
  onOpenHoldPayment,
  onResendConfirmation,
  onPreviewScreenshot,
  walkInUserId,
  setWalkInUserId,
  walkInPending,
  onWalkIn,
  onCsvExport,
  markingAttendance,
  onMarkPresent,
  onOpenRevoke,
  onOpenEdit,
  onPendingStatus,
  onOpenDeleteDraft,
}: EventDetailStaffSectionProps) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <h2 className="text-base font-semibold text-ink-primary">
          Organizer Controls
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {canManageBanner ? (
            <Button variant="secondary" size="sm" onClick={onOpenEdit}>
              Edit Event
            </Button>
          ) : null}
          {event.status === "draft" ? (
            <>
              <Button
                size="sm"
                loading={transitionPending}
                onClick={() => {
                  onPendingStatus("published");
                }}
              >
                Publish Event
              </Button>
              {userRole === "admin" ? (
                <Button
                  variant="danger"
                  size="sm"
                  loading={deletePending}
                  onClick={onOpenDeleteDraft}
                >
                  Delete Draft
                </Button>
              ) : null}
            </>
          ) : null}
          {event.status === "published" ? (
            <>
              <Button
                size="sm"
                loading={transitionPending}
                onClick={() => {
                  onPendingStatus("completed");
                }}
              >
                Mark Completed
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={transitionPending}
                onClick={() => {
                  onPendingStatus("cancelled");
                }}
              >
                Cancel Event
              </Button>
            </>
          ) : null}
          {event.status === "completed" ? (
            <Button
              variant="secondary"
              size="sm"
              loading={transitionPending}
              onClick={() => {
                onPendingStatus("archived");
              }}
            >
              Archive
            </Button>
          ) : null}
          {event.status === "cancelled" ? (
            <Button
              size="sm"
              loading={transitionPending}
              onClick={() => {
                onPendingStatus("published");
              }}
            >
              Republish Event
            </Button>
          ) : null}
        </div>
      </div>

      <QrCheckInPanel
        qrScanInput={qrScanInput}
        setQrScanInput={setQrScanInput}
        checkingIn={qrCheckingIn}
        scanFeedback={scanFeedback}
        outOfWindowToken={outOfWindowToken}
        onCancelOutOfWindow={onCancelOutOfWindow}
        onCheckIn={onQrCheckIn}
      />

      {isStaffRole && event.requiresPayment ? (
        <PaymentVerificationQueue
          feeAmount={event.feeAmount}
          roster={roster}
          rosterLoading={rosterLoading}
          actionPending={verifyPaymentPending || resendConfirmationPending}
          onConfirmPayment={onConfirmPayment}
          onOpenReject={onOpenRejectPayment}
          onOpenHold={onOpenHoldPayment}
          onResendConfirmation={onResendConfirmation}
          onPreviewScreenshot={onPreviewScreenshot}
        />
      ) : null}

      <AttendanceRosterPanel
        eventSlug={event.slug}
        walkInUserId={walkInUserId}
        setWalkInUserId={setWalkInUserId}
        walkInPending={walkInPending}
        onWalkIn={onWalkIn}
        onCsvExport={onCsvExport}
        roster={roster}
        rosterLoading={rosterLoading}
        presentUserIds={presentUserIds}
        markingAttendance={markingAttendance}
        onMarkPresent={onMarkPresent}
        onOpenRevoke={onOpenRevoke}
      />
    </Card>
  );
}
