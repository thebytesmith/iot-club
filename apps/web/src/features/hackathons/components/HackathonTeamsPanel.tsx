import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Lock } from "lucide-react";
import {
	formatHackathonProjectType,
	getEligibilityDisplayLabel,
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
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import {
	EligibilityBanner,
	EligibilityConfirmBox,
} from "../../../components/ui/EligibilityConfirmBox";
import {
	Button,
	Card,
	Checkbox,
	Input,
	Select,
	StatusBadge,
} from "../../../components/ui/Primitives";
import {
	HackathonLeaderSection,
	HackathonRosterEditor,
	buildLeaderFormState,
	getHackathonFinalizationBlockers,
	isLeaderFormValid,
	isRosterRowsValid,
	toHackathonLeaderInput,
	toHackathonTeammateInputs,
	type LeaderFormState,
	type RosterFormRow,
} from "./HackathonRosterEditor";
import { HackathonMyTeamCard } from "./HackathonMyTeamCard";
import {
	HackathonTeamRosterList,
	TeamScreenshotPicker,
} from "./HackathonTeamRoster";

const EMPTY_STRINGS: string[] = [];

export function HackathonTeamsPanel({
	mode = "all",
	showEligibilityBanner = true,
	hackathonStatus,
	registrationOpensAt,
	registrationClosesAt,
	minTeamSize = 1,
	maxTeamSize = 4,
	eligibility = "open",
	eligibilityLabel,
	eligibilityNote,
	allowedColleges = EMPTY_STRINGS,
	allowedDepartments = EMPTY_STRINGS,
	eligibilityConfirmed = false,
	setEligibilityConfirmed,
	tracks,
	requiresPayment,
	feeAmount,
	postRegistrationMessage,
	rulesUrl,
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
	onAdminUpdateTeam,
	onCancelTeam,
	onDeleteTeam,
	onRegisterTeam,
	onCheckInMember,
}: {
	mode?: "all" | "my-team" | "teams-list";
	showEligibilityBanner?: boolean;
	hackathonStatus: HackathonStatus;
	registrationOpensAt?: string | undefined;
	registrationClosesAt?: string | undefined;
	minTeamSize?: number;
	maxTeamSize?: number;
	eligibility?: HackathonEligibility;
	eligibilityLabel?: string | undefined;
	eligibilityNote?: string | undefined;
	allowedColleges?: string[] | undefined;
	allowedDepartments?: string[] | undefined;
	eligibilityConfirmed?: boolean;
	setEligibilityConfirmed?: (v: boolean) => void;
	tracks: string[];
	requiresPayment: boolean;
	feeAmount?: number | undefined;
	postRegistrationMessage?: string | undefined;
	rulesUrl?: string | undefined;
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
	}) => unknown;
	onAdminUpdateTeam?: (payload: {
		teamId: string;
		name: string;
		track: string;
		projectType: HackathonProjectType | "";
		needsPowerSocket: boolean;
		leader?: HackathonLeaderInput;
		roster: HackathonTeammateInput[];
	}) => unknown;
	onCancelTeam?: (teamId: string) => void;
	onDeleteTeam?: (teamId: string) => void;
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
	const isFinalizedLocked =
		myTeam?.status === "registered" &&
		myTeam.paymentStatus !== "rejected" &&
		myTeam.paymentStatus !== "flagged_hold";
	const isTeamEditLocked = !isRegistrationOpen || isFinalizedLocked;

	const eligibilityItem = {
		eligibility,
		eligibilityLabel,
		eligibilityNote,
		allowedColleges,
		allowedDepartments,
	};
	const needsEligibilityConfirm = hasSpecificEligibility(eligibilityItem);
	const lockedCollege =
		allowedColleges.length === 1 ? (allowedColleges[0] ?? "") : "";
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
		buildLeaderFormState(
			profileUser,
			undefined,
			allowedDepartments,
			allowedColleges,
		),
	);
	const [editRosterRows, setEditRosterRows] = useState<RosterFormRow[]>([]);
	const [adminEditTeam, setAdminEditTeam] = useState<HackathonTeamDto | null>(
		null,
	);
	const [pendingAdminAction, setPendingAdminAction] = useState<{
		type: "cancel" | "delete";
		team: HackathonTeamDto;
	} | null>(null);
	const adminEditRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		if (!adminEditTeam) return;
		if (typeof adminEditRef.current?.scrollIntoView === "function") {
			adminEditRef.current.scrollIntoView({
				behavior: "smooth",
				block: "start",
			});
		} else if (typeof window.scrollTo === "function") {
			window.scrollTo({ top: 0, behavior: "smooth" });
		}
	}, [adminEditTeam?.id]);
	const [adminEditName, setAdminEditName] = useState("");
	const [adminEditTrack, setAdminEditTrack] = useState("");
	const [adminEditProjectType, setAdminEditProjectType] = useState<
		HackathonProjectType | ""
	>("");
	const [adminEditNeedsPower, setAdminEditNeedsPower] = useState(false);
	const [adminEditLeader, setAdminEditLeader] = useState<LeaderFormState>(() =>
		buildLeaderFormState(null),
	);
	const [adminEditRoster, setAdminEditRoster] = useState<RosterFormRow[]>([]);

	const startAdminEdit = (team: HackathonTeamDto) => {
		setAdminEditTeam(team);
		setAdminEditName(team.name);
		setAdminEditTrack(team.track);
		setAdminEditProjectType(team.projectType ?? "");
		setAdminEditNeedsPower(team.needsPowerSocket);
		const existingLeader = team.roster.find((m) => m.role === "leader");
		setAdminEditLeader(
			buildLeaderFormState(
				null,
				existingLeader,
				allowedDepartments,
				allowedColleges,
			),
		);
		setAdminEditRoster(
			team.roster
				.filter((m) => m.role !== "leader")
				.map((m) => ({
					fullName: m.fullName,
					enrollmentNumber: m.enrollmentNumber ?? "",
					email: m.email ?? "",
					phone: m.phone ?? "",
					college: lockedCollege || (m.college ?? ""),
					department: lockedDepartment || (m.department ?? ""),
					branch: m.branch ?? "",
					year: m.year != null ? String(m.year) : "",
				})),
		);
	};

	useEffect(() => {
		if (!myTeam) return;
		setEditName(myTeam.name);
		setEditTrack(myTeam.track);
		setEditProjectType(myTeam.projectType ?? "");
		setEditNeedsPower(myTeam.needsPowerSocket);
		const existingLeader = myTeam.roster.find((m) => m.role === "leader");
		setEditLeader(
			buildLeaderFormState(
				profileUser,
				existingLeader,
				allowedDepartments,
				allowedColleges,
			),
		);
		setEditRosterRows(
			myTeam.roster
				.filter((m) => m.role !== "leader")
				.map((m) => ({
					fullName: m.fullName,
					enrollmentNumber: m.enrollmentNumber ?? "",
					email: m.email ?? "",
					phone: m.phone ?? "",
					college: lockedCollege || (m.college ?? ""),
					department: lockedDepartment || (m.department ?? ""),
					branch: m.branch ?? "",
					year: m.year != null ? String(m.year) : "",
				})),
		);
	}, [
		myTeam,
		profileUser,
		allowedColleges,
		allowedDepartments,
		lockedCollege,
		lockedDepartment,
	]);

	const [teamStep, setTeamStep] = useState<1 | 2>(1);
	const [advancingToPayment, setAdvancingToPayment] = useState(false);

	useEffect(() => {
		setTeamStep(1);
	}, [myTeam?.id, requiresPayment]);

	const step1RosterBlockers = myTeam
		? getHackathonFinalizationBlockers({
				teamName: editName,
				track: editTrack,
				minTeamSize,
				maxTeamSize,
				eligibility,
				allowedColleges,
				allowedDepartments,
				leader: editLeader,
				rows: editRosterRows,
				needsEligibilityConfirm: false,
				eligibilityConfirmed: true,
				requiresPayment: false,
				nonRefundableAccepted: true,
				utrNumber: "",
				hasScreenshot: true,
			})
		: [];

	const finalizationBlockers = myTeam
		? getHackathonFinalizationBlockers({
				teamName: editName,
				track: editTrack,
				minTeamSize,
				maxTeamSize,
				eligibility,
				allowedColleges,
				allowedDepartments,
				leader: editLeader,
				rows: editRosterRows,
				needsEligibilityConfirm,
				eligibilityConfirmed,
				requiresPayment,
				nonRefundableAccepted,
				utrNumber,
				hasScreenshot: Boolean(screenshotFile || myTeam.paymentScreenshotUrl),
			})
		: [];

	const step2PaymentBlockers = finalizationBlockers.filter(
		(b) => !step1RosterBlockers.includes(b),
	);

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

	const showMyTeam = mode === "all" || mode === "my-team";
	const showTeamsList = mode === "all" || mode === "teams-list";

	return (
		<Card className="space-y-4">
			{showMyTeam || !isAdmin ? (
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h2 className="text-base font-semibold text-ink-primary">
						{mode === "my-team" ? "My Team" : "Teams"}
					</h2>
					{notOpenedYet && registrationOpensAt ? (
						<StatusBadge tone="info">
							Opens {formatDateTime(registrationOpensAt)}
						</StatusBadge>
					) : null}
				</div>
			) : null}
			{showMyTeam &&
			currentUserId &&
			isRegistrationOpen &&
			!myTeam &&
			!isJudge &&
			!isAdmin ? (
				<div className="space-y-3 rounded-md border border-line bg-subtle p-3">
					{showEligibilityBanner && needsEligibilityConfirm ? (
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
						<div className="flex min-h-11 items-center pt-5">
							<Checkbox
								label="Needs Power Socket"
								checked={needsPowerSocket}
								onChange={setNeedsPowerSocket}
							/>
						</div>
					</div>
					<HackathonLeaderSection
						leader={leaderForm}
						onChange={setLeaderForm}
						profileUser={profileUser}
						eligibility={eligibility}
						allowedColleges={allowedColleges}
						allowedDepartments={allowedDepartments}
					/>
					<HackathonRosterEditor
						rows={rosterRows}
						onChange={setRosterRows}
						minTeamSize={minTeamSize}
						maxTeamSize={maxTeamSize}
						eligibility={eligibility}
						allowedColleges={allowedColleges}
						allowedDepartments={allowedDepartments}
					/>
					<Button
						size="sm"
						disabled={
							teamName.trim().length < 2 ||
							!teamTrack.trim() ||
							!isLeaderFormValid(
								leaderForm,
								eligibility,
								allowedDepartments,
								allowedColleges,
								false,
							) ||
							!isRosterRowsValid(
								rosterRows,
								eligibility,
								allowedDepartments,
								allowedColleges,
								false,
							)
						}
						loading={creatingTeam}
						onClick={onCreateTeam}
					>
						Save Draft Team
					</Button>
				</div>
			) : null}

			{showMyTeam &&
			myTeam &&
			(myTeam.status === "registered" || !isMyTeamLeader || isTeamEditLocked) ? (
				<HackathonMyTeamCard
					team={myTeam}
					requiresPayment={requiresPayment}
					postRegistrationMessage={postRegistrationMessage}
					rulesUrl={rulesUrl}
					isRegistrationLocked={!isRegistrationOpen}
				/>
			) : null}

			{showMyTeam && myTeam && isMyTeamLeader && isTeamEditLocked ? (
				<div className="flex items-center gap-2 rounded-md border border-line bg-subtle px-3 py-2.5 text-xs text-ink-secondary">
					<Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
					<span>
						{isPaymentConfirmed
							? "Team details are locked after payment confirmation. Need a roster change? Contact an organizer."
							: myTeam.status === "registered"
								? "Team details are locked after finalization. Edits are only re-enabled if payment is rejected or placed on hold. Need a roster change? Contact an organizer."
								: "Registration is closed. Team details can no longer be edited."}
					</span>
				</div>
			) : null}

			{showMyTeam && myTeam && isMyTeamLeader && !isTeamEditLocked ? (
				<div className="space-y-5">
					{requiresPayment && myTeam.status === "forming" ? (
						<div
							aria-label="Registration steps"
							className="flex flex-wrap items-center gap-2 border-b border-line pb-3 text-xs"
						>
							<button
								type="button"
								onClick={() => {
									setTeamStep(1);
								}}
								className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
									teamStep === 1
										? "border border-accent bg-accent-soft text-accent-text"
										: "border border-line bg-subtle text-ink-secondary hover:text-ink-primary"
								}`}
							>
								<span>1. Team &amp; Roster</span>
							</button>
							<ArrowRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
							<span
								className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${
									teamStep === 2
										? "border border-accent bg-accent-soft text-accent-text"
										: "border border-line bg-subtle text-ink-muted"
								}`}
							>
								<span>2. Payment &amp; Finalize</span>
							</span>
						</div>
					) : null}

					{!requiresPayment || myTeam.status !== "forming" || teamStep === 1 ? (
						<div className="space-y-4">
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
								<label className="flex min-h-11 cursor-pointer items-center gap-2.5 pt-5 text-sm text-ink-primary select-none">
									<span className="relative inline-flex h-4 w-4 shrink-0 items-center justify-center">
										<input
											type="checkbox"
											className="peer sr-only"
											checked={editNeedsPower}
											onChange={(e) => {
												setEditNeedsPower(e.target.checked);
											}}
										/>
										<span className="flex h-4 w-4 items-center justify-center rounded border border-line bg-surface transition-colors peer-checked:border-line peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40">
											{editNeedsPower ? (
												<Check
													className="h-3 w-3 stroke-[2.5] text-ink-inverse"
													aria-hidden="true"
												/>
											) : null}
										</span>
									</span>
									Needs Power Socket
								</label>
							</div>
							<HackathonLeaderSection
								leader={editLeader}
								onChange={setEditLeader}
								profileUser={profileUser}
								eligibility={eligibility}
								allowedColleges={allowedColleges}
								allowedDepartments={allowedDepartments}
							/>
							<HackathonRosterEditor
								rows={editRosterRows}
								onChange={setEditRosterRows}
								minTeamSize={minTeamSize}
								maxTeamSize={maxTeamSize}
								eligibility={eligibility}
								allowedColleges={allowedColleges}
								allowedDepartments={allowedDepartments}
							/>

							{step1RosterBlockers.length > 0 ? (
								<div className="rounded-md border border-line bg-subtle p-3 text-xs">
									<p className="font-semibold text-ink-primary">
										Complete team details before continuing:
									</p>
									<ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-ink-secondary">
										{step1RosterBlockers.map((blocker) => (
											<li key={blocker}>{blocker}</li>
										))}
									</ul>
								</div>
							) : null}

							{!requiresPayment && myTeam.status === "forming" ? (
								<>
									{needsEligibilityConfirm && setEligibilityConfirmed ? (
										<EligibilityConfirmBox
											item={eligibilityItem}
											checked={eligibilityConfirmed}
											onChange={setEligibilityConfirmed}
											disabled={registeringTeam}
										/>
									) : null}
									<p className="text-xs text-ink-secondary">
										<span className="font-medium text-ink-primary">Note:</span>{" "}
										Team details and roster will be locked once you finalize
										registration.
									</p>
								</>
							) : null}

							<div className="mt-8 flex flex-wrap items-center gap-2 border-t border-line pt-4">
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
												allowedColleges,
												myTeam.status === "registered",
											) ||
											!isRosterRowsValid(
												editRosterRows,
												eligibility,
												allowedDepartments,
												allowedColleges,
												myTeam.status === "registered",
											)
										}
										loading={updatingTeam && !advancingToPayment}
										onClick={() => {
											void onUpdateTeam({
												teamId: myTeam.id,
												name: editName.trim(),
												track: editTrack.trim(),
												projectType: editProjectType,
												needsPowerSocket: editNeedsPower,
												leader: toHackathonLeaderInput(
													editLeader,
													allowedColleges,
													allowedDepartments,
												),
												roster: toHackathonTeammateInputs(
													editRosterRows,
													allowedColleges,
													allowedDepartments,
												),
											});
										}}
									>
										{myTeam.status === "forming"
											? "Save Draft"
											: "Save Team Details"}
									</Button>
								) : null}

								{requiresPayment && myTeam.status === "forming" ? (
									<Button
										size="sm"
										disabled={
											step1RosterBlockers.length > 0 ||
											advancingToPayment ||
											updatingTeam
										}
										loading={advancingToPayment}
										onClick={async () => {
											if (!onUpdateTeam) {
												setTeamStep(2);
												return;
											}
											setAdvancingToPayment(true);
											try {
												await onUpdateTeam({
													teamId: myTeam.id,
													name: editName.trim(),
													track: editTrack.trim(),
													projectType: editProjectType,
													needsPowerSocket: editNeedsPower,
													leader: toHackathonLeaderInput(
														editLeader,
														allowedColleges,
														allowedDepartments,
													),
													roster: toHackathonTeammateInputs(
														editRosterRows,
														allowedColleges,
														allowedDepartments,
													),
												});
												setTeamStep(2);
											} finally {
												setAdvancingToPayment(false);
											}
										}}
									>
						Save &amp; Continue to Payment <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
									</Button>
								) : !requiresPayment && myTeam.status === "forming" ? (
									<Button
										size="sm"
										disabled={
											registeringTeam || finalizationBlockers.length > 0
										}
										loading={registeringTeam}
										onClick={() => {
											onRegisterTeam(myTeam.id);
										}}
									>
										Finalize Team Registration
									</Button>
								) : null}
							</div>
						</div>
					) : null}
				</div>
			) : null}

			{showMyTeam &&
			myTeam &&
			isMyTeamLeader &&
			myTeam.status === "forming" &&
			requiresPayment &&
			teamStep === 2 &&
			isRegistrationOpen ? (
				<div className="space-y-4">
					<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-subtle px-3.5 py-2.5 text-xs">
						<div className="min-w-0 space-y-0.5">
							<p className="font-semibold text-ink-primary">
								{editName} · {editTrack} · {1 + editRosterRows.length}/
								{maxTeamSize} members
							</p>
							<p className="truncate text-ink-secondary">
								{[
									editLeader.fullName,
									...editRosterRows.map((r) => r.fullName),
								]
									.filter(Boolean)
									.join(", ")}
							</p>
						</div>
						<Button
							size="sm"
							variant="secondary"
							onClick={() => {
								setTeamStep(1);
							}}
						>
							&larr; Edit Team
						</Button>
					</div>

					{needsEligibilityConfirm && setEligibilityConfirmed ? (
						<Checkbox
							label={
								<span className="text-xs">
									I confirm all team members meet the eligibility criteria (
									{eligibilityLabel ||
										getEligibilityDisplayLabel(eligibilityItem)}
									).
								</span>
							}
							checked={eligibilityConfirmed}
							disabled={registeringTeam}
							onChange={setEligibilityConfirmed}
						/>
					) : null}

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
									One 12-digit UPI Reference Number and payment screenshot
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
								label="UPI Reference Number *"
								placeholder="Enter 12-digit UPI Reference Number"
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
						<Checkbox
							label={
								<span className="text-xs">
									I acknowledge that paid hackathon registrations are
									non-refundable.
								</span>
							}
							checked={nonRefundableAccepted}
							onChange={setNonRefundableAccepted}
						/>
					</div>

					{step2PaymentBlockers.length > 0 ? (
						<div className="rounded-md border border-line bg-subtle p-3 text-xs">
							<p className="font-semibold text-ink-primary">
								Complete before finalizing:
							</p>
							<ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-ink-secondary">
								{step2PaymentBlockers.map((blocker) => (
									<li key={blocker}>{blocker}</li>
								))}
							</ul>
						</div>
					) : null}

					<p className="text-xs text-ink-secondary">
						<span className="font-medium text-ink-primary">Note:</span> Our
						team will verify payment details. Once verified, the registered team
						leader will receive confirmation.
					</p>
					<Button
						size="sm"
						disabled={
							registeringTeam ||
							compressingScreenshot ||
							finalizationBlockers.length > 0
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
								: "Submit Payment & Finalize"}
					</Button>
				</div>
			) : null}

			{showMyTeam &&
			myTeam &&
			myTeam.status === "registered" &&
			requiresPayment &&
			isMyTeamLeader &&
			(myTeam.paymentStatus === "rejected" ||
				myTeam.paymentStatus === "flagged_hold" ||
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
							label="Updated UPI Reference Number"
							placeholder={
								myTeam.utrNumber ?? "Enter 12-digit UPI Reference Number"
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

			{showTeamsList ? (
				<>
					{isAdmin && adminEditTeam ? (
						<div
							ref={adminEditRef}
							className="scroll-mt-4 space-y-3 rounded-md border border-line bg-subtle p-4"
						>
							<div className="flex items-center justify-between gap-2">
								<p className="text-sm font-semibold text-ink-primary">
									Admin Edit Team: {adminEditTeam.name}
								</p>
								<Button
									size="sm"
									variant="ghost"
									onClick={() => {
										setAdminEditTeam(null);
									}}
								>
									Close
								</Button>
							</div>
							<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<Input
									label="Team Name *"
									value={adminEditName}
									onChange={(e) => {
										setAdminEditName(e.target.value);
									}}
								/>
								{tracks.length > 0 ? (
									<Select
										label="Track *"
										value={adminEditTrack}
										onChange={(e) => {
											setAdminEditTrack(e.target.value);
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
										value={adminEditTrack}
										onChange={(e) => {
											setAdminEditTrack(e.target.value);
										}}
									/>
								)}
								<Select
									label="Project Type"
									value={adminEditProjectType}
									onChange={(e) => {
										setAdminEditProjectType(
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
								<label className="flex min-h-11 items-center gap-2 pt-5 text-sm text-ink-primary">
									<input
										type="checkbox"
										className="h-4 w-4"
										checked={adminEditNeedsPower}
										onChange={(e) => {
											setAdminEditNeedsPower(e.target.checked);
										}}
									/>
									Needs Power Socket
								</label>
							</div>
							<HackathonLeaderSection
								leader={adminEditLeader}
								onChange={setAdminEditLeader}
								mode="admin"
								eligibility={eligibility}
								allowedColleges={allowedColleges}
								allowedDepartments={allowedDepartments}
							/>
							<HackathonRosterEditor
								rows={adminEditRoster}
								onChange={setAdminEditRoster}
								minTeamSize={minTeamSize}
								maxTeamSize={maxTeamSize}
								eligibility={eligibility}
								allowedColleges={allowedColleges}
								allowedDepartments={allowedDepartments}
							/>
							<div className="flex flex-wrap gap-2">
								{onAdminUpdateTeam ? (
									<Button
										size="sm"
										onClick={() => {
											void onAdminUpdateTeam({
												teamId: adminEditTeam.id,
												name: adminEditName.trim(),
												track: adminEditTrack.trim(),
												projectType: adminEditProjectType,
												needsPowerSocket: adminEditNeedsPower,
												leader: toHackathonLeaderInput(
													adminEditLeader,
													allowedColleges,
													allowedDepartments,
												),
												roster: toHackathonTeammateInputs(
													adminEditRoster,
													allowedColleges,
													allowedDepartments,
												),
											});
											setAdminEditTeam(null);
										}}
									>
										Save Admin Edit
									</Button>
								) : null}
								{onCancelTeam && adminEditTeam.status !== "cancelled" ? (
									<Button
										size="sm"
										variant="secondary"
										onClick={() => {
											setPendingAdminAction({
												type: "cancel",
												team: adminEditTeam,
											});
										}}
									>
										Cancel Team
									</Button>
								) : null}
								{onDeleteTeam &&
								!adminEditTeam.utrNumber &&
								!adminEditTeam.paymentScreenshotUrl &&
								(!adminEditTeam.paymentStatus ||
									adminEditTeam.paymentStatus === "not_required") ? (
									<Button
										size="sm"
										variant="danger"
										onClick={() => {
											setPendingAdminAction({
												type: "delete",
												team: adminEditTeam,
											});
										}}
									>
										Delete Team
									</Button>
								) : null}
							</div>
						</div>
					) : null}
					<HackathonTeamRosterList
						teams={teams}
						tracks={tracks}
						myTeamId={myTeam?.id}
						isAdmin={isAdmin}
						checkingInMemberId={checkingInMemberId}
						onCheckInMember={onCheckInMember}
						onAdminEditTeam={isAdmin ? startAdminEdit : undefined}
					/>
				</>
			) : null}
			<ConfirmDialog
				open={Boolean(pendingAdminAction)}
				title={
					pendingAdminAction?.type === "delete"
						? "Delete Team?"
						: "Cancel Team?"
				}
				description={
					pendingAdminAction?.type === "delete"
						? `Permanently delete team "${pendingAdminAction.team.name}"? This cannot be undone.`
						: `Cancel team "${pendingAdminAction?.team.name ?? ""}"? Their registration will be marked cancelled.`
				}
				confirmLabel={
					pendingAdminAction?.type === "delete"
						? "Delete Team"
						: "Cancel Team"
				}
				tone={pendingAdminAction?.type === "delete" ? "danger" : "warning"}
				onConfirm={() => {
					if (!pendingAdminAction) return;
					if (pendingAdminAction.type === "delete") {
						onDeleteTeam?.(pendingAdminAction.team.id);
					} else {
						onCancelTeam?.(pendingAdminAction.team.id);
					}
					setPendingAdminAction(null);
					setAdminEditTeam(null);
				}}
				onCancel={() => {
					setPendingAdminAction(null);
				}}
			/>
		</Card>
	);
}
