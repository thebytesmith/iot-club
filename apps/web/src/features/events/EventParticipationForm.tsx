import { useEffect, useId, useState, type ChangeEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  hasSpecificEligibility,
  participateInEventSchema,
  type EventDto,
  type EventRegistrationDto,
  type UserPublicDto,
} from "@iot-club/shared";
import {
  apiRequest,
  setAccessToken,
} from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { scrollToFirstFormError } from "../../lib/form-errors";
import { compressImageFile } from "../../lib/image-compress";
import { validateClientImageFile } from "../../components/media/media-utils";
import { OfflineBanner } from "../../components/ui/OfflineBanner";
import {
  EligibilityBanner,
  EligibilityConfirmBox,
} from "../../components/ui/EligibilityConfirmBox";
import { MembersOnlyNotice } from "../../components/ui/MembersOnlyNotice";
import {
  Button,
  Modal,
  ModalCancelButton,
  StatusBadge,
} from "../../components/ui/Primitives";
import { useToast } from "../../components/ui/toast-context";
import { CustomRegistrationFieldsInput } from "./components/CustomRegistrationFieldsInput";
import {
  EventParticipationPortalDialog,
  EventParticipationSuccessCard,
  validateAndBuildParticipationPayload,
} from "./EventParticipationChrome";
import {
  EventParticipationDetailFields,
  EventParticipationPaymentFields,
  type ParticipateFormValues,
} from "./EventParticipationFields";

type ParticipateValues = ParticipateFormValues;

interface ParticipateResponse {
  registration: EventRegistrationDto;
  accessToken?: string;
  user?: UserPublicDto;
}

export function EventParticipationModal({
  event,
  open,
  onClose,
  theme = "dashboard",
}: {
  event: EventDto | null;
  open: boolean;
  onClose: () => void;
  theme?: "dashboard" | "portal";
}) {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showErrorToast } = useToast();
  const screenshotInputId = useId();
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(
    null,
  );
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [submittedReg, setSubmittedReg] = useState<EventRegistrationDto | null>(
    null,
  );
  const [customAnswers, setCustomAnswers] = useState<
    Record<string, string | boolean>
  >({});
  const [customErrors, setCustomErrors] = useState<Record<string, string>>({});
  const [portalConfirmCloseOpen, setPortalConfirmCloseOpen] = useState(false);
  const [eligibilityConfirmed, setEligibilityConfirmed] = useState(false);

  const needsEligibilityConfirm = event ? hasSpecificEligibility(event) : false;
  const isMembersOnlyBlocked = Boolean(
    event && event.eligibility === "members_only" && user?.role !== "member",
  );

  useEffect(() => {
    if (!screenshotFile) {
      setScreenshotPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(screenshotFile);
    setScreenshotPreview(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [screenshotFile]);

  const isCompetition = event?.type === "competition";

  const form = useForm<ParticipateValues>({
    resolver: zodResolver(participateInEventSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      organization: "",
      enrollmentNumber: "",
      participationMode: "solo",
      teamName: "",
      projectIdea: "",
      notes: "",
      utrNumber: "",
      nonRefundableAccepted: false,
    },
  });

  const participationMode = form.watch("participationMode");
  const nonRefundableAccepted = Boolean(form.watch("nonRefundableAccepted"));

  const participateMutation = useMutation({
    mutationFn: async (values: ParticipateValues) => {
      if (!event) {
        throw new Error("No event selected");
      }
      const payload = validateAndBuildParticipationPayload({
        event,
        user,
        values,
        isCompetition,
        screenshotFile,
        customAnswers,
        eligibilityConfirmed,
        setError: form.setError,
        setScreenshotError,
        setCustomErrors,
      });

      let res: { data: ParticipateResponse };
      if (event.requiresPayment && screenshotFile) {
        const formData = new FormData();
        formData.append("payload", JSON.stringify(payload));
        formData.append("screenshot", screenshotFile);
        res = await apiRequest<ParticipateResponse>(
          `/events/${event.id}/participate`,
          {
            method: "POST",
            body: formData,
            isFormData: true,
          },
        );
      } else {
        res = await apiRequest<ParticipateResponse>(
          `/events/${event.id}/participate`,
          {
            method: "POST",
            body: payload,
          },
        );
      }

      if (res.data.accessToken && res.data.user) {
        setAccessToken(res.data.accessToken);
        setUser(res.data.user);
      }

      return res;
    },
    onSuccess: (res) => {
      setSubmittedReg(res.data.registration);
      setScreenshotFile(null);
      setScreenshotError(null);
      void queryClient.invalidateQueries({ queryKey: ["events"] });
      void queryClient.invalidateQueries({ queryKey: ["event", event?.id] });
      void queryClient.invalidateQueries({ queryKey: ["registrations", "me"] });
    },
    onError: (err) => {
      showErrorToast(err, "Failed to submit participation.");
    },
  });

  const handleScreenshotSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const validationError = validateClientImageFile(file);
    if (validationError) {
      setScreenshotError(validationError);
      return;
    }
    setScreenshotError(null);
    void compressImageFile(file).then((compressed) => {
      setScreenshotFile(compressed);
    });
  };

  const handleClose = () => {
    setPortalConfirmCloseOpen(false);
    setSubmittedReg(null);
    setScreenshotFile(null);
    setScreenshotError(null);
    setCustomAnswers({});
    setCustomErrors({});
    form.reset();
    onClose();
  };

  const hasUnsavedChanges = Boolean(
    form.formState.isDirty ||
      screenshotFile ||
      Object.keys(customAnswers).length > 0,
  );
  const requestPortalClose = () => {
    if (hasUnsavedChanges && !submittedReg) {
      setPortalConfirmCloseOpen(true);
      return;
    }
    handleClose();
  };

  if (!event || !open) return null;

  const modalTitle = isCompetition
    ? `Competition Participation - ${event.title}`
    : `Session Participation - ${event.title}`;

  const postRegLabel =
    event.type === "workshop"
      ? "Go to Workshop"
      : event.requiresPayment
        ? "Go to Paid Session"
        : `View ${event.title}`;
  const postRegUrl = `/events/${event.slug}`;

  const formContent = submittedReg ? (
    <EventParticipationSuccessCard
      event={event}
      registration={submittedReg}
      theme={theme}
      postRegLabel={postRegLabel}
      onNavigateToEvent={() => {
        handleClose();
        void navigate(postRegUrl);
      }}
      onClose={handleClose}
    />
  ) : isMembersOnlyBlocked ? (
    <MembersOnlyNotice
      redirectTo={`/events/${event.slug}`}
      variant={theme}
    />
  ) : (
    <form
      onSubmit={form.handleSubmit(
        (values) => {
          participateMutation.mutate(values);
        },
        (errors) => {
          scrollToFirstFormError(errors);
        },
      )}
      className="space-y-4"
      noValidate
    >
      <OfflineBanner />
      {needsEligibilityConfirm ? <EligibilityBanner item={event} /> : null}
      <div
        className={
          theme === "portal"
            ? "flex flex-wrap items-center gap-2 border-2 border-dark bg-surface px-3 py-2 font-mono text-xs"
            : "flex flex-wrap items-center gap-2 rounded-md border border-line bg-subtle px-3 py-2 text-xs text-ink-secondary"
        }
      >
        <span
          className={
            theme === "portal"
              ? `brutal-pill ${isCompetition ? "brutal-pill--yellow" : "brutal-pill--teal"}`
              : undefined
          }
        >
          {theme === "portal" ? (
            isCompetition ? (
              "Competition Form"
            ) : (
              `${event.type} Form`
            )
          ) : (
            <StatusBadge tone={isCompetition ? "accent" : "info"}>
              {isCompetition ? "Competition Form" : `${event.type} Form`}
            </StatusBadge>
          )}
        </span>
        <span>
          {user
            ? `Signed in as ${user.fullName} (${user.role})`
            : "Visitor / Non-member registration"}
        </span>
      </div>

      <EventParticipationDetailFields
        user={user}
        isCompetition={isCompetition}
        participationMode={participationMode}
        eligibility={event.eligibility}
        allowedDepartments={event.allowedDepartments}
        form={form}
      />

      <CustomRegistrationFieldsInput
        fields={event.registrationFields}
        values={customAnswers}
        errors={customErrors}
        theme={theme}
        onChange={(key, value) => {
          setCustomAnswers((prev) => ({ ...prev, [key]: value }));
          setCustomErrors((prev) => {
            if (!prev[key]) return prev;
            return Object.fromEntries(
              Object.entries(prev).filter(([k]) => k !== key),
            );
          });
        }}
      />

      {needsEligibilityConfirm ? (
        <EligibilityConfirmBox
          item={event}
          checked={eligibilityConfirmed}
          onChange={setEligibilityConfirmed}
          disabled={participateMutation.isPending}
        />
      ) : null}

      {event.requiresPayment ? (
        <EventParticipationPaymentFields
          event={event}
          form={form}
          screenshotInputId={screenshotInputId}
          screenshotFile={screenshotFile}
          screenshotPreview={screenshotPreview}
          screenshotError={screenshotError}
          onScreenshotSelect={handleScreenshotSelect}
          onClearScreenshot={() => {
            setScreenshotFile(null);
            setScreenshotError(null);
          }}
          locked={needsEligibilityConfirm && !eligibilityConfirmed}
        />
      ) : null}

      {!user ? (
        <p className="text-xs text-ink-secondary">
          Already have a member or participant account?{" "}
          <Link
            to="/login"
            onClick={handleClose}
            className="font-medium text-accent-text hover:underline"
          >
            Sign in first
          </Link>
          .
        </p>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        {theme === "portal" ? (
          <>
            <button
              type="button"
              className="brutal-btn brutal-btn--secondary"
              onClick={requestPortalClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="brutal-btn"
              disabled={
                participateMutation.isPending ||
                (needsEligibilityConfirm && !eligibilityConfirmed) ||
                (event.requiresPayment && !nonRefundableAccepted)
              }
            >
              {participateMutation.isPending
                ? event.requiresPayment && screenshotFile
                  ? "Uploading…"
                  : "Submitting…"
                : isCompetition
                  ? "Submit Competition Entry"
                  : "Register for Session"}
            </button>
          </>
        ) : (
          <>
            <ModalCancelButton fallbackClose={handleClose} />
            <Button
              type="submit"
              disabled={
                participateMutation.isPending ||
                (needsEligibilityConfirm && !eligibilityConfirmed) ||
                (event.requiresPayment && !nonRefundableAccepted)
              }
              loading={participateMutation.isPending}
            >
              {participateMutation.isPending
                ? event.requiresPayment && screenshotFile
                  ? "Uploading…"
                  : "Submitting…"
                : isCompetition
                  ? "Submit Competition Entry"
                  : "Register for Session"}
            </Button>
          </>
        )}
      </div>
    </form>
  );

  if (theme === "portal") {
    return (
      <EventParticipationPortalDialog
        modalTitle={modalTitle}
        portalConfirmCloseOpen={portalConfirmCloseOpen}
        onRequestClose={requestPortalClose}
        onCancelConfirm={() => {
          setPortalConfirmCloseOpen(false);
        }}
        onConfirmClose={handleClose}
      >
        {formContent}
      </EventParticipationPortalDialog>
    );
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      confirmOnClose
      hasUnsavedChanges={hasUnsavedChanges && !submittedReg}
      title={modalTitle}
    >
      {formContent}
    </Modal>
  );
}
