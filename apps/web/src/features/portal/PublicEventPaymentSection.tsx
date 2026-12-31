import { useId, useState, type ChangeEvent } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Loader2,
  QrCode,
  Upload,
} from "lucide-react";
import type { EventDto, EventRegistrationDto } from "@iot-club/shared";
import { apiRequest } from "../../lib/api-client";
import { statusTone } from "../../lib/status-tone";
import { validateClientImageFile } from "../../components/media/media-utils";
import { StatusBadge } from "../../components/ui/Primitives";
import { getPaymentStatusDisplay } from "../../utils/paymentStatus";
import { useToast } from "../../components/ui/toast-context";

function buildUpiPayUri(event: EventDto): string | null {
  if (!event.requiresPayment || !event.upiId || event.feeAmount == null) {
    return null;
  }
  const params = new URLSearchParams({
    pa: event.upiId,
    pn: event.bankingName ?? "IoT Club",
    am: String(event.feeAmount),
    cu: "INR",
    tn: event.title.slice(0, 60),
  });
  return `upi://pay?${params.toString()}`;
}

export function PublicEventPaymentInfo({
  event,
  locked = false,
}: {
  event: EventDto;
  locked?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  if (!event.requiresPayment) {
    return null;
  }

  if (locked) {
    return (
      <div className="space-y-2 rounded-md border border-line bg-subtle p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink-primary">
            UPI Payment Details
          </h3>
          {event.feeAmount != null ? (
            <span className="font-mono text-base font-bold text-ink-primary tabular-nums">
              ₹{event.feeAmount}
            </span>
          ) : null}
        </div>
        <p className="text-xs text-ink-secondary">
          Tick the box above to show the payment QR.
        </p>
      </div>
    );
  }

  const upiPayUri = buildUpiPayUri(event);

  const handleCopyUpi = async () => {
    if (!event.upiId) return;
    try {
      await navigator.clipboard.writeText(event.upiId);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4 rounded-md border border-line bg-subtle p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink-primary">
          UPI Payment Details
        </h3>
        {event.feeAmount != null ? (
          <span className="font-mono text-base font-bold text-ink-primary tabular-nums">
            ₹{event.feeAmount}
          </span>
        ) : null}
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {event.paymentQrUrl ? (
          <img
            src={event.paymentQrUrl}
            alt={`UPI QR code for ${event.title}`}
            className="aspect-square h-40 w-40 shrink-0 rounded-md border border-line object-contain p-1"
            style={{ backgroundColor: "var(--bg-qr-canvas)" }}
          />
        ) : (
          <div className="flex aspect-square h-40 w-40 shrink-0 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong bg-surface p-3 text-center text-xs text-ink-muted">
            <QrCode className="h-5 w-5" aria-hidden="true" />
            <span>QR pending</span>
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-2 text-sm">
          {event.bankingName ? (
            <div>
              <span className="text-xs font-medium uppercase text-ink-muted">
                Payee / Banking Name
              </span>
              <p className="font-medium text-ink-primary break-words">
                {event.bankingName}
              </p>
            </div>
          ) : null}

          {event.upiId ? (
            <div>
              <span className="text-xs font-medium uppercase text-ink-muted">
                UPI ID
              </span>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <code className="rounded border border-line bg-surface px-2 py-1 font-mono text-xs text-ink-primary break-all">
                  {event.upiId}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void handleCopyUpi();
                  }}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-primary transition-colors hover:bg-hover"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy UPI
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : null}

          {upiPayUri ? (
            <div className="pt-1">
              <a
                href={upiPayUri}
                className="brutal-btn brutal-btn--secondary inline-flex items-center gap-1.5 text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Pay via UPI App
              </a>
            </div>
          ) : null}
        </div>
      </div>

      {event.paymentInstructions ? (
        <p className="whitespace-pre-line border-t border-line pt-3 text-xs text-ink-secondary">
          {event.paymentInstructions}
        </p>
      ) : null}
    </div>
  );
}

export function RegistrationPaymentStatusCard({
  event,
  registration,
  onUploaded,
}: {
  event: EventDto;
  registration: EventRegistrationDto;
  onUploaded: () => void;
}) {
  const inputId = useId();
  const { showErrorToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const fileError = validateClientImageFile(file);
    if (fileError) {
      setValidationError(fileError);
      return;
    }

    setValidationError(null);
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("screenshot", file);
      await apiRequest<EventRegistrationDto>(
        `/events/${event.id}/registrations/${registration.id}/payment-screenshot`,
        {
          method: "POST",
          body: formData,
          isFormData: true,
        },
      );
      onUploaded();
    } catch (err) {
      showErrorToast(err, "Failed to upload payment screenshot.");
    } finally {
      setBusy(false);
    }
  };

  const paymentDisplay =
    event.requiresPayment && registration.paymentStatus !== "not_required"
      ? getPaymentStatusDisplay(registration.paymentStatus, {
          utrNumber: registration.utrNumber,
          paymentScreenshotUrl: registration.paymentScreenshotUrl,
        })
      : null;

  return (
    <div className="space-y-3 rounded-md border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase text-ink-secondary">
          Your Registration
        </span>
        {paymentDisplay ? (
          <StatusBadge tone={paymentDisplay.tone}>
            {paymentDisplay.label}
          </StatusBadge>
        ) : (
          <StatusBadge tone={statusTone(registration.status)}>
            {registration.status.replace(/_/g, " ")}
          </StatusBadge>
        )}
      </div>

      {event.requiresPayment ? (
        <div className="space-y-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase text-ink-secondary">
              Payment Status
            </span>
            {paymentDisplay ? (
              <StatusBadge tone={paymentDisplay.tone}>
                {paymentDisplay.label}
              </StatusBadge>
            ) : null}
          </div>

          {paymentDisplay && registration.paymentStatus !== "rejected" ? (
            <p className="text-xs text-ink-secondary">
              {paymentDisplay.helperCopy}
            </p>
          ) : null}

          {registration.utrNumber ? (
            <p className="font-mono text-xs text-ink-secondary tabular-nums">
              UPI Transaction ID: {registration.utrNumber}
            </p>
          ) : null}

          {registration.rejectionReason ? (
            <p className="text-xs font-medium text-danger-text">
              Rejection reason: {registration.rejectionReason}
            </p>
          ) : null}

          {registration.adminNote ? (
            <p className="text-xs text-ink-secondary">
              Review note: {registration.adminNote}
            </p>
          ) : null}

          {registration.paymentScreenshotUrl ? (
            <img
              src={registration.paymentScreenshotUrl}
              alt="Uploaded payment screenshot"
              loading="lazy"
              className="max-h-48 w-full rounded-md border border-line bg-subtle object-contain"
            />
          ) : null}

          {registration.paymentStatus !== "confirmed" ? (
            <div className="space-y-2">
              {validationError ? (
                <p role="alert" className="text-xs text-danger-text">
                  {validationError}
                </p>
              ) : null}
              <label
                htmlFor={inputId}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-subtle px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-hover ${
                  busy ? "pointer-events-none opacity-60" : ""
                }`}
              >
                {busy ? (
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : registration.paymentScreenshotUrl ? (
                  <Upload className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {busy
                    ? "Uploading..."
                    : registration.paymentScreenshotUrl
                      ? "Replace Payment Screenshot"
                      : "Upload Payment Screenshot"}
                </span>
              </label>
              <input
                id={inputId}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={(e) => {
                  void handleFileChange(e);
                }}
                className="sr-only"
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
