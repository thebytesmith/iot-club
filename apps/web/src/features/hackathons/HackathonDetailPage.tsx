import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  type HackathonPaymentsQueueDto,
  type HackathonProjectType,
  type HackathonStatus,
  type HackathonSubmissionDto,
} from "@iot-club/shared";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { apiRequest, toApiErrorState } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { compressImageFile } from "../../lib/image-compress";
import { CopyButton } from "../../components/ui/CopyButton";
import {
  Button,
  Card,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";
import { formatDateTime } from "../../lib/format-date";
import type { HackathonDetailResponse } from "../shared/query-types";
import type { PaymentVerificationRow } from "../events/components/PaymentVerificationModal";
import { PaymentVerificationQueue } from "../events/components/PaymentVerificationQueue";
import {
  HackathonDetailsSections,
  HackathonManageProblemStatementsCard,
} from "./components/HackathonDetailsSections";
import { HackathonDetailModals } from "./components/HackathonDetailModals";
import { HackathonHeaderCard } from "./components/HackathonHeaderCard";
import { HackathonTeamsPanel } from "./components/HackathonTeamsPanel";
import {
  buildLeaderFormState,
  type LeaderFormState,
  type RosterFormRow,
} from "./components/HackathonRosterEditor";
import { HackathonSubmissionsPanel } from "./components/HackathonSubmissionsPanel";
import { HackathonAssignJudgeCard } from "./components/HackathonJudgesPanel";
import {
  hackathonTeamToVerificationRow,
  useHackathonDetailActions,
} from "./hooks/useHackathonDetailActions";

export function HackathonDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const initialTrack = searchParams.get("track") ?? "";
  const hasPaymentParams = Boolean(
    searchParams.get("status") ||
      searchParams.get("q") ||
      searchParams.get("page"),
  );
  const { user } = useAuth();
  const isStaff = user?.role === "core" || user?.role === "admin";

  const [activeTab, setActiveTab] = useState<
    "overview" | "my-team" | "teams" | "payments" | "submissions" | "manage"
  >(
    initialTrack
      ? "my-team"
      : hasPaymentParams && isStaff
        ? "payments"
        : "overview",
  );
  const [teamName, setTeamName] = useState("");
  const [teamTrack, setTeamTrack] = useState(initialTrack);
  const [projectType, setProjectType] = useState<HackathonProjectType | "">(
    "",
  );
  const [needsPowerSocket, setNeedsPowerSocket] = useState(false);
  const [leaderForm, setLeaderForm] = useState<LeaderFormState>(() =>
    buildLeaderFormState(user),
  );
  const [rosterRows, setRosterRows] = useState<RosterFormRow[]>([]);
  const [utrNumber, setUtrNumber] = useState("");
  const [nonRefundableAccepted, setNonRefundableAccepted] = useState(false);
  const [eligibilityConfirmed, setEligibilityConfirmed] = useState(false);
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [compressingScreenshot, setCompressingScreenshot] = useState(false);
  const [resubmitUtr, setResubmitUtr] = useState("");
  const [resubmitScreenshotFile, setResubmitScreenshotFile] =
    useState<File | null>(null);
  const [compressingResubmit, setCompressingResubmit] = useState(false);
  const [checkingInMemberId, setCheckingInMemberId] = useState<string | null>(
    null,
  );
  const [confirmTarget, setConfirmTarget] =
    useState<PaymentVerificationRow | null>(null);
  const [screenshotTarget, setScreenshotTarget] =
    useState<PaymentVerificationRow | null>(null);
  const [rejectTarget, setRejectTarget] =
    useState<PaymentVerificationRow | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [holdTarget, setHoldTarget] = useState<PaymentVerificationRow | null>(
    null,
  );
  const [holdNote, setHoldNote] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);
  const [judgeUserId, setJudgeUserId] = useState("");
  const [assignedTracksRaw, setAssignedTracksRaw] = useState("");
  const [subTitle, setSubTitle] = useState("");
  const [subSummary, setSubSummary] = useState("");
  const [subRepo, setSubRepo] = useState("");
  const [subDemo, setSubDemo] = useState("");
  const [subPitchDeck, setSubPitchDeck] = useState("");
  const [evalTarget, setEvalTarget] = useState<HackathonSubmissionDto | null>(
    null,
  );
  const [evalScores, setEvalScores] = useState<Record<string, string>>({});
  const [evalFeedback, setEvalFeedback] = useState("");
  const [pendingPhase, setPendingPhase] = useState<HackathonStatus | null>(
    null,
  );
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editError, setEditError] = useState<{
    message: string;
    requestId?: string;
  } | null>(null);

  const detailQuery = useQuery({
    queryKey: ["hackathon", id],
    queryFn: async () =>
      (await apiRequest<HackathonDetailResponse>(`/hackathons/${id ?? ""}`))
        .data,
    enabled: Boolean(id),
  });

  const paymentStatusFilter = searchParams.get("status") ?? "all";
  const paymentSearchQuery = searchParams.get("q") ?? "";
  const paymentPage = Math.max(
    1,
    Number(searchParams.get("page") ?? "1") || 1,
  );

  const paymentsQuery = useQuery({
    queryKey: [
      "hackathon-payments",
      id,
      paymentStatusFilter,
      paymentSearchQuery,
      paymentPage,
    ],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (paymentStatusFilter !== "all") {
        qs.set("status", paymentStatusFilter);
      }
      if (paymentSearchQuery.trim()) {
        qs.set("q", paymentSearchQuery.trim());
      }
      qs.set("page", String(paymentPage));
      qs.set("limit", "20");
      return (
        await apiRequest<HackathonPaymentsQueueDto>(
          `/hackathons/${id ?? ""}/payments?${qs.toString()}`,
        )
      ).data;
    },
    enabled: Boolean(id) && isStaff && Boolean(detailQuery.data?.hackathon.requiresPayment),
  });

  const handleSelectScreenshot = (file: File | null) => {
    if (!file) {
      setScreenshotFile(null);
      return;
    }
    setCompressingScreenshot(true);
    void compressImageFile(file)
      .then((compressed) => {
        setScreenshotFile(compressed);
      })
      .finally(() => {
        setCompressingScreenshot(false);
      });
  };

  const handleSelectResubmitScreenshot = (file: File | null) => {
    if (!file) {
      setResubmitScreenshotFile(null);
      return;
    }
    setCompressingResubmit(true);
    void compressImageFile(file)
      .then((compressed) => {
        setResubmitScreenshotFile(compressed);
      })
      .finally(() => {
        setCompressingResubmit(false);
      });
  };

  const {
    refresh,
    transitionMutation,
    updateHackathonMutation,
    deleteHackathonMutation,
    createTeamMutation,
    updateTeamMutation,
    adminUpdateTeamMutation,
    cancelTeamMutation,
    deleteTeamMutation,
    registerTeamMutation,
    resubmitPaymentMutation,
    verifyPaymentMutation,
    resendPaymentEmailMutation,
    handleExportPaymentsCsv,
    checkInMutation,
    submitMutation,
    assignJudgeMutation,
    removeJudgeMutation,
    evalMutation,
  } = useHackathonDetailActions({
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
    allowedColleges: detailQuery.data?.hackathon.allowedColleges,
    allowedDepartments: detailQuery.data?.hackathon.allowedDepartments,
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
  });

  const hackAllowedColleges = detailQuery.data?.hackathon.allowedColleges;
  const hackAllowedDepartments = detailQuery.data?.hackathon.allowedDepartments;
  useEffect(() => {
    if (!detailQuery.data?.hackathon) return;
    setLeaderForm((prev) => ({
      ...prev,
      college:
        hackAllowedColleges?.length === 1
          ? (hackAllowedColleges[0] ?? "")
          : prev.college,
      department:
        hackAllowedDepartments?.length === 1
          ? (hackAllowedDepartments[0] ?? "")
          : prev.department,
    }));
  }, [detailQuery.data?.hackathon, hackAllowedColleges, hackAllowedDepartments]);

  if (detailQuery.isLoading) {
    return <LoadingSkeleton rows={4} />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    const loadError = toApiErrorState(
      detailQuery.error,
      "Hackathon not found.",
    );
    return (
      <ErrorBanner
        message={loadError.message}
        requestId={loadError.requestId}
        onRetry={() => {
          void detailQuery.refetch();
        }}
      />
    );
  }

  const { hackathon, teams, submissions } = detailQuery.data;
  const isJudge = Boolean(detailQuery.data.isJudge);
  const myTeam = teams.find(
    (t) =>
      t.createdBy === user?.id ||
      t.members.some((m) => m.userId === user?.id && m.status === "active"),
  );
  const isMyTeamLeader = Boolean(
    user?.id &&
      (myTeam?.createdBy === user.id ||
        myTeam?.members.some(
          (m) =>
            m.userId === user.id &&
            m.role === "leader" &&
            m.status === "active",
        )),
  );
  const isRegistrationLocked =
    hackathon.status !== "registration_open" ||
    Boolean(
      hackathon.registrationClosesAt &&
        Date.now() > new Date(hackathon.registrationClosesAt).getTime(),
    );

  const paidTeams = teams.filter(
    (t) => t.paymentStatus && t.paymentStatus !== "not_required",
  );
  const paymentSummary = {
    pending: paidTeams.filter(
      (t) => t.paymentStatus === "pending_verification",
    ).length,
    confirmed: paidTeams.filter((t) => t.paymentStatus === "confirmed").length,
    flagged: paidTeams.filter((t) => t.paymentStatus === "flagged_hold").length,
    totalCollected: paidTeams
      .filter((t) => t.paymentStatus === "confirmed")
      .reduce((sum, t) => sum + (t.feeAmount ?? hackathon.feeAmount ?? 0), 0),
    refundDue: paidTeams
      .filter(
        (t) => t.status === "cancelled" && t.paymentStatus === "confirmed",
      )
      .reduce((sum, t) => sum + (t.feeAmount ?? hackathon.feeAmount ?? 0), 0),
  };

  const paymentRows = (paymentsQuery.data?.items ?? []).map(
    hackathonTeamToVerificationRow,
  );
  const proofRows = paymentRows.filter((r) => Boolean(r.paymentScreenshotUrl));
  const currentProofIdx = screenshotTarget
    ? proofRows.findIndex((r) => r.id === screenshotTarget.id)
    : -1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/dashboard/hackathons"
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary hover:text-ink-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Hackathons
        </Link>
        {hackathon.slug ? (
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <span className="font-mono">/events/{hackathon.slug}</span>
            <CopyButton
              value={`${window.location.origin}/events/${hackathon.slug}`}
              label="Copy shareable hackathon link"
            />
            <a
              href={`/events/${hackathon.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open public page"
              title="Open public page"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-line bg-subtle text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        ) : null}
      </div>

      <HackathonHeaderCard
        hackathon={hackathon}
        compact={activeTab !== "overview"}
        isStaff={isStaff}
        userRole={user?.role}
        deletePending={deleteHackathonMutation.isPending}
        onOpenEdit={() => {
          setEditError(null);
          setEditOpen(true);
        }}
        onOpenDelete={() => {
          setDeleteOpen(true);
        }}
        onSelectPhase={setPendingPhase}
        myTeam={undefined}
        isRegistrationLocked={isRegistrationLocked}
      />

      <div
        role="tablist"
        aria-label="Hackathon sections"
        className="flex flex-wrap gap-2"
      >
        {(
          [
            { id: "overview", label: "Overview" },
            ...(!isStaff && !isJudge
              ? [{ id: "my-team" as const, label: "My Team" }]
              : []),
            ...(isStaff || isJudge
              ? [{ id: "teams" as const, label: `Teams (${teams.length})` }]
              : []),
            ...(isStaff && hackathon.requiresPayment
              ? [
                  {
                    id: "payments" as const,
                    label: `Payments (${paymentsQuery.data?.total ?? paidTeams.length})`,
                    pendingCount: paymentSummary.pending,
                  },
                ]
              : []),
            {
              id: "submissions",
              label:
                isStaff || isJudge
                  ? `Submissions & Judging (${submissions.length})`
                  : "Submissions",
            },
            ...(isStaff
              ? [{ id: "manage" as const, label: "Manage" }]
              : []),
          ] as ReadonlyArray<{
            id:
              | "overview"
              | "my-team"
              | "teams"
              | "payments"
              | "submissions"
              | "manage";
            label: string;
            pendingCount?: number;
          }>
        ).map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                setActiveTab(tab.id);
              }}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium transition-colors duration-150 sm:min-h-9 ${
                isSelected
                  ? "border border-line bg-accent text-ink-inverse"
                  : "border border-line bg-surface text-ink-secondary hover:bg-subtle hover:text-ink-primary"
              }`}
            >
              <span>{tab.label}</span>
              {tab.pendingCount && tab.pendingCount > 0 ? (
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none tabular-nums ${
                    isSelected
                      ? "border-white/30 bg-white/20 text-ink-inverse"
                      : "border-warning-border bg-warning-bg text-warning-text"
                  }`}
                >
                  {tab.pendingCount} pending
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {activeTab === "overview" ? (
        <HackathonDetailsSections
          hackathon={hackathon}
          isStaff={isStaff}
          showReleaseControl={false}
        />
      ) : null}

      {activeTab === "manage" && isStaff ? (
        <div className="space-y-6">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink-primary">
                  Submissions &amp; Judging Window
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {hackathon.submissionOpenHoursBefore != null
                    ? `Unlocks ${hackathon.submissionOpenHoursBefore}h before deadline${
                        hackathon.submissionWindowMeta?.unlocksAt
                          ? ` (${formatDateTime(hackathon.submissionWindowMeta.unlocksAt)})`
                          : ""
                      }.`
                    : "Submissions are toggled manually or follow the submission deadline."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge
                  tone={
                    hackathon.allowSubmissions !== false ? "success" : "warning"
                  }
                >
                  {hackathon.allowSubmissions !== false
                    ? "Submissions Allowed"
                    : "Submissions Disabled"}
                </StatusBadge>
                <Button
                  size="sm"
                  variant={
                    hackathon.allowSubmissions !== false
                      ? "secondary"
                      : "primary"
                  }
                  loading={updateHackathonMutation.isPending}
                  onClick={() => {
                    updateHackathonMutation.mutate({
                      allowSubmissions: hackathon.allowSubmissions === false,
                    });
                  }}
                >
                  {hackathon.allowSubmissions !== false
                    ? "Disable Submissions"
                    : "Allow Submissions"}
                </Button>
              </div>
            </div>
          </Card>

          <HackathonManageProblemStatementsCard
            hackathon={hackathon}
            savingReleaseControl={updateHackathonMutation.isPending}
            onSaveReleaseControl={(payload) => {
              updateHackathonMutation.mutate(payload);
            }}
          />

          <HackathonAssignJudgeCard
            tracks={hackathon.tracks ?? []}
            judges={detailQuery.data.judges ?? []}
            judgeUserId={judgeUserId}
            setJudgeUserId={setJudgeUserId}
            assignedTracksRaw={assignedTracksRaw}
            setAssignedTracksRaw={setAssignedTracksRaw}
            assigning={assignJudgeMutation.isPending}
            removingJudgeId={
              removeJudgeMutation.isPending
                ? removeJudgeMutation.variables
                : null
            }
            onAssign={() => {
              assignJudgeMutation.mutate();
            }}
            onRemoveJudge={(uid) => {
              removeJudgeMutation.mutate(uid);
            }}
          />
        </div>
      ) : null}

      {activeTab === "my-team" || activeTab === "teams" ? (
        <HackathonTeamsPanel
          mode={activeTab === "my-team" ? "my-team" : "teams-list"}
          showEligibilityBanner={false}
          hackathonStatus={hackathon.status}
          registrationOpensAt={hackathon.registrationOpensAt}
          registrationClosesAt={hackathon.registrationClosesAt}
          minTeamSize={hackathon.minTeamSize}
          maxTeamSize={hackathon.maxTeamSize}
          eligibility={hackathon.eligibility}
          eligibilityLabel={hackathon.eligibilityLabel}
          eligibilityNote={hackathon.eligibilityNote}
          allowedColleges={hackathon.allowedColleges}
          allowedDepartments={hackathon.allowedDepartments}
          eligibilityConfirmed={eligibilityConfirmed}
          setEligibilityConfirmed={setEligibilityConfirmed}
          tracks={hackathon.tracks ?? []}
          requiresPayment={hackathon.requiresPayment}
          feeAmount={hackathon.feeAmount}
          postRegistrationMessage={hackathon.postRegistrationMessage}
          rulesUrl={hackathon.rulesUrl}
          upiId={hackathon.upiId}
          bankingName={hackathon.bankingName}
          paymentQrUrl={hackathon.paymentQrUrl}
          paymentInstructions={hackathon.paymentInstructions}
          teams={teams}
          myTeam={myTeam}
          isMyTeamLeader={isMyTeamLeader}
          isJudge={isJudge}
          isAdmin={isStaff}
          currentUserId={user?.id}
          profileUser={user}
          teamName={teamName}
          setTeamName={setTeamName}
          teamTrack={teamTrack}
          setTeamTrack={setTeamTrack}
          projectType={projectType}
          setProjectType={setProjectType}
          needsPowerSocket={needsPowerSocket}
          setNeedsPowerSocket={setNeedsPowerSocket}
          leaderForm={leaderForm}
          setLeaderForm={setLeaderForm}
          rosterRows={rosterRows}
          setRosterRows={setRosterRows}
          utrNumber={utrNumber}
          setUtrNumber={setUtrNumber}
          nonRefundableAccepted={nonRefundableAccepted}
          setNonRefundableAccepted={setNonRefundableAccepted}
          screenshotFile={screenshotFile}
          compressingScreenshot={compressingScreenshot}
          onSelectScreenshot={handleSelectScreenshot}
          resubmitUtr={resubmitUtr}
          setResubmitUtr={setResubmitUtr}
          resubmitScreenshotFile={resubmitScreenshotFile}
          compressingResubmit={compressingResubmit}
          onSelectResubmitScreenshot={handleSelectResubmitScreenshot}
          resubmittingPayment={resubmitPaymentMutation.isPending}
          onResubmitPayment={(teamId) => {
            resubmitPaymentMutation.mutate(teamId);
          }}
          creatingTeam={createTeamMutation.isPending}
          updatingTeam={updateTeamMutation.isPending}
          registeringTeam={registerTeamMutation.isPending}
          checkingInMemberId={checkingInMemberId}
          onCreateTeam={() => {
            createTeamMutation.mutate();
          }}
          onUpdateTeam={(payload) => updateTeamMutation.mutateAsync(payload)}
          onAdminUpdateTeam={(payload) => {
            adminUpdateTeamMutation.mutate(payload);
          }}
          onCancelTeam={(teamId) => {
            cancelTeamMutation.mutate(teamId);
          }}
          onDeleteTeam={(teamId) => {
            deleteTeamMutation.mutate(teamId);
          }}
          onRegisterTeam={(teamId) => {
            registerTeamMutation.mutate(teamId);
          }}
          onCheckInMember={(teamId, memberId, checkedIn) => {
            checkInMutation.mutate({ teamId, memberId, checkedIn });
          }}
        />
      ) : null}

      {activeTab === "payments" && isStaff && hackathon.requiresPayment ? (
        <Card>
          <PaymentVerificationQueue
            feeAmount={hackathon.feeAmount}
            hasConfirmationLink={Boolean(hackathon.confirmationLink)}
            summary={paymentSummary}
            liveFilter
            compactCard
            referenceLabel="UPI Reference Number"
            hideDefaultFee
            serverQueue={
              paymentsQuery.data
                ? {
                    items: paymentRows,
                    total: paymentsQuery.data.total,
                    page: paymentsQuery.data.page,
                    totalPages: paymentsQuery.data.totalPages,
                    duplicateUtrs: paymentsQuery.data.duplicateUtrs,
                  }
                : undefined
            }
            rosterLoading={paymentsQuery.isLoading}
            actionPending={
              verifyPaymentMutation.isPending ||
              resendPaymentEmailMutation.isPending
            }
            searchLabel="Search Payments"
            searchPlaceholder="Team, leader, or UPI ref..."
            emailLabel="Copy leader email"
            onExportCsv={handleExportPaymentsCsv}
            exportingCsv={exportingCsv}
            onConfirmPayment={(teamId) => {
              const target =
                paymentRows.find((r) => r.id === teamId) ?? null;
              setConfirmTarget(target);
            }}
            onOpenReject={(row) => {
              setRejectTarget(row);
              setRejectReason("");
            }}
            onOpenHold={(row) => {
              setHoldTarget(row);
              setHoldNote(row.adminNote ?? "");
            }}
            onResendConfirmation={(teamId) => {
              resendPaymentEmailMutation.mutate(teamId);
            }}
            onPreviewScreenshot={(row) => {
              setScreenshotTarget(row);
            }}
          />
        </Card>
      ) : null}

      {activeTab === "submissions" ? (
        <HackathonSubmissionsPanel
          hackathonStatus={hackathon.status}
          submissionDeadline={hackathon.submissionDeadline}
          submissionOpenHoursBefore={hackathon.submissionOpenHoursBefore}
          allowSubmissions={hackathon.allowSubmissions}
          submissionWindowMeta={hackathon.submissionWindowMeta}
          submissionRequirements={hackathon.submissionRequirements}
          submissions={submissions}
          myTeam={myTeam}
          isJudge={isJudge}
          isStaff={isStaff}
          togglingSubmissions={updateHackathonMutation.isPending}
          onToggleAllowSubmissions={(next) => {
            updateHackathonMutation.mutate({ allowSubmissions: next });
          }}
          subTitle={subTitle}
          setSubTitle={setSubTitle}
          subSummary={subSummary}
          setSubSummary={setSubSummary}
          subRepo={subRepo}
          setSubRepo={setSubRepo}
          subDemo={subDemo}
          setSubDemo={setSubDemo}
          subPitchDeck={subPitchDeck}
          setSubPitchDeck={setSubPitchDeck}
          submitting={submitMutation.isPending}
          onSubmitProject={(teamId) => {
            submitMutation.mutate(teamId);
          }}
          onOpenEvaluate={(sub) => {
            setEvalTarget(sub);
            setEvalScores({});
            setEvalFeedback("");
          }}
        />
      ) : null}

      <HackathonDetailModals
        hackathon={hackathon}
        evalTarget={evalTarget}
        evalScores={evalScores}
        setEvalScores={setEvalScores}
        evalFeedback={evalFeedback}
        setEvalFeedback={setEvalFeedback}
        evaluating={evalMutation.isPending}
        onCloseEval={() => {
          setEvalTarget(null);
        }}
        onSubmitEval={() => {
          evalMutation.mutate();
        }}
        screenshotTarget={screenshotTarget}
        onCloseScreenshot={() => {
          setScreenshotTarget(null);
        }}
        onPrevScreenshot={
          currentProofIdx > 0
            ? () => {
                setScreenshotTarget(proofRows[currentProofIdx - 1] ?? null);
              }
            : undefined
        }
        onNextScreenshot={
          currentProofIdx >= 0 && currentProofIdx < proofRows.length - 1
            ? () => {
                setScreenshotTarget(proofRows[currentProofIdx + 1] ?? null);
              }
            : undefined
        }
        confirmTarget={confirmTarget}
        onCloseConfirm={() => {
          setConfirmTarget(null);
        }}
        onConfirmPayment={(teamId) => {
          verifyPaymentMutation.mutate({ teamId, action: "confirm" });
        }}
        rejectTarget={rejectTarget}
        rejectReason={rejectReason}
        setRejectReason={setRejectReason}
        paymentActionPending={verifyPaymentMutation.isPending}
        onCloseReject={() => {
          setRejectTarget(null);
          setRejectReason("");
        }}
        onConfirmReject={(teamId, reason) => {
          verifyPaymentMutation.mutate({
            teamId,
            action: "reject",
            rejectionReason: reason,
          });
        }}
        holdTarget={holdTarget}
        holdNote={holdNote}
        setHoldNote={setHoldNote}
        onCloseHold={() => {
          setHoldTarget(null);
          setHoldNote("");
        }}
        onConfirmHold={(teamId, adminNote) => {
          verifyPaymentMutation.mutate({
            teamId,
            action: "flag_hold",
            adminNote,
          });
        }}
        deleteOpen={deleteOpen}
        onCloseDelete={() => {
          setDeleteOpen(false);
        }}
        deletePending={deleteHackathonMutation.isPending}
        onConfirmDelete={() => {
          deleteHackathonMutation.mutate();
        }}
        pendingPhase={pendingPhase}
        onClosePhase={() => {
          setPendingPhase(null);
        }}
        transitionPending={transitionMutation.isPending}
        onConfirmPhase={(phase) => {
          transitionMutation.mutate(phase);
        }}
        editOpen={editOpen}
        editPending={updateHackathonMutation.isPending}
        editError={editError}
        onCloseEdit={() => {
          setEditOpen(false);
        }}
        onQrUpdated={() => {
          refresh();
        }}
        onSubmitEdit={(payload) => {
          updateHackathonMutation.mutate(payload);
        }}
      />
    </div>
  );
}
