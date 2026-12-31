import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import type {
  HackathonLeaderInput,
  HackathonProjectType,
  HackathonStatus,
  HackathonSubmissionDto,
  HackathonTeamDto,
  HackathonTeammateInput,
} from "@iot-club/shared";
import {
  apiRequest,
  downloadCsvFile,
  toApiErrorState,
} from "../../../lib/api-client";
import { useToast } from "../../../components/ui/toast-context";
import type { PaymentVerificationRow } from "../../events/components/PaymentVerificationModal";
import type { HackathonFormPayload } from "../components/HackathonFormModal";
import {
  toHackathonLeaderInput,
  toHackathonTeammateInputs,
  type LeaderFormState,
  type RosterFormRow,
} from "../components/HackathonRosterEditor";

export function hackathonTeamToVerificationRow(
  team: HackathonTeamDto,
): PaymentVerificationRow {
  const leaderMember =
    team.members.find((m) => m.role === "leader") ?? team.members[0];
  const leaderName = team.leader?.fullName ?? leaderMember?.user?.fullName;
  const leaderEmail = team.leader?.email ?? leaderMember?.user?.email;
  const secondaryParts = [
    leaderName ? `Leader: ${leaderName}` : undefined,
    team.track ? `Track: ${team.track}` : undefined,
  ].filter(Boolean);
  return {
    id: team.id,
    displayName: team.name,
    ...(leaderEmail ? { email: leaderEmail } : {}),
    ...(secondaryParts.length > 0
      ? { secondaryLabel: secondaryParts.join(" · ") }
      : {}),
    utrNumber: team.utrNumber,
    paymentScreenshotUrl: team.paymentScreenshotUrl,
    paymentStatus: team.paymentStatus,
    verifiedAt: team.verifiedAt,
    rejectionReason: team.rejectionReason,
    adminNote: team.adminNote,
    createdAt: team.createdAt,
  };
}

interface UseHackathonDetailActionsParams {
  id: string | undefined;
  paymentStatusFilter: string;
  paymentSearchQuery: string;
  teamName: string;
  setTeamName: (v: string) => void;
  teamTrack: string;
  setTeamTrack: (v: string) => void;
  projectType: HackathonProjectType | "";
  setProjectType: (v: HackathonProjectType | "") => void;
  needsPowerSocket: boolean;
  setNeedsPowerSocket: (v: boolean) => void;
  leaderForm: LeaderFormState;
  setLeaderForm: (l: LeaderFormState) => void;
  rosterRows: RosterFormRow[];
  setRosterRows: (rows: RosterFormRow[]) => void;
  utrNumber: string;
  setUtrNumber: (v: string) => void;
  nonRefundableAccepted: boolean;
  setNonRefundableAccepted: (v: boolean) => void;
  eligibilityConfirmed: boolean;
  setEligibilityConfirmed: (v: boolean) => void;
  allowedDepartments?: string[] | undefined;
  screenshotFile: File | null;
  setScreenshotFile: (f: File | null) => void;
  resubmitUtr: string;
  setResubmitUtr: (v: string) => void;
  resubmitScreenshotFile: File | null;
  setResubmitScreenshotFile: (f: File | null) => void;
  setCheckingInMemberId: (id: string | null) => void;
  setConfirmTarget: (row: PaymentVerificationRow | null) => void;
  setRejectTarget: (row: PaymentVerificationRow | null) => void;
  setRejectReason: (v: string) => void;
  setHoldTarget: (row: PaymentVerificationRow | null) => void;
  setHoldNote: (v: string) => void;
  setExportingCsv: (v: boolean) => void;
  judgeUserId: string;
  setJudgeUserId: (v: string) => void;
  assignedTracksRaw: string;
  setAssignedTracksRaw: (v: string) => void;
  subTitle: string;
  subSummary: string;
  subRepo: string;
  subDemo: string;
  subPitchDeck: string;
  evalTarget: HackathonSubmissionDto | null;
  setEvalTarget: (sub: HackathonSubmissionDto | null) => void;
  evalScores: Record<string, string>;
  evalFeedback: string;
  setPendingPhase: (s: HackathonStatus | null) => void;
  setEditOpen: (v: boolean) => void;
  setEditError: (
    err: { message: string; requestId?: string } | null,
  ) => void;
}

export function useHackathonDetailActions(
  params: UseHackathonDetailActionsParams,
) {
  const {
    id,
    paymentStatusFilter,
    paymentSearchQuery,
    teamName,
    setTeamName,
    teamTrack,
    setTeamTrack,
    projectType,
    setProjectType,
    needsPowerSocket,
    setNeedsPowerSocket,
    leaderForm,
    setLeaderForm,
    rosterRows,
    setRosterRows,
    utrNumber,
    setUtrNumber,
    nonRefundableAccepted,
    setNonRefundableAccepted,
    eligibilityConfirmed,
    setEligibilityConfirmed,
    allowedDepartments = [],
    screenshotFile,
    setScreenshotFile,
    resubmitUtr,
    setResubmitUtr,
    resubmitScreenshotFile,
    setResubmitScreenshotFile,
    setCheckingInMemberId,
    setConfirmTarget,
    setRejectTarget,
    setRejectReason,
    setHoldTarget,
    setHoldNote,
    setExportingCsv,
    judgeUserId,
    setJudgeUserId,
    assignedTracksRaw,
    setAssignedTracksRaw,
    subTitle,
    subSummary,
    subRepo,
    subDemo,
    subPitchDeck,
    evalTarget,
    setEvalTarget,
    evalScores,
    evalFeedback,
    setPendingPhase,
    setEditOpen,
    setEditError,
  } = params;

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showErrorToast, showSuccessToast } = useToast();

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["hackathon", id] });
    void queryClient.invalidateQueries({
      queryKey: ["hackathon-payments", id],
    });
  };

  const onError = (err: unknown) => {
    showErrorToast(err, "Operation failed.");
  };

  const transitionMutation = useMutation({
    mutationFn: (status: HackathonStatus) =>
      apiRequest(`/hackathons/${id ?? ""}/status`, {
        method: "POST",
        body: { status },
      }),
    onSuccess: () => {
      setPendingPhase(null);
      refresh();
    },
    onError: (err) => {
      setPendingPhase(null);
      onError(err);
    },
  });

  const updateHackathonMutation = useMutation({
    mutationFn: (payload: Partial<HackathonFormPayload>) =>
      apiRequest(`/hackathons/${id ?? ""}`, {
        method: "PATCH",
        body: payload,
      }),
    onSuccess: () => {
      setEditOpen(false);
      setEditError(null);
      showSuccessToast("Hackathon updated.");
      refresh();
    },
    onError: (err) => {
      setEditError(toApiErrorState(err, "Failed to update hackathon."));
    },
  });

  const deleteHackathonMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/hackathons/${id ?? ""}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["hackathons"] });
      void queryClient.invalidateQueries({
        queryKey: ["public", "hackathons"],
      });
      void navigate("/dashboard/hackathons", { replace: true });
    },
    onError,
  });

  const createTeamMutation = useMutation({
    mutationFn: () => {
      const lockedDepartment =
        allowedDepartments.length === 1
          ? (allowedDepartments[0] ?? "")
          : "";
      const leaderInput = toHackathonLeaderInput(
        lockedDepartment ? { ...leaderForm, branch: lockedDepartment } : leaderForm,
      );
      const rosterInput = toHackathonTeammateInputs(
        lockedDepartment
          ? rosterRows.map((row) => ({ ...row, branch: lockedDepartment }))
          : rosterRows,
      );
      return apiRequest(`/hackathons/${id ?? ""}/teams`, {
        method: "POST",
        body: {
          name: teamName,
          track: teamTrack,
          ...(projectType ? { projectType } : {}),
          needsPowerSocket,
          leader: leaderInput,
          roster: rosterInput,
        },
      });
    },
    onSuccess: () => {
      setTeamName("");
      setTeamTrack("");
      setProjectType("");
      setNeedsPowerSocket(false);
      setLeaderForm({
        ...leaderForm,
        phone: "",
        college: "",
        ...(allowedDepartments.length === 1
          ? { branch: allowedDepartments[0] ?? "" }
          : {}),
      });
      setRosterRows([]);
      showSuccessToast("Team created.");
      refresh();
    },
    onError,
  });

  const updateTeamMutation = useMutation({
    mutationFn: (payload: {
      teamId: string;
      name: string;
      track: string;
      projectType: HackathonProjectType | "";
      needsPowerSocket: boolean;
      leader?: HackathonLeaderInput;
      roster: HackathonTeammateInput[];
    }) =>
      apiRequest(`/hackathons/${id ?? ""}/teams/${payload.teamId}`, {
        method: "PATCH",
        body: {
          name: payload.name,
          track: payload.track,
          projectType: payload.projectType || null,
          needsPowerSocket: payload.needsPowerSocket,
          ...(payload.leader ? { leader: payload.leader } : {}),
          roster: payload.roster,
        },
      }),
    onSuccess: () => {
      showSuccessToast("Team details updated.");
      refresh();
    },
    onError,
  });

  const registerTeamMutation = useMutation({
    mutationFn: (teamId: string) => {
      if (screenshotFile) {
        const formData = new FormData();
        formData.append(
          "payload",
          JSON.stringify({
            ...(utrNumber.trim() ? { utrNumber: utrNumber.trim() } : {}),
            ...(nonRefundableAccepted ? { nonRefundableAccepted: true } : {}),
            ...(eligibilityConfirmed ? { eligibilityConfirmed: true } : {}),
          }),
        );
        formData.append("screenshot", screenshotFile);
        return apiRequest(
          `/hackathons/${id ?? ""}/teams/${teamId}/register`,
          {
            method: "POST",
            body: formData,
            isFormData: true,
          },
        );
      }
      return apiRequest(`/hackathons/${id ?? ""}/teams/${teamId}/register`, {
        method: "POST",
        body: {
          ...(utrNumber.trim() ? { utrNumber: utrNumber.trim() } : {}),
          ...(nonRefundableAccepted ? { nonRefundableAccepted: true } : {}),
          ...(eligibilityConfirmed ? { eligibilityConfirmed: true } : {}),
        },
      });
    },
    onSuccess: () => {
      setUtrNumber("");
      setNonRefundableAccepted(false);
      setEligibilityConfirmed(false);
      setScreenshotFile(null);
      showSuccessToast("Team registered successfully.");
      refresh();
    },
    onError,
  });

  const resubmitPaymentMutation = useMutation({
    mutationFn: (teamId: string) => {
      if (!resubmitScreenshotFile) {
        throw new Error("Payment screenshot is required");
      }
      const formData = new FormData();
      if (resubmitUtr.trim()) {
        formData.append(
          "payload",
          JSON.stringify({ utrNumber: resubmitUtr.trim() }),
        );
      }
      formData.append("screenshot", resubmitScreenshotFile);
      return apiRequest(
        `/hackathons/${id ?? ""}/teams/${teamId}/payment-screenshot`,
        {
          method: "POST",
          body: formData,
          isFormData: true,
        },
      );
    },
    onSuccess: () => {
      setResubmitUtr("");
      setResubmitScreenshotFile(null);
      showSuccessToast("Payment proof resubmitted for verification.");
      refresh();
    },
    onError,
  });

  const verifyPaymentMutation = useMutation({
    mutationFn: (payload: {
      teamId: string;
      action: "confirm" | "reject" | "flag_hold";
      rejectionReason?: string;
      adminNote?: string;
    }) =>
      apiRequest<HackathonTeamDto>(
        `/hackathons/${id ?? ""}/teams/${payload.teamId}/payment/verify`,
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
    onSuccess: (_res, vars) => {
      setConfirmTarget(null);
      setRejectTarget(null);
      setRejectReason("");
      setHoldTarget(null);
      setHoldNote("");
      const msg =
        vars.action === "confirm"
          ? "Team payment confirmed."
          : vars.action === "reject"
            ? "Team payment rejected."
            : "Team payment placed on hold.";
      showSuccessToast(msg);
      refresh();
    },
    onError,
  });

  const resendPaymentEmailMutation = useMutation({
    mutationFn: (teamId: string) =>
      apiRequest<HackathonTeamDto>(
        `/hackathons/${id ?? ""}/teams/${teamId}/payment/resend-confirmation`,
        { method: "POST" },
      ),
    onSuccess: () => {
      showSuccessToast("Confirmation email resent.");
      refresh();
    },
    onError,
  });

  const handleExportPaymentsCsv = () => {
    if (!id) return;
    setExportingCsv(true);
    const qs = new URLSearchParams();
    if (paymentStatusFilter !== "all") qs.set("status", paymentStatusFilter);
    if (paymentSearchQuery.trim()) qs.set("q", paymentSearchQuery.trim());
    const queryStr = qs.toString();
    const path = `/hackathons/${id}/payments/export${queryStr ? `?${queryStr}` : ""}`;
    void downloadCsvFile(path, `hackathon-${id}-payments.csv`)
      .then(() => {
        showSuccessToast("Payments CSV exported.");
      })
      .catch((err: unknown) => {
        showErrorToast(err, "Failed to export payments CSV.");
      })
      .finally(() => {
        setExportingCsv(false);
      });
  };

  const checkInMutation = useMutation({
    mutationFn: (payload: {
      teamId: string;
      memberId: string;
      checkedIn: boolean;
    }) => {
      setCheckingInMemberId(payload.memberId);
      return apiRequest(
        `/hackathons/${id ?? ""}/teams/${payload.teamId}/members/${payload.memberId}/check-in`,
        {
          method: "POST",
          body: { checkedIn: payload.checkedIn },
        },
      );
    },
    onSuccess: () => {
      setCheckingInMemberId(null);
      refresh();
    },
    onError: (err) => {
      setCheckingInMemberId(null);
      onError(err);
    },
  });

  const submitMutation = useMutation({
    mutationFn: (teamId: string) =>
      apiRequest(`/hackathons/${id ?? ""}/teams/${teamId}/submission`, {
        method: "PUT",
        body: {
          projectTitle: subTitle,
          summary: subSummary,
          ...(subRepo.trim() ? { repositoryUrl: subRepo.trim() } : {}),
          ...(subDemo.trim() ? { demoUrl: subDemo.trim() } : {}),
          ...(subPitchDeck.trim()
            ? { pitchDeckUrl: subPitchDeck.trim() }
            : {}),
          submitFinal: true,
        },
      }),
    onSuccess: refresh,
    onError,
  });

  const assignJudgeMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/hackathons/${id ?? ""}/judges`, {
        method: "POST",
        body: {
          userId: judgeUserId,
          assignedTracks: assignedTracksRaw
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        },
      }),
    onSuccess: () => {
      setJudgeUserId("");
      setAssignedTracksRaw("");
      refresh();
    },
    onError,
  });

  const evalMutation = useMutation({
    mutationFn: () => {
      if (!evalTarget) throw new Error("No submission selected");
      const numericScores: Record<string, number> = {};
      for (const [k, v] of Object.entries(evalScores)) {
        numericScores[k] = Number(v);
      }
      return apiRequest(
        `/hackathons/${id ?? ""}/submissions/${evalTarget.id}/evaluate`,
        {
          method: "POST",
          body: {
            scores: numericScores,
            ...(evalFeedback.trim() ? { feedback: evalFeedback.trim() } : {}),
            isFinal: true,
          },
        },
      );
    },
    onSuccess: () => {
      setEvalTarget(null);
      refresh();
    },
    onError,
  });

  return {
    refresh,
    transitionMutation,
    updateHackathonMutation,
    deleteHackathonMutation,
    createTeamMutation,
    updateTeamMutation,
    registerTeamMutation,
    resubmitPaymentMutation,
    verifyPaymentMutation,
    resendPaymentEmailMutation,
    handleExportPaymentsCsv,
    checkInMutation,
    submitMutation,
    assignJudgeMutation,
    evalMutation,
  };
}
