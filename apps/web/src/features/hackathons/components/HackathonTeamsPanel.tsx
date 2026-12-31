import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import {
	formatHackathonProjectType,
	HACKATHON_PROJECT_TYPES,
	hasSpecificEligibility,
	UPI_REFERENCE_ERROR,
	UPI_REFERENCE_REGEX,
	type HackathonEligibility,
	type HackathonLeaderInput,
	type HackathonProjectType,
	type HackathonStatus,
	type HackathonTeamDto,
	type HackathonTeammateInput,
	type UserPublicDto,
} from "@iot-club/shared";
import { formatDateTime } from "../../../lib/format-date";
import { CopyButton } from "../../../components/ui/CopyButton";
import {
	EligibilityBanner,
	EligibilityConfirmBox,
} from "../../../components/ui/EligibilityConfirmBox";
import {
	Button,
	Card,
	Input,
	Select,
	StatusBadge,
} from "../../../components/ui/Primitives";
import {
	HackathonLeaderSection,
	HackathonRosterEditor,
	buildLeaderFormState,
	isLeaderFormValid,
	isRosterRowsValid,
	toHackathonLeaderInput,
	toHackathonTeammateInputs,
	type LeaderFormState,
	type RosterFormRow,
} from "./HackathonRosterEditor";
import {
	HackathonTeamRosterList,
	TeamScreenshotPicker,
} from "./HackathonTeamRoster";

export function HackathonTeamsPanel({
	hackathonStatus,
	registrationOpensAt,
	registrationClosesAt,
	minTeamSize = 1,
	maxTeamSize = 4,
	eligibility = "open",
	eligibilityLabel,
	eligibilityNote,
	allowedDepartments = [],
	eligibilityConfirmed = false,
	setEligibilityConfirmed,
	tracks,
	requiresPayment,
	feeAmount,
	upiId,
	bankingName,
	paymentQrUrl,
	paymentInstructions,
	teams,
	myTeam,
	isMyTeamLeader,
	isJudge,
	isAdmin = false,
	currentUserId,
	profileUser = null,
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
	screenshotFile,
	compressingScreenshot,
	onSelectScreenshot,
	resubmitUtr,
	setResubmitUtr,
	resubmitScreenshotFile,
	compressingResubmit,
	onSelectResubmitScreenshot,
	resubmittingPayment,
	onResubmitPayment,
	creatingTeam,
	updatingTeam = false,
	registeringTeam,
	checkingInMemberId,
	onCreateTeam,
	onUpdateTeam,
	onRegisterTeam,
	onCheckInMember,
}: {
	hackathonStatus: HackathonStatus;
	registrationOpensAt?: string | undefined;
	registrationClosesAt?: string | undefined;
	minTeamSize?: number;
	maxTeamSize?: number;
	eligibility?: HackathonEligibility;
	eligibilityLabel?: string | undefined;
	eligibilityNote?: string | undefined;
	allowedDepartments?: string[] | undefined;
	eligibilityConfirmed?: boolean;
	setEligibilityConfirmed?: (v: boolean) => void;
	tracks: string[];
	requiresPayment: boolean;
	feeAmount?: number | undefined;
	upiId?: string | undefined;
	bankingName?: string | undefined;
	paymentQrUrl?: string | undefined;
	paymentInstructions?: string | undefined;
	teams: HackathonTeamDto[];
	myTeam: HackathonTeamDto | undefined;
	isMyTeamLeader: boolean;
	isJudge: boolean;
	isAdmin?: boolean;
	currentUserId: string | undefined;
	profileUser?: UserPublicDto | null;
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
	screenshotFile: File | null;
	compressingScreenshot: boolean;
	onSelectScreenshot: (f: File | null) => void;
	resubmitUtr: string;
	setResubmitUtr: (v: string) => void;
	resubmitScreenshotFile: File | null;
	compressingResubmit: boolean;
	onSelectResubmitScreenshot: (f: File | null) => void;
	resubmittingPayment: boolean;
	onResubmitPayment: (teamId: string) => void;
	creatingTeam: boolean;
	updatingTeam?: boolean;
	registeringTeam: boolean;
	checkingInMemberId: string | null;
	onCreateTeam: () => void;
	onUpdateTeam?: (payload: {
		teamId: string;
		name: string;
		track: string;
		projectType: HackathonProjectType | "";
		needsPowerSocket: boolean;
		leader?: HackathonLeaderInput;
		roster: HackathonTeammateInput[];
	}) => void;
	onRegisterTeam: (teamId: string) => void;
	onCheckInMember: (
		teamId: string,
		memberId: string,
		checkedIn: boolean,
	) => void;
}) {
	const notOpenedYet = Boolean(
		registrationOpensAt && new Date(registrationOpensAt).getTime() > Date.now(),
	);
	const isPastDeadline = Boolean(
		registrationClosesAt &&
			Date.now() > new Date(registrationClosesAt).getTime(),
	);
	const isRegistrationOpen =
		hackathonStatus === "registration_open" && !notOpenedYet && !isPastDeadline;
	const isPaymentConfirmed = myTeam?.paymentStatus === "confirmed";
	const isTeamEditLocked = !isRegistrationOpen || isPaymentConfirmed;

	const eligibilityItem = {
		eligibility,
		eligibilityLabel,
		eligibilityNote,
		allowedDepartments,
	};
	const needsEligibilityConfirm = hasSpecificEligibility(eligibilityItem);
	const lockedDepartment =
		allowedDepartments.length === 1 ? (allowedDepartments[0] ?? "") : "";

	const [editName, setEditName] = useState(myTeam?.name ?? "");
	const [editTrack, setEditTrack] = useState(myTeam?.track ?? "");
	const [editProjectType, setEditProjectType] = useState<
		HackathonProjectType | ""
	>(myTeam?.projectType ?? "");
	const [editNeedsPower, setEditNeedsPower] = useState(
		myTeam?.needsPowerSocket ?? false,
	);
	const [editLeader, setEditLeader] = useState<LeaderFormState>(() =>
		buildLeaderFormState(profileUser, undefined, allowedDepartments),
	);
	const [editRosterRows, setEditRosterRows] = useState<RosterFormRow[]>([]);

	useEffect(() => {
		if (!myTeam) return;
		setEditName(myTeam.name);
		setEditTrack(myTeam.track);
		setEditProjectType(myTeam.projectType ?? "");
		setEditNeedsPower(myTeam.needsPowerSocket);
		const existingLeader = myTeam.roster.find((m) => m.role === "leader");
		setEditLeader(
			buildLeaderFormState(profileUser, existingLeader, allowedDepartments),
		);
		setEditRosterRows(
			myTeam.roster
				.filter((m) => m.role !== "leader")
				.map((m) => ({
					fullName: m.fullName,
					enrollmentNumber: m.enrollmentNumber ?? "",
					email: m.email ?? "",
					phone: m.phone ?? "",
					college: m.college ?? "",
					branch: lockedDepartment || (m.branch ?? ""),
					year: m.year != null ? String(m.year) : "",
				})),
		);
	}, [myTeam, profileUser, allowedDepartments, lockedDepartment]);

	const isUtrValid = UPI_REFERENCE_REGEX.test(utrNumber.trim());
	const utrError =
		utrNumber.trim().length > 0 && !isUtrValid
			? UPI_REFERENCE_ERROR
			: undefined;
	const isResubmitUtrValid =
		resubmitUtr.trim().length === 0 ||
		UPI_REFERENCE_REGEX.test(resubmitUtr.trim());
	const resubmitUtrError = !isResubmitUtrValid
		? UPI_REFERENCE_ERROR
		: undefined;

	return (
		<Card className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="text-base font-semibold text-ink-primary">Teams</h2>
				{notOpenedYet && registrationOpensAt ? (
					<StatusBadge tone="info">
						Opens {formatDateTime(registrationOpensAt)}
					</StatusBadge>
				) : null}
			</div>
			{currentUserId &&
			isRegistrationOpen &&
			!myTeam &&
			!isJudge &&
			!isAdmin ? (
				<div className="space-y-3 rounded-md border border-line bg-subtle p-3">
					{needsEligibilityConfirm ? (
						<EligibilityBanner item={eligibilityItem} />
					) : null}
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<Input
							label="Team Name *"
							placeholder="Team name"
							value={teamName}
							onChange={(e) => {
								setTeamName(e.target.value);
							}}
						/>
						{tracks.length > 0 ? (
							<Select
								label="Track *"
								value={teamTrack}
								onChange={(e) => {
									setTeamTrack(e.target.value);
								}}
							>
								<option value="">Select track...</option>
								{tracks.map((t) => (
									<option key={t} value={t}>
										{t}
									</option>
								))}
							</Select>
						) : (
							<Input
								label="Track *"
								placeholder="e.g. Embedded / IoT"
								value={teamTrack}
								onChange={(e) => {
									setTeamTrack(e.target.value);
								}}
							/>
						)}
						<Select
							label="Project Type"
							value={projectType}
							onChange={(e) => {
								setProjectType(e.target.value as HackathonProjectType | "");
							}}
						>
							<option value="">Select type...</option>
							{HACKATHON_PROJECT_TYPES.map((pt) => (
								<option key={pt} value={pt}>
									{formatHackathonProjectType(pt)}
								</option>
							))}
						</Select>
						<label className="flex min-h-11 items-end gap-2 pb-2 text-sm text-ink-primary">
							<input
								type="checkbox"
								className="h-4 w-4"
								checked={needsPowerSocket}
								onChange={(e) => {
									setNeedsPowerSocket(e.target.checked);
								}}
							/>
							Needs Power Socket
						</label>
					</div>
					<HackathonLeaderSection
						leader={leaderForm}
						onChange={setLeaderForm}
						profileUser={profileUser}
						eligibility={eligibility}
						allowedDepartments={allowedDepartments}
					/>
					<HackathonRosterEditor
						rows={rosterRows}
						onChange={setRosterRows}
						minTeamSize={minTeamSize}
						maxTeamSize={maxTeamSize}
						eligibility={eligibility}
						allowedDepartments={allowedDepartments}
					/>
					<Button
						size="sm"
						disabled={
							teamName.trim().length < 2 ||
							!teamTrack.trim() ||
							!isLeaderFormValid(leaderForm, eligibility, allowedDepartments) ||
							!isRosterRowsValid(rosterRows, eligibility, allowedDepartments)
						}
						loading={creatingTeam}
						onClick={onCreateTeam}
					>
						Create Team
					</Button>
				</div>
			) : null}

			{myTeam && isMyTeamLeader && isTeamEditLocked ? (
				<div className="flex items-center gap-2 rounded-md border border-line bg-subtle px-3 py-2.5 text-xs text-ink-secondary">
					<Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
					<span>
						{isPaymentConfirmed
							? "Team details cannot be edited after payment is confirmed."
							: "Registration is closed. Team details can no longer be edited."}
					</span>
				</div>
			) : null}

			{myTeam && isMyTeamLeader && !isTeamEditLocked ? (
				<div className="space-y-4 rounded-md border border-line bg-subtle p-4">
					{needsEligibilityConfirm ? (
						<EligibilityBanner item={eligibilityItem} />
					) : null}
					<div className="space-y-3">
						<p className="text-sm font-semibold text-ink-primary">
							Edit Team Details &amp; Roster
						</p>
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<Input
								label="Team Name *"
								value={editName}
								onChange={(e) => {
									setEditName(e.target.value);
								}}
							/>
							{tracks.length > 0 ? (
								<Select
									label="Track *"
									value={editTrack}
									onChange={(e) => {
										setEditTrack(e.target.value);
									}}
								>
									<option value="">Select track...</option>
									{tracks.map((t) => (
										<option key={t} value={t}>
											{t}
										</option>
									))}
								</Select>
							) : (
								<Input
									label="Track *"
									value={editTrack}
									onChange={(e) => {
										setEditTrack(e.target.value);
									}}
								/>
							)}
							<Select
								label="Project Type"
								value={editProjectType}
								onChange={(e) => {
									setEditProjectType(
										e.target.value as HackathonProjectType | "",
									);
								}}
							>
								<option value="">Select type...</option>
								{HACKATHON_PROJECT_TYPES.map((pt) => (
									<option key={pt} value={pt}>
										{formatHackathonProjectType(pt)}
									</option>
								))}
							</Select>
							<label className="flex min-h-11 items-end gap-2 pb-2 text-sm text-ink-primary">
								<input
									type="checkbox"
									className="h-4 w-4"
									checked={editNeedsPower}
									onChange={(e) => {
										setEditNeedsPower(e.target.checked);
									}}
								/>
								Needs Power Socket
							</label>
						</div>
						<HackathonLeaderSection
							leader={editLeader}
							onChange={setEditLeader}
							profileUser={profileUser}
							eligibility={eligibility}
							allowedDepartments={allowedDepartments}
						/>
						<HackathonRosterEditor
							rows={editRosterRows}
							onChange={setEditRosterRows}
							minTeamSize={minTeamSize}
							maxTeamSize={maxTeamSize}
							eligibility={eligibility}
							allowedDepartments={allowedDepartments}
						/>
						{onUpdateTeam ? (
							<Button
								size="sm"
								variant="secondary"
								disabled={
									editName.trim().length < 2 ||
									!editTrack.trim() ||
									!isLeaderFormValid(
										editLeader,
										eligibility,
										allowedDepartments,
									) ||
									!isRosterRowsValid(
										editRosterRows,
										eligibility,
										allowedDepartments,
									)
								}
								loading={updatingTeam}
								onClick={() => {
									onUpdateTeam({
										teamId: myTeam.id,
										name: editName.trim(),
										track: editTrack.trim(),
										projectType: editProjectType,
										needsPowerSocket: editNeedsPower,
										leader: toHackathonLeaderInput(editLeader),
										roster: toHackathonTeammateInputs(editRosterRows),
									});
								}}
							>
								Save Team Details
							</Button>
						) : null}
					</div>
				</div>
			) : null}

			{myTeam &&
			isMyTeamLeader &&
			myTeam.status === "forming" &&
			isRegistrationOpen ? (
				<div className="space-y-4 rounded-md border border-line bg-subtle p-4">
					{needsEligibilityConfirm && setEligibilityConfirmed ? (
						<EligibilityConfirmBox
							item={eligibilityItem}
							checked={eligibilityConfirmed}
							onChange={setEligibilityConfirmed}
							disabled={registeringTeam}
						/>
					) : null}
					{requiresPayment ? (
						<div className="space-y-4 rounded-md border border-line bg-surface p-4">
							<div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
								<div className="space-y-1.5 text-xs">
									<p className="text-sm font-semibold text-ink-primary">
										Team Payment Details
										{feeAmount != null ? (
											<span className="ml-2 font-mono text-accent-text tabular-nums">
												₹{feeAmount}
											</span>
										) : null}
									</p>
									<p className="text-ink-secondary">
										One 12-digit UPI Transaction ID and payment screenshot
										covers the entire team.
									</p>
									{upiId ? (
										<div className="flex flex-wrap items-center gap-2 pt-1">
											<span className="text-ink-muted">UPI ID:</span>
											<span className="font-mono font-medium text-ink-primary">
												{upiId}
											</span>
											<CopyButton value={upiId} label="Copy UPI ID" />
										</div>
									) : null}
									{bankingName ? (
										<p className="text-ink-secondary">
											<span className="text-ink-muted">Banking Name:</span>{" "}
											<span className="font-medium text-ink-primary">
												{bankingName}
											</span>
										</p>
									) : null}
									{paymentInstructions ? (
										<p className="whitespace-pre-line text-ink-secondary">
											{paymentInstructions}
										</p>
									) : null}
								</div>
								{paymentQrUrl ? (
									<div className="shrink-0 rounded-md border border-line bg-subtle p-2">
										<img
											src={paymentQrUrl}
											alt="Hackathon payment QR code"
											className="h-32 w-32 object-contain"
										/>
									</div>
								) : null}
							</div>
							<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
								<Input
									label="UPI Transaction ID"
									placeholder="Enter 12-digit UPI Transaction ID"
									maxLength={12}
									error={utrError}
									value={utrNumber}
									onChange={(e) => {
										setUtrNumber(e.target.value);
									}}
								/>
								<TeamScreenshotPicker
									fileName={screenshotFile?.name ?? null}
									compressing={compressingScreenshot}
									onFileChange={onSelectScreenshot}
								/>
							</div>
							<label className="inline-flex items-center gap-2 text-xs text-ink-primary">
								<input
									type="checkbox"
									checked={nonRefundableAccepted}
									onChange={(e) => {
										setNonRefundableAccepted(e.target.checked);
									}}
								/>
								I acknowledge that paid hackathon registrations are
								non-refundable.
							</label>
						</div>
					) : null}
					<Button
						size="sm"
						disabled={
							registeringTeam ||
							compressingScreenshot ||
							(needsEligibilityConfirm && !eligibilityConfirmed) ||
							(requiresPayment &&
								(!nonRefundableAccepted || !isUtrValid || !screenshotFile))
						}
						loading={registeringTeam || compressingScreenshot}
						onClick={() => {
							onRegisterTeam(myTeam.id);
						}}
					>
						{compressingScreenshot
							? "Uploading…"
							: registeringTeam
								? "Submitting…"
								: "Finalize Team Registration"}
					</Button>
				</div>
			) : null}

			{myTeam &&
			myTeam.status === "registered" &&
			requiresPayment &&
			isMyTeamLeader &&
			(myTeam.paymentStatus === "rejected" ||
				myTeam.paymentStatus === "awaiting_screenshot") ? (
				<div className="space-y-3 rounded-md border border-danger-border bg-danger-bg/20 p-4">
					<div className="space-y-1">
						<p className="text-sm font-semibold text-ink-primary">
							{myTeam.paymentStatus === "rejected"
								? "Payment Rejected — Resubmit Proof"
								: "Upload Missing Payment Screenshot"}
						</p>
						{myTeam.rejectionReason ? (
							<p className="text-xs text-danger-text">
								Reason: {myTeam.rejectionReason}
							</p>
						) : null}
					</div>
					<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
						<Input
							label="Updated UPI Transaction ID"
							placeholder={
								myTeam.utrNumber ?? "Enter 12-digit UPI Transaction ID"
							}
							maxLength={12}
							error={resubmitUtrError}
							value={resubmitUtr}
							onChange={(e) => {
								setResubmitUtr(e.target.value);
							}}
						/>
						<TeamScreenshotPicker
							fileName={resubmitScreenshotFile?.name ?? null}
							compressing={compressingResubmit}
							onFileChange={onSelectResubmitScreenshot}
						/>
					</div>
					<Button
						size="sm"
						disabled={
							resubmittingPayment ||
							compressingResubmit ||
							!isResubmitUtrValid ||
							!resubmitScreenshotFile
						}
						loading={resubmittingPayment || compressingResubmit}
						onClick={() => {
							onResubmitPayment(myTeam.id);
						}}
					>
						{compressingResubmit
							? "Uploading…"
							: resubmittingPayment
								? "Submitting…"
								: "Resubmit Payment Proof"}
					</Button>
				</div>
			) : null}

			<HackathonTeamRosterList
				teams={teams}
				myTeamId={myTeam?.id}
				isAdmin={isAdmin}
				checkingInMemberId={checkingInMemberId}
				onCheckInMember={onCheckInMember}
			/>
		</Card>
	);
}
