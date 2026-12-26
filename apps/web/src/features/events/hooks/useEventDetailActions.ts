import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import type {
  AttendanceDto,
  EventDto,
  EventRegistrationDto,
  EventStatus,
} from "@iot-club/shared";
import {
  ApiClientError,
  apiRequest,
  downloadCsvFile,
} from "../../../lib/api-client";
import { buildCsvFilename } from "../../../lib/csv-export";
import { useToast } from "../../../components/ui/toast-context";
import type { QrScanFeedback } from "../components/QrCheckInPanel";

interface UseEventDetailActionsParams {
  id: string | undefined;
  eventSlug: string | undefined;
  roster: EventRegistrationDto[] | undefined;
  cancelReason: string;
  setCancelModalOpen: (open: boolean) => void;
  setCancelReason: (val: string) => void;
  setPendingEventStatus: (status: EventStatus | null) => void;
  setEditModalOpen: (open: boolean) => void;
  setMarkReasonTarget: (target: { userId: string; name: string } | null) => void;
  setMarkReason: (val: string) => void;
  setWalkInUserId: (val: string) => void;
  setRevokeTarget: (target: { userId: string; name: string } | null) => void;
  setRevokeReason: (val: string) => void;
  setRejectPaymentTarget: (target: EventRegistrationDto | null) => void;
  setRejectPaymentReason: (val: string) => void;
  setHoldPaymentTarget: (target: EventRegistrationDto | null) => void;
  setHoldPaymentNote: (val: string) => void;
  setQrTicket: (ticket: { qrToken: string; expiresAt: string } | null) => void;
  setQrScanInput: (val: string) => void;
  setQrOutOfWindowToken: (token: string | null) => void;
  setScanFeedback: (feedback: QrScanFeedback | null) => void;
}

export function useEventDetailActions(params: UseEventDetailActionsParams) {
  const {
    id,
    eventSlug,
    roster,
    cancelReason,
    setCancelModalOpen,
    setCancelReason,
    setPendingEventStatus,
    setEditModalOpen,
    setMarkReasonTarget,
    setMarkReason,
    setWalkInUserId,
    setRevokeTarget,
    setRevokeReason,
    setRejectPaymentTarget,
    setRejectPaymentReason,
    setHoldPaymentTarget,
    setHoldPaymentNote,
    setQrTicket,
    setQrScanInput,
    setQrOutOfWindowToken,
    setScanFeedback,
  } = params;

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showErrorToast } = useToast();

  const invalidateEventQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ["event", id] });
    void queryClient.invalidateQueries({ queryKey: ["events"] });
    void queryClient.invalidateQueries({ queryKey: ["registrations", "me"] });
    void queryClient.invalidateQueries({
      queryKey: ["event", id, "registrations"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["event", id, "attendance"],
    });
  };

  const handleApiError = (err: unknown) => {
    showErrorToast(err, "Operation failed.");
  };

  const registerMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/events/${id ?? ""}/register`, { method: "POST" }),
    onSuccess: () => {
      invalidateEventQueries();
    },
    onError: handleApiError,
  });

  const cancelRegMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/events/${id ?? ""}/cancel`, {
        method: "POST",
        body: cancelReason.trim() ? { reason: cancelReason.trim() } : {},
      }),
    onSuccess: () => {
      setCancelModalOpen(false);
      setCancelReason("");
      invalidateEventQueries();
    },
    onError: handleApiError,
  });

  const transitionMutation = useMutation({
    mutationFn: (status: EventStatus) =>
      apiRequest(`/events/${id ?? ""}/status`, {
        method: "POST",
        body: { status },
      }),
    onSuccess: () => {
      setPendingEventStatus(null);
      invalidateEventQueries();
    },
    onError: handleApiError,
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiRequest(`/events/${id ?? ""}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["events"] });
      void navigate("/dashboard/events");
    },
    onError: handleApiError,
  });

  const updateEventMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      apiRequest<EventDto>(`/events/${id ?? ""}`, {
        method: "PATCH",
        body: payload,
      }),
    onSuccess: () => {
      setEditModalOpen(false);
      invalidateEventQueries();
    },
    onError: handleApiError,
  });

  const markAttendanceMutation = useMutation({
    mutationFn: (payload: { userId: string; reason?: string }) =>
      apiRequest(`/events/${id ?? ""}/attendance/mark`, {
        method: "POST",
        body: payload.reason?.trim()
          ? { userId: payload.userId, reason: payload.reason.trim() }
          : { userId: payload.userId },
      }),
    onSuccess: () => {
      setMarkReasonTarget(null);
      setMarkReason("");
      invalidateEventQueries();
    },
    onError: (err, variables) => {
      if (
        err instanceof ApiClientError &&
        err.status === 400 &&
        err.message.toLowerCase().includes("reason") &&
        !variables.reason
      ) {
        const reg = roster?.find((r) => r.userId === variables.userId);
        setMarkReasonTarget({
          userId: variables.userId,
          name: reg?.user?.fullName ?? variables.userId,
        });
        return;
      }
      handleApiError(err);
    },
  });

  const walkInMutation = useMutation({
    mutationFn: (userId: string) =>
      apiRequest(`/events/${id ?? ""}/attendance/walk-in`, {
        method: "POST",
        body: { userId },
      }),
    onSuccess: () => {
      setWalkInUserId("");
      invalidateEventQueries();
    },
    onError: handleApiError,
  });

  const revokeAttendanceMutation = useMutation({
    mutationFn: (payload: { userId: string; reason: string }) =>
      apiRequest(`/events/${id ?? ""}/attendance/revoke`, {
        method: "POST",
        body: payload,
      }),
    onSuccess: () => {
      setRevokeTarget(null);
      setRevokeReason("");
      invalidateEventQueries();
    },
    onError: handleApiError,
  });

  const verifyPaymentMutation = useMutation({
    mutationFn: (payload: {
      registrationId: string;
      action: "confirm" | "reject" | "flag_hold";
      rejectionReason?: string;
      adminNote?: string;
    }) =>
      apiRequest(
        `/events/${id ?? ""}/registrations/${payload.registrationId}/verify-payment`,
        {
          method: "POST",
          body: {
            action: payload.action,
            ...(payload.rejectionReason
              ? { rejectionReason: payload.rejectionReason }
              : {}),
            ...(payload.adminNote ? { adminNote: payload.adminNote } : {}),
          },
        },
      ),
    onSuccess: () => {
      setRejectPaymentTarget(null);
      setRejectPaymentReason("");
      setHoldPaymentTarget(null);
      setHoldPaymentNote("");
      invalidateEventQueries();
    },
    onError: handleApiError,
  });

  const resendConfirmationMutation = useMutation({
    mutationFn: (registrationId: string) =>
      apiRequest(
        `/events/${id ?? ""}/registrations/${registrationId}/resend-confirmation`,
        { method: "POST" },
      ),
    onSuccess: () => {
      invalidateEventQueries();
    },
    onError: handleApiError,
  });

  const qrTicketMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ qrToken: string; expiresAt: string }>(
        `/events/${id ?? ""}/qr-ticket`,
      ),
    onSuccess: (res) => {
      setQrTicket(res.data);
    },
    onError: handleApiError,
  });

  const qrCheckInMutation = useMutation({
    mutationFn: (payload: { qrToken: string; reason?: string }) =>
      apiRequest<AttendanceDto>(`/events/${id ?? ""}/attendance/qr-checkin`, {
        method: "POST",
        body: payload.reason?.trim()
          ? { qrToken: payload.qrToken, reason: payload.reason.trim() }
          : { qrToken: payload.qrToken },
      }),
    onSuccess: (res) => {
      setQrScanInput("");
      setQrOutOfWindowToken(null);
      const attendeeName =
        roster?.find((r) => r.userId === res.data.userId)?.user?.fullName ??
        "Attendee";
      setScanFeedback({
        type: "success",
        message: `${attendeeName} - Marked present`,
        timestamp: res.data.markedAt,
      });
      invalidateEventQueries();
    },
    onError: (err, variables) => {
      const apiErr = err instanceof ApiClientError ? err : null;
      if (
        apiErr?.status === 400 &&
        apiErr.message.toLowerCase().includes("reason")
      ) {
        setQrOutOfWindowToken(variables.qrToken);
        setQrScanInput(variables.qrToken);
        setScanFeedback({
          type: "error",
          message: apiErr.message,
        });
        return;
      }
      const isAlreadyRedeemed = apiErr?.status === 409;
      setScanFeedback({
        type: isAlreadyRedeemed ? "already_checked_in" : "error",
        message: apiErr?.message ?? "Failed to verify QR check-in token.",
      });
    },
  });

  const handleCsvExport = async () => {
    if (!id) return;
    try {
      await downloadCsvFile(
        `/events/${id}/attendance/export`,
        buildCsvFilename(eventSlug ?? `event-${id}`, "attendance"),
      );
    } catch (err) {
      showErrorToast(err, "Failed to export attendance CSV.");
    }
  };

  return {
    invalidateEventQueries,
    registerMutation,
    cancelRegMutation,
    transitionMutation,
    deleteMutation,
    updateEventMutation,
    markAttendanceMutation,
    walkInMutation,
    revokeAttendanceMutation,
    verifyPaymentMutation,
    resendConfirmationMutation,
    qrTicketMutation,
    qrCheckInMutation,
    handleCsvExport,
  };
}
