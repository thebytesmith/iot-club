import { useEffect, useRef, type ReactNode } from "react";
import { CheckCircle2, X } from "lucide-react";
import {
  hasSpecificEligibility,
  isDepartmentAllowed,
  UPI_REFERENCE_ERROR,
  UPI_REFERENCE_REGEX,
  type EventDto,
  type EventRegistrationDto,
  type UserPublicDto,
} from "@iot-club/shared";
import type { UseFormSetError } from "react-hook-form";
import { Button, Modal } from "../../components/ui/Primitives";
import {
  buildCleanCustomAnswersPayload,
  validateCustomAnswersClient,
} from "./components/event-extended-state";
import type { ParticipateFormValues } from "./EventParticipationFields";

export function validateAndBuildParticipationPayload(params: {
  event: EventDto;
  user: UserPublicDto | null;
  values: ParticipateFormValues;
  isCompetition: boolean;
  screenshotFile: File | null;
  customAnswers: Record<string, string | boolean>;
  eligibilityConfirmed?: boolean;
  setError: UseFormSetError<ParticipateFormValues>;
  setScreenshotError: (msg: string | null) => void;
  setCustomErrors: (errors: Record<string, string>) => void;
}): ParticipateFormValues {
  const {
    event,
    user,
    values,
    isCompetition,
    screenshotFile,
    customAnswers,
    eligibilityConfirmed,
    setError,
    setScreenshotError,
    setCustomErrors,
  } = params;

  if (!user) {
    if (!values.fullName || values.fullName.trim().length < 2) {
      setError("fullName", {
        message: "Please enter your full name (min 2 characters).",
      });
      throw new Error("Please enter your full name.");
    }
    if (!values.email || !values.email.trim()) {
      setError("email", { message: "Please enter your email address." });
      throw new Error("Please enter your email address.");
    }
    if (!values.password || values.password.trim().length < 10) {
      setError("password", {
        message: "Create a password (minimum 10 characters).",
      });
      throw new Error(
        "Please create a password (minimum 10 characters) to access your Participant Dashboard.",
      );
    }
  }

  const allowedDepartments = event.allowedDepartments ?? [];
  const resolvedDepartment =
    allowedDepartments.length === 1
      ? allowedDepartments[0]
      : (values.organization?.trim() ?? "");

  if (
    allowedDepartments.length > 0 &&
    !isDepartmentAllowed(resolvedDepartment, allowedDepartments)
  ) {
    setError("organization", {
      message: "Please select an allowed department.",
    });
    throw new Error("Please select an allowed department.");
  }

  if (hasSpecificEligibility(event) && !eligibilityConfirmed) {
    throw new Error("Please tick the confirmation box before registering.");
  }

  const trimmedUtr = values.utrNumber?.trim() ?? "";
  if (event.requiresPayment) {
    let hasPaymentValidationError = false;
    if (!values.nonRefundableAccepted) {
      setError("nonRefundableAccepted", {
        message:
          "You must acknowledge that paid registrations are non-refundable and cannot be cancelled.",
      });
      hasPaymentValidationError = true;
    }
    if (!UPI_REFERENCE_REGEX.test(trimmedUtr)) {
      setError("utrNumber", { message: UPI_REFERENCE_ERROR });
      hasPaymentValidationError = true;
    }
    if (!screenshotFile) {
      setScreenshotError("Payment screenshot is required for paid events.");
      hasPaymentValidationError = true;
    }
    if (hasPaymentValidationError) {
      throw new Error(
        "Please complete all required payment verification fields.",
      );
    }
  }

  const nextCustomErrors = validateCustomAnswersClient(
    event.registrationFields,
    customAnswers,
  );
  if (Object.keys(nextCustomErrors).length > 0) {
    setCustomErrors(nextCustomErrors);
    throw new Error("Please complete all required custom registration fields.");
  }
  setCustomErrors({});
  const cleanedCustomAnswers = buildCleanCustomAnswersPayload(
    event.registrationFields,
    customAnswers,
  );

  return {
    ...(user
      ? {}
      : {
          fullName: values.fullName,
          email: values.email,
          ...(values.password ? { password: values.password } : {}),
        }),
    ...(values.phone ? { phone: values.phone } : {}),
    ...(resolvedDepartment ? { organization: resolvedDepartment } : {}),
    ...(hasSpecificEligibility(event) && eligibilityConfirmed
      ? { eligibilityConfirmed: true }
      : {}),
    ...(values.enrollmentNumber
      ? { enrollmentNumber: values.enrollmentNumber }
      : {}),
    ...(event.requiresPayment
      ? { utrNumber: trimmedUtr, nonRefundableAccepted: true }
      : {}),
    ...(isCompetition
      ? {
          participationMode: values.participationMode ?? "solo",
          ...(values.teamName ? { teamName: values.teamName } : {}),
          ...(values.projectIdea ? { projectIdea: values.projectIdea } : {}),
        }
      : {
          ...(values.notes ? { notes: values.notes } : {}),
        }),
    ...(cleanedCustomAnswers ? { customAnswers: cleanedCustomAnswers } : {}),
  };
}

export function EventParticipationSuccessCard({
  event,
  registration,
  theme,
  postRegLabel,
  onNavigateToEvent,
  onClose,
}: {
  event: EventDto;
  registration: EventRegistrationDto;
  theme: "dashboard" | "portal";
  postRegLabel: string;
  onNavigateToEvent: () => void;
  onClose: () => void;
}) {
  return (
    <div className="space-y-4">
      <div
        className={
          theme === "portal"
            ? "apply-card__status"
            : "flex items-start gap-3 rounded-md border border-success-border bg-success-bg p-4 text-sm text-success-text"
        }
        role="status"
      >
        <div className="flex items-start gap-2.5">
          <CheckCircle2
            className="mt-0.5 h-5 w-5 shrink-0"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold">
              Participation {registration.status}!
            </p>
            <p>
              You are {registration.status} for <strong>{event.title}</strong>.
            </p>
            {event.postRegistrationMessage ? (
              <p className="pt-1 text-xs">{event.postRegistrationMessage}</p>
            ) : null}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {theme === "portal" ? (
          <>
            <button
              type="button"
              className="brutal-btn"
              onClick={onNavigateToEvent}
            >
              {postRegLabel}
            </button>
            <button
              type="button"
              className="brutal-btn brutal-btn--secondary"
              onClick={onClose}
            >
              Done
            </button>
          </>
        ) : (
          <>
            <Button onClick={onNavigateToEvent}>{postRegLabel}</Button>
            <Button variant="secondary" onClick={onClose}>
              Done
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export function EventParticipationPortalDialog({
  modalTitle,
  portalConfirmCloseOpen,
  onRequestClose,
  onCancelConfirm,
  onConfirmClose,
  children,
}: {
  modalTitle: string;
  portalConfirmCloseOpen: boolean;
  onRequestClose: () => void;
  onCancelConfirm: () => void;
  onConfirmClose: () => void;
  children: ReactNode;
}) {
  const scrimMouseDownRef = useRef(false);
  const keepEditingRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!portalConfirmCloseOpen) return undefined;
    const rafId = window.requestAnimationFrame(() => {
      keepEditingRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [portalConfirmCloseOpen]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (portalConfirmCloseOpen) {
          e.stopPropagation();
          onCancelConfirm();
          return;
        }
        onRequestClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
    };
  }, [portalConfirmCloseOpen, onCancelConfirm, onRequestClose]);

  return (
    <>
      <div
        className="portal-brutal-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-hidden={portalConfirmCloseOpen || undefined}
        aria-labelledby="portal-participate-title"
        onMouseDown={(e) => {
          scrimMouseDownRef.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const startedOnScrim = scrimMouseDownRef.current;
          scrimMouseDownRef.current = false;
          if (startedOnScrim && e.target === e.currentTarget) {
            onRequestClose();
          }
        }}
      >
        <div className="portal-brutal-modal">
          <div className="portal-brutal-modal__head">
            <h2
              id="portal-participate-title"
              className="portal-brutal-modal__title"
            >
              {modalTitle}
            </h2>
            <button
              type="button"
              className="portal-brutal-modal__close"
              onClick={onRequestClose}
              aria-label="Close participation form"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      </div>
      <Modal
        open={portalConfirmCloseOpen}
        onClose={onCancelConfirm}
        title="Discard unsaved changes?"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              ref={keepEditingRef}
              variant="secondary"
              onClick={onCancelConfirm}
            >
              Keep Editing
            </Button>
            <Button variant="danger" onClick={onConfirmClose}>
              Discard Changes
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-secondary">
          You have edits that haven&apos;t been saved yet.
        </p>
      </Modal>
    </>
  );
}
