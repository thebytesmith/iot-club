import { useRef, useState, type SyntheticEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import {
  hasSpecificEligibility,
  isEnrollmentRequired,
  UPI_REFERENCE_ERROR,
  UPI_REFERENCE_REGEX,
  type HackathonDto,
  type HackathonTeamDto,
  type UserPublicDto,
} from "@iot-club/shared";
import { apiRequest } from "../../lib/api-client";
import { useToast } from "../../components/ui/toast-context";
import { CopyButton } from "../../components/ui/CopyButton";
import {
  EligibilityBanner,
  EligibilityConfirmBox,
} from "../../components/ui/EligibilityConfirmBox";
import { Button, Input } from "../../components/ui/Primitives";
import {
  HackathonLeaderSection,
  HackathonRosterEditor,
  buildLeaderFormState,
  emptyRosterRow,
  getHackathonFinalizationBlockers,
  isLeaderFormValid,
  isRosterRowsValid,
  toHackathonLeaderInput,
  toHackathonTeammateInputs,
  type LeaderFormState,
  type RosterFormRow,
} from "../hackathons/components/HackathonRosterEditor";
import { TeamScreenshotPicker } from "../hackathons/components/HackathonTeamRoster";

function buildInitialRosterRows(
  minTeamSize: number,
  existingTeam?: HackathonTeamDto,
  defaultDepartment = "",
  defaultCollege = "",
): RosterFormRow[] {
  if (existingTeam) {
    const teammates = existingTeam.roster
      .filter((m) => m.role !== "leader")
      .map((m) => ({
        fullName: m.fullName,
        enrollmentNumber: m.enrollmentNumber ?? "",
        email: m.email ?? "",
        phone: m.phone ?? "",
        college: defaultCollege || (m.college ?? ""),
        department: defaultDepartment || (m.department ?? ""),
        branch: m.branch ?? "",
        year: m.year != null ? String(m.year) : "",
      }));
    const needed = Math.max(0, minTeamSize - 1 - teammates.length);
    return [
      ...teammates,
      ...Array.from({ length: needed }, () =>
        emptyRosterRow(
          defaultDepartment ? [defaultDepartment] : [],
          defaultCollege ? [defaultCollege] : [],
        ),
      ),
    ];
  }
  const initialTeammates = Math.max(0, minTeamSize - 1);
  return Array.from({ length: initialTeammates }, () =>
    emptyRosterRow(
      defaultDepartment ? [defaultDepartment] : [],
      defaultCollege ? [defaultCollege] : [],
    ),
  );
}

export function HackathonRegistrationForm({
  hackathon,
  profileUser,
  existingTeam,
  onSuccess,
}: {
  hackathon: HackathonDto;
  profileUser: UserPublicDto;
  existingTeam?: HackathonTeamDto | undefined;
  onSuccess: () => void;
}) {
  const { pushErrorToast, showErrorToast, showSuccessToast } = useToast();
  const [searchParams] = useSearchParams();
  const isEditMode = Boolean(existingTeam);
  const tracks = hackathon.tracks ?? [];
  const minSize = Math.max(1, hackathon.minTeamSize);
  const maxSize = Math.max(minSize, hackathon.maxTeamSize);
  const sizeOptions = Array.from(
    { length: maxSize - minSize + 1 },
    (_, idx) => minSize + idx,
  );

  const allowedColleges = hackathon.allowedColleges ?? [];
  const allowedDepartments = hackathon.allowedDepartments ?? [];
  const lockedCollege =
    allowedColleges.length === 1 ? (allowedColleges[0] ?? "") : "";
  const lockedDepartment =
    allowedDepartments.length === 1 ? (allowedDepartments[0] ?? "") : "";
  const needsEligibilityConfirm = hasSpecificEligibility(hackathon);

  const existingLeader = existingTeam?.roster.find((m) => m.role === "leader");
  const initialRows = buildInitialRosterRows(
    minSize,
    existingTeam,
    lockedDepartment,
    lockedCollege,
  );

  const [teamName, setTeamName] = useState(existingTeam?.name ?? "");
  const [teamCollege, setTeamCollege] = useState(
    lockedCollege || (existingLeader?.college ?? ""),
  );
  const [selectedSize, setSelectedSize] = useState(
    Math.min(maxSize, Math.max(minSize, initialRows.length + 1)),
  );
  const [leaderForm, setLeaderForm] = useState<LeaderFormState>(() =>
    buildLeaderFormState(
      profileUser,
      existingLeader,
      allowedDepartments,
      allowedColleges,
    ),
  );
  const [rosterRows, setRosterRows] = useState<RosterFormRow[]>(initialRows);
  const requestedTrack = searchParams.get("track") ?? "";
  const [selectedTrack, setSelectedTrack] = useState(
    existingTeam?.track ??
      (requestedTrack && tracks.includes(requestedTrack)
        ? requestedTrack
        : (tracks[0] ?? "")),
  );
  const [utrNumber, setUtrNumber] = useState(existingTeam?.utrNumber ?? "");
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [nonRefundableAccepted, setNonRefundableAccepted] = useState(
    existingTeam?.status === "registered",
  );
  const [accuracyConfirmed, setAccuracyConfirmed] = useState(isEditMode);
  const [rulesAccepted, setRulesAccepted] = useState(isEditMode);
  const [eligibilityConfirmed, setEligibilityConfirmed] = useState(isEditMode);
  const createdTeamIdRef = useRef<string | null>(null);

  const handleSizeChange = (nextSize: number) => {
    setSelectedSize(nextSize);
    const targetTeammates = Math.max(0, nextSize - 1);
    setRosterRows((prev) => {
      if (prev.length === targetTeammates) return prev;
      if (prev.length > targetTeammates) return prev.slice(0, targetTeammates);
      return [
        ...prev,
        ...Array.from({ length: targetTeammates - prev.length }, () =>
          emptyRosterRow(allowedDepartments, allowedColleges),
        ),
      ];
    });
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      const resolvedTrack =
        tracks.length > 0
          ? selectedTrack.trim()
          : existingTeam?.track || "Open";
      const leaderInput = toHackathonLeaderInput(
        {
          ...leaderForm,
          college: leaderForm.college.trim() || teamCollege.trim(),
        },
        allowedColleges,
        allowedDepartments,
      );
      const teammateInputs = toHackathonTeammateInputs(
        rosterRows,
        allowedColleges,
        allowedDepartments,
      );

      const registerTeam = async (teamId: string) => {
        const trimmedUtr = utrNumber.trim();
        if (screenshotFile) {
          const formData = new FormData();
          formData.append(
            "payload",
            JSON.stringify({
              ...(trimmedUtr ? { utrNumber: trimmedUtr } : {}),
              ...(nonRefundableAccepted ? { nonRefundableAccepted: true } : {}),
              ...(needsEligibilityConfirm && eligibilityConfirmed
                ? { eligibilityConfirmed: true }
                : {}),
            }),
          );
          formData.append("screenshot", screenshotFile);
          await apiRequest(`/hackathons/${hackathon.id}/teams/${teamId}/register`, {
            method: "POST",
            body: formData,
            isFormData: true,
          });
          return;
        }
        await apiRequest(`/hackathons/${hackathon.id}/teams/${teamId}/register`, {
          method: "POST",
          body: {
            ...(trimmedUtr ? { utrNumber: trimmedUtr } : {}),
            ...(nonRefundableAccepted ? { nonRefundableAccepted: true } : {}),
            ...(needsEligibilityConfirm && eligibilityConfirmed
              ? { eligibilityConfirmed: true }
              : {}),
          },
        });
      };

      const targetTeamId = existingTeam?.id ?? createdTeamIdRef.current;
      if (targetTeamId) {
        await apiRequest(
          `/hackathons/${hackathon.id}/teams/${targetTeamId}`,
          {
            method: "PATCH",
            body: {
              name: teamName.trim(),
              track: resolvedTrack,
              leader: leaderInput,
              roster: teammateInputs,
            },
          },
        );
        if (!existingTeam || existingTeam.status === "forming") {
          await registerTeam(targetTeamId);
        } else if (hackathon.requiresPayment && screenshotFile) {
          const formData = new FormData();
          if (utrNumber.trim()) {
            formData.append(
              "payload",
              JSON.stringify({ utrNumber: utrNumber.trim() }),
            );
          }
          formData.append("screenshot", screenshotFile);
          await apiRequest(
            `/hackathons/${hackathon.id}/teams/${targetTeamId}/payment-screenshot`,
            {
              method: "POST",
              body: formData,
              isFormData: true,
            },
          );
        }
        return;
      }

      const created = await apiRequest<HackathonTeamDto>(
        `/hackathons/${hackathon.id}/teams`,
        {
          method: "POST",
          body: {
            name: teamName.trim(),
            track: resolvedTrack,
            needsPowerSocket: false,
            leader: leaderInput,
            roster: teammateInputs,
          },
        },
      );
      createdTeamIdRef.current = created.data.id;
      await registerTeam(created.data.id);
    },
    onSuccess: () => {
      showSuccessToast(
        isEditMode
          ? "Team details updated successfully."
          : "Team registered successfully!",
      );
      onSuccess();
    },
    onError: (err) => {
      showErrorToast(err, "Failed to save team registration.");
    },
  });

  const handleSubmit = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitMutation.isPending) {
      return;
    }
    if (teamName.trim().length < 2) {
      pushErrorToast({ message: "Team name must be at least 2 characters." });
      return;
    }
    if (
      !isLeaderFormValid(
        leaderForm,
        hackathon.eligibility,
        allowedDepartments,
        allowedColleges,
      )
    ) {
      pushErrorToast({
        message: isEnrollmentRequired(hackathon.eligibility)
          ? "Complete all required leader fields including enrollment number and 10-digit mobile."
          : "Complete all required leader fields including 10-digit mobile.",
      });
      return;
    }
    if (
      selectedSize > 1 &&
      !isRosterRowsValid(
        rosterRows,
        hackathon.eligibility,
        allowedDepartments,
        allowedColleges,
      )
    ) {
      pushErrorToast({
        message: "Complete all required details for every team member.",
      });
      return;
    }
    if (needsEligibilityConfirm && !eligibilityConfirmed) {
      pushErrorToast({
        message: "Please tick the confirmation box before registering.",
      });
      return;
    }
    if (tracks.length > 0 && !selectedTrack.trim()) {
      pushErrorToast({ message: "Please select a track or domain." });
      return;
    }
    if (hackathon.requiresPayment) {
      const needsProof =
        !existingTeam ||
        existingTeam.status === "forming" ||
        existingTeam.paymentStatus === "awaiting_screenshot" ||
        existingTeam.paymentStatus === "rejected";
      if (!UPI_REFERENCE_REGEX.test(utrNumber.trim())) {
        pushErrorToast({ message: UPI_REFERENCE_ERROR });
        return;
      }
      if (needsProof && !screenshotFile && !existingTeam?.paymentScreenshotUrl) {
        pushErrorToast({ message: "Please upload your payment screenshot." });
        return;
      }
      if (!nonRefundableAccepted) {
        pushErrorToast({
          message:
            "Please acknowledge the non-refundable registration fee policy.",
        });
        return;
      }
    }
    if (!accuracyConfirmed || !rulesAccepted) {
      pushErrorToast({
        message:
          "Please confirm team accuracy and agree to the hackathon rules.",
      });
      return;
    }
    submitMutation.mutate();
  };

  let stepCounter = 3;
  const trackStepNumber =
    tracks.length > 0 ? String(stepCounter++).padStart(2, "0") : null;
  const paymentStepNumber = hackathon.requiresPayment
    ? String(stepCounter++).padStart(2, "0")
    : null;

  return (
    <form
      onSubmit={handleSubmit}
      className="brutal-card brutal-card--white space-y-6"
      noValidate
    >
      {needsEligibilityConfirm ? <EligibilityBanner item={hackathon} /> : null}
      <section className="space-y-4">
        <div className="flex items-center gap-2 border-b border-line pb-2">
          <span className="brutal-pill brutal-pill--yellow tabular-nums">01</span>
          <h2 className="font-mono text-sm font-bold uppercase tracking-wide">
            Team Information
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Team Name *"
            placeholder="e.g. Circuit Breakers"
            value={teamName}
            onChange={(e) => {
              setTeamName(e.target.value);
            }}
            disabled={submitMutation.isPending}
          />
          <Input
            label="College / Organization (optional)"
            placeholder="e.g. School of Instrumentation"
            value={teamCollege}
            onChange={(e) => {
              setTeamCollege(e.target.value);
            }}
            disabled={submitMutation.isPending}
          />
        </div>
        <div className="space-y-1.5">
          <span className="text-sm font-medium text-ink-primary">
            Team Size *
          </span>
          <div
            role="radiogroup"
            aria-label="Team Size"
            className="flex flex-wrap gap-2"
          >
            {sizeOptions.map((size) => {
              const active = selectedSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={submitMutation.isPending}
                  onClick={() => {
                    handleSizeChange(size);
                  }}
                  className={`min-h-10 min-w-12 rounded-md border-2 px-3 py-1.5 font-mono text-xs font-bold tabular-nums transition-colors ${
                    active
                      ? "border-dark bg-accent text-ink-inverse"
                      : "border-line bg-surface text-ink-primary hover:bg-subtle"
                  }`}
                >
                  {size} {size === 1 ? "Solo" : "Members"}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2 border-b border-line pb-2">
          <span className="brutal-pill brutal-pill--yellow tabular-nums">02</span>
          <h2 className="font-mono text-sm font-bold uppercase tracking-wide">
            Team Leader Details
          </h2>
        </div>
        <HackathonLeaderSection
          leader={leaderForm}
          onChange={setLeaderForm}
          profileUser={profileUser}
          eligibility={hackathon.eligibility}
          allowedColleges={allowedColleges}
          allowedDepartments={allowedDepartments}
          disabled={submitMutation.isPending}
        />
      </section>

      {selectedSize > 1 ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-line pb-2">
            <span className="brutal-pill brutal-pill--yellow tabular-nums">
              03
            </span>
            <h2 className="font-mono text-sm font-bold uppercase tracking-wide">
              Team Member Details
            </h2>
          </div>
          <HackathonRosterEditor
            rows={rosterRows}
            onChange={setRosterRows}
            minTeamSize={selectedSize}
            maxTeamSize={selectedSize}
            eligibility={hackathon.eligibility}
            allowedColleges={allowedColleges}
            allowedDepartments={allowedDepartments}
            disabled={submitMutation.isPending}
          />
        </section>
      ) : null}

      {tracks.length > 0 && trackStepNumber ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-line pb-2">
            <span className="brutal-pill brutal-pill--yellow tabular-nums">
              {trackStepNumber}
            </span>
            <h2 className="font-mono text-sm font-bold uppercase tracking-wide">
              Select Track / Domain
            </h2>
          </div>
          <div
            role="radiogroup"
            aria-label="Select Track or Domain"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {tracks.map((track) => {
              const checked = selectedTrack === track;
              const desc = hackathon.trackDescriptions?.[track];
              return (
                <label
                  key={track}
                  className={`flex cursor-pointer items-start gap-3 rounded-md border-2 p-3 transition-colors ${
                    checked
                      ? "border-dark bg-accent/10"
                      : "border-line bg-surface hover:bg-subtle"
                  }`}
                >
                  <input
                    type="radio"
                    name="hackathon-track"
                    value={track}
                    checked={checked}
                    disabled={submitMutation.isPending}
                    onChange={() => {
                      setSelectedTrack(track);
                    }}
                    className="mt-1 h-4 w-4 accent-accent"
                  />
                  <div className="min-w-0 space-y-1">
                    <span className="block font-mono text-sm font-bold text-ink-primary">
                      {track}
                    </span>
                    {desc ? (
                      <span className="block text-xs text-ink-secondary">
                        {desc}
                      </span>
                    ) : null}
                  </div>
                </label>
              );
            })}
          </div>
        </section>
      ) : null}

      {needsEligibilityConfirm ? (
        <EligibilityConfirmBox
          item={hackathon}
          checked={eligibilityConfirmed}
          onChange={setEligibilityConfirmed}
          disabled={submitMutation.isPending}
        />
      ) : null}

      {hackathon.requiresPayment && paymentStepNumber ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-line pb-2">
            <span className="brutal-pill brutal-pill--yellow tabular-nums">
              {paymentStepNumber}
            </span>
            <h2 className="font-mono text-sm font-bold uppercase tracking-wide">
              Payment Verification
            </h2>
          </div>
          {needsEligibilityConfirm && !eligibilityConfirmed ? (
            <div className="rounded-md border border-line bg-subtle p-4 text-xs text-ink-secondary">
              Tick the box above to show the payment QR.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 rounded-md border border-line bg-subtle p-4 sm:grid-cols-[auto_1fr]">
              {hackathon.paymentQrUrl ? (
                <img
                  src={hackathon.paymentQrUrl}
                  alt="Hackathon UPI payment QR code"
                  className="h-36 w-36 rounded border border-line bg-surface object-contain p-1"
                />
              ) : null}
              <div className="space-y-2 text-xs text-ink-secondary">
                <p className="font-mono text-sm font-bold text-ink-primary tabular-nums">
                  Team Registration Fee: ₹{hackathon.feeAmount ?? 0}
                </p>
                {hackathon.upiId ? (
                  <div className="flex flex-wrap items-center gap-2 font-mono">
                    <span>UPI ID: {hackathon.upiId}</span>
                    <CopyButton value={hackathon.upiId} label="Copy UPI ID" />
                  </div>
                ) : null}
                {hackathon.bankingName ? (
                  <p className="font-mono">
                    Account Name: {hackathon.bankingName}
                  </p>
                ) : null}
                {hackathon.paymentInstructions ? (
                  <p className="whitespace-pre-line">
                    {hackathon.paymentInstructions}
                  </p>
                ) : (
                  <p>
                    One 12-digit UPI Transaction ID and payment screenshot
                    covers the entire team.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="UPI Reference Number *"
              placeholder="12-digit UPI Reference Number"
              inputMode="numeric"
              maxLength={12}
              value={utrNumber}
              error={
                utrNumber.trim().length > 0 &&
                !UPI_REFERENCE_REGEX.test(utrNumber.trim())
                  ? UPI_REFERENCE_ERROR
                  : undefined
              }
              disabled={submitMutation.isPending}
              onChange={(e) => {
                setUtrNumber(e.target.value);
              }}
            />
            <TeamScreenshotPicker
              fileName={
                screenshotFile?.name ??
                (existingTeam?.paymentScreenshotUrl
                  ? "Existing screenshot on file (upload to replace)"
                  : null)
              }
              compressing={submitMutation.isPending}
              onFileChange={setScreenshotFile}
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-primary">
            <input
              type="checkbox"
              checked={nonRefundableAccepted}
              disabled={submitMutation.isPending}
              onChange={(e) => {
                setNonRefundableAccepted(e.target.checked);
              }}
              className="mt-0.5 h-4 w-4 accent-accent"
            />
            <span>
              I understand that the registration fee is non-refundable once
              submitted.
            </span>
          </label>
        </section>
      ) : null}

      <section className="space-y-3 border-t border-line pt-4">
        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-primary">
          <input
            type="checkbox"
            checked={accuracyConfirmed}
            disabled={submitMutation.isPending}
            onChange={(e) => {
              setAccuracyConfirmed(e.target.checked);
            }}
            className="mt-0.5 h-4 w-4 accent-accent"
          />
          <span>
            I confirm that all team member details entered above are accurate.
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-primary">
          <input
            type="checkbox"
            checked={rulesAccepted}
            disabled={submitMutation.isPending}
            onChange={(e) => {
              setRulesAccepted(e.target.checked);
            }}
            className="mt-0.5 h-4 w-4 accent-accent"
          />
          <span>
            I agree to the hackathon rules and code of conduct.
          </span>
        </label>

        {(() => {
          const blockers = getHackathonFinalizationBlockers({
            teamName,
            track: tracks.length > 0 ? selectedTrack : existingTeam?.track || "Open",
            minTeamSize: minSize,
            maxTeamSize: maxSize,
            eligibility: hackathon.eligibility,
            allowedColleges,
            allowedDepartments,
            leader: leaderForm,
            rows: rosterRows,
            needsEligibilityConfirm,
            eligibilityConfirmed,
            requiresPayment: hackathon.requiresPayment,
            nonRefundableAccepted,
            utrNumber,
            hasScreenshot: Boolean(
              screenshotFile || existingTeam?.paymentScreenshotUrl,
            ),
          });
          return (
            <>
              {blockers.length > 0 ? (
                <div className="rounded-md border border-line bg-subtle p-3 text-xs">
                  <p className="font-semibold text-ink-primary">
                    Complete before submitting:
                  </p>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-ink-secondary">
                    {blockers.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={
                  submitMutation.isPending ||
                  blockers.length > 0 ||
                  !accuracyConfirmed ||
                  !rulesAccepted
                }
              >
                {submitMutation.isPending
                  ? isEditMode
                    ? "Saving Changes..."
                    : "Registering Team..."
                  : isEditMode
                    ? "Save Changes"
                    : "Register Team"}
              </Button>
            </>
          );
        })()}
      </section>
    </form>
  );
}
