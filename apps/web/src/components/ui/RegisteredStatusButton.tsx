import { AlertCircle, Check, Clock, Flag } from "lucide-react";
import type { PaymentStatus } from "@iot-club/shared";

/**
 * Disabled status button rendered when the current user is already registered
 * for an event or hackathon, keeping payment verification states distinct.
 */
export function RegisteredStatusButton({
  requiresPayment = false,
  paymentStatus,
  size = "md",
  className = "",
}: {
  requiresPayment?: boolean;
  paymentStatus?: PaymentStatus | undefined;
  size?: "sm" | "md";
  className?: string;
}) {
  const sizeClasses =
    size === "sm"
      ? "min-h-11 sm:min-h-9 px-3 py-1.5 text-sm"
      : "min-h-11 px-4 py-2 text-sm";

  if (
    requiresPayment &&
    (paymentStatus === "pending_verification" ||
      paymentStatus === "awaiting_screenshot")
  ) {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        className={`inline-flex cursor-default items-center justify-center gap-1.5 rounded-md border border-info-border bg-info-bg font-medium text-info-text ${sizeClasses} ${className}`.trim()}
      >
        <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Pending Verification</span>
      </button>
    );
  }

  if (requiresPayment && paymentStatus === "rejected") {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        className={`inline-flex cursor-default items-center justify-center gap-1.5 rounded-md border border-danger-border bg-danger-bg font-medium text-danger-text ${sizeClasses} ${className}`.trim()}
      >
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Action Required</span>
      </button>
    );
  }

  if (requiresPayment && paymentStatus === "flagged_hold") {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        className={`inline-flex cursor-default items-center justify-center gap-1.5 rounded-md border border-warning-border bg-warning-bg font-medium text-warning-text ${sizeClasses} ${className}`.trim()}
      >
        <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>On Hold</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      className={`inline-flex cursor-default items-center justify-center gap-1.5 rounded-md border border-success-border bg-success-bg font-medium text-success-text ${sizeClasses} ${className}`.trim()}
    >
      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Registered</span>
    </button>
  );
}
