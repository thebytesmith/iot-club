import {
	HACKATHON_PROJECT_TYPES,
	UPI_REFERENCE_ERROR,
	UPI_REFERENCE_REGEX,
	type HackathonProjectType,
	type HackathonStatus,
	type HackathonTeamDto,
} from "@iot-club/shared";
import { formatDateTime } from "../../../lib/format-date";
import { CopyButton } from "../../../components/ui/CopyButton";
import {
	Button,
	Card,
	Input,
	Select,
	StatusBadge,
} from "../../../components/ui/Primitives";
import {
	HackathonInviteMemberPicker,
	HackathonTeamRosterList,
	TeamScreenshotPicker,
} from "./HackathonTeamRoster";

export function HackathonTeamsPanel({
	hackathonStatus,
	registrationOpensAt,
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
	teamName,
	setTeamName,
	teamTrack,
	setTeamTrack,
	projectType,
	setProjectType,
	needsPowerSocket,
	setNeedsPowerSocket,
	inviteUserId,
	setInviteUserId,
	inviteEmail,
	setInviteEmail,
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
	inviting,
	registeringTeam,
	checkingInMemberId,
	onCreateTeam,
	onInvite,
	onRegisterTeam,
	onCheckInMember,
}: {
	hackathonStatus: HackathonStatus;
	registrationOpensAt?: string | undefined;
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
	teamName: string;
	setTeamName: (v: string) => void;
	teamTrack: string;
	setTeamTrack: (v: string) => void;
	projectType: HackathonProjectType | "";
	setProjectType: (v: HackathonProjectType | "") => void;
	needsPowerSocket: boolean;
	setNeedsPowerSocket: (v: boolean) => void;
	inviteUserId: string;
	setInviteUserId: (v: string) => void;
	inviteEmail: string;
	setInviteEmail: (v: string) => void;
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
	inviting: boolean;
	registeringTeam: boolean;
	checkingInMemberId: string | null;
	onCreateTeam: () => void;
	onInvite: (teamId: string) => void;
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
			hackathonStatus === "registration_open" &&
			!notOpenedYet &&
			!myTeam &&
			!isJudge &&
			!isAdmin ? (
				<div className="space-y-3 rounded-md border border-line bg-subtle p-3">
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<Input
							label="Team Name"
							placeholder="Team name"
							value={teamName}
							onChange={(e) => {
								setTeamName(e.target.value);
							}}
						/>
						{tracks.length > 0 ? (
							<Select
								label="Track"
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
								label="Track"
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
									{pt}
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
					<Button
						size="sm"
						disabled={teamName.trim().length < 2 || !teamTrack.trim()}
						loading={creatingTeam}
						onClick={onCreateTeam}
					>
						Create Team
					</Button>
				</div>
			) : null}

			{myTeam && isMyTeamLeader && myTeam.status === "forming" ? (
				<div className="space-y-4 rounded-md border border-line bg-subtle p-4">
					<div className="space-y-3">
						<HackathonInviteMemberPicker
							currentUserId={currentUserId}
							inviteUserId={inviteUserId}
							onSelect={(id) => {
								setInviteUserId(id);
								if (id) setInviteEmail("");
							}}
						/>
						<div className="flex flex-col gap-3 sm:flex-row sm:items-end">
							<div className="min-w-0 flex-1">
								<Input
									label="Or Invite by Email"
									type="email"
									placeholder="teammate@example.com"
									value={inviteEmail}
									onChange={(e) => {
										setInviteEmail(e.target.value);
										if (e.target.value) setInviteUserId("");
									}}
								/>
							</div>
							<Button
								size="sm"
								disabled={!inviteUserId && !inviteEmail.trim()}
								loading={inviting}
								onClick={() => {
									onInvite(myTeam.id);
								}}
							>
								Invite
							</Button>
						</div>
					</div>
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
									label="UPI Reference Number"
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
