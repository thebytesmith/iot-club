import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCw, ZoomIn } from "lucide-react";
import type { PaymentStatus } from "@iot-club/shared";
import { CopyButton } from "../../../components/ui/CopyButton";
import {
	Button,
	Input,
	Modal,
	Textarea,
} from "../../../components/ui/Primitives";

export interface PaymentVerificationRow {
	id: string;
	userId?: string;
	displayName?: string;
	email?: string;
	secondaryLabel?: string;
	user?: { id: string; fullName: string; email: string } | undefined;
	utrNumber?: string | undefined;
	paymentScreenshotUrl?: string | undefined;
	paymentStatus?: PaymentStatus | undefined;
	verifiedAt?: string | undefined;
	rejectionReason?: string | undefined;
	adminNote?: string | undefined;
	teamStatus?: string | undefined;
	feeAmount?: number | undefined;
	createdAt: string;
}

function getRowDisplayName(row: PaymentVerificationRow): string {
	return row.displayName ?? row.user?.fullName ?? row.userId ?? row.id;
}

function getRowEmail(row: PaymentVerificationRow): string | undefined {
	return row.email ?? row.user?.email;
}

const ZOOM_LEVELS = [1, 1.5, 2] as const;

export function PaymentVerificationModals<T extends PaymentVerificationRow>({
	entityNoun = "attendee",
	referenceLabel = "UPI Transaction ID",
	screenshotTarget,
	onCloseScreenshot,
	onPrevScreenshot,
	onNextScreenshot,
	confirmTarget = null,
	onCloseConfirm,
	onConfirmPayment,
	rejectTarget,
	rejectReason,
	setRejectReason,
	actionPending,
	onCloseReject,
	onConfirmReject,
	holdTarget,
	holdNote,
	setHoldNote,
	onCloseHold,
	onConfirmHold,
}: {
	entityNoun?: string;
	referenceLabel?: string;
	screenshotTarget: T | null;
	onCloseScreenshot: () => void;
	onPrevScreenshot?: (() => void) | undefined;
	onNextScreenshot?: (() => void) | undefined;
	confirmTarget?: T | null;
	onCloseConfirm?: (() => void) | undefined;
	onConfirmPayment?: ((id: string) => void) | undefined;
	rejectTarget: T | null;
	rejectReason: string;
	setRejectReason: (reason: string) => void;
	actionPending: boolean;
	onCloseReject: () => void;
	onConfirmReject: (registrationId: string, rejectionReason: string) => void;
	holdTarget: T | null;
	holdNote: string;
	setHoldNote: (note: string) => void;
	onCloseHold: () => void;
	onConfirmHold: (registrationId: string, adminNote: string) => void;
}) {
	const [zoomIdx, setZoomIdx] = useState(0);
	const [rotation, setRotation] = useState(0);

	useEffect(() => {
		setZoomIdx(0);
		setRotation(0);
	}, [screenshotTarget?.id]);

	useEffect(() => {
		if (!screenshotTarget) return undefined;
		const handleKey = (e: KeyboardEvent) => {
			if (e.key === "ArrowLeft" && onPrevScreenshot) {
				e.preventDefault();
				onPrevScreenshot();
			} else if (e.key === "ArrowRight" && onNextScreenshot) {
				e.preventDefault();
				onNextScreenshot();
			}
		};
		window.addEventListener("keydown", handleKey);
		return () => {
			window.removeEventListener("keydown", handleKey);
		};
	}, [screenshotTarget, onPrevScreenshot, onNextScreenshot]);

	const zoom = ZOOM_LEVELS[zoomIdx] ?? 1;

	return (
		<>
			<Modal
				open={screenshotTarget !== null}
				onClose={onCloseScreenshot}
				title="Payment Screenshot"
			>
				{screenshotTarget ? (
					<div className="space-y-4">
						<div className="space-y-1 text-sm">
							<p className="font-medium text-ink-primary">
								{getRowDisplayName(screenshotTarget)}
							</p>
							{screenshotTarget.secondaryLabel ? (
								<p className="text-xs text-ink-secondary">
									{screenshotTarget.secondaryLabel}
								</p>
							) : null}
							{getRowEmail(screenshotTarget) ? (
								<div className="flex items-center gap-1.5 text-xs text-ink-muted">
									<span>{getRowEmail(screenshotTarget)}</span>
									<CopyButton
										value={getRowEmail(screenshotTarget) ?? ""}
										label="Copy email"
									/>
								</div>
							) : null}
							{screenshotTarget.utrNumber ? (
								<div className="flex items-center gap-1.5 font-mono text-xs text-ink-secondary tabular-nums">
									<span>
										{referenceLabel}: {screenshotTarget.utrNumber}
									</span>
									<CopyButton
										value={screenshotTarget.utrNumber}
										label={`Copy ${referenceLabel}`}
									/>
								</div>
							) : null}
						</div>
						{screenshotTarget.paymentScreenshotUrl ? (
							<div className="space-y-2">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<div className="flex items-center gap-1.5">
										<Button
											type="button"
											size="sm"
											variant="secondary"
											onClick={() => {
												setZoomIdx((i) => (i + 1) % ZOOM_LEVELS.length);
											}}
										>
											<ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
											{zoom}x
										</Button>
										<Button
											type="button"
											size="sm"
											variant="secondary"
											onClick={() => {
												setRotation((r) => (r + 90) % 360);
											}}
										>
											<RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
											Rotate 90°
										</Button>
									</div>
									{onPrevScreenshot || onNextScreenshot ? (
										<div className="flex items-center gap-1">
											<Button
												type="button"
												size="sm"
												variant="secondary"
												disabled={!onPrevScreenshot}
												aria-label="Previous proof"
												onClick={onPrevScreenshot}
											>
												<ChevronLeft
													className="h-3.5 w-3.5"
													aria-hidden="true"
												/>
											</Button>
											<Button
												type="button"
												size="sm"
												variant="secondary"
												disabled={!onNextScreenshot}
												aria-label="Next proof"
												onClick={onNextScreenshot}
											>
												<ChevronRight
													className="h-3.5 w-3.5"
													aria-hidden="true"
												/>
											</Button>
										</div>
									) : null}
								</div>
								<div className="max-h-96 overflow-auto rounded-md border border-line bg-subtle p-2">
									<img
										src={screenshotTarget.paymentScreenshotUrl}
										alt={`Payment screenshot for ${screenshotTarget.utrNumber ?? screenshotTarget.id}`}
										loading="lazy"
										style={{
											transform: `scale(${zoom}) rotate(${rotation}deg)`,
											transformOrigin: "center center",
										}}
										className="mx-auto max-h-88 w-full object-contain transition-transform duration-150"
									/>
								</div>
							</div>
						) : (
							<p className="text-sm text-ink-muted">
								No payment screenshot uploaded.
							</p>
						)}
						<div className="flex justify-end">
							<Button variant="secondary" onClick={onCloseScreenshot}>
								Close
							</Button>
						</div>
					</div>
				) : null}
			</Modal>

			{onCloseConfirm && onConfirmPayment ? (
				<Modal
					open={confirmTarget !== null}
					onClose={onCloseConfirm}
					title="Confirm Payment"
				>
					{confirmTarget ? (
						<div className="space-y-4">
							<p className="text-sm text-ink-secondary">
								Confirm payment for{" "}
								<strong className="text-ink-primary">
									{getRowDisplayName(confirmTarget)}
								</strong>
								{confirmTarget.utrNumber ? (
									<>
										{" "}
										({referenceLabel}:{" "}
										<span className="font-mono tabular-nums text-ink-primary">
											{confirmTarget.utrNumber}
										</span>
										)
									</>
								) : null}
								? This will notify the {entityNoun}.
							</p>
							<div className="flex justify-end gap-2">
								<Button variant="secondary" onClick={onCloseConfirm}>
									Cancel
								</Button>
								<Button
									disabled={actionPending}
									loading={actionPending}
									onClick={() => {
										onConfirmPayment(confirmTarget.id);
									}}
								>
									{actionPending ? "Confirming…" : "Confirm Payment"}
								</Button>
							</div>
						</div>
					) : null}
				</Modal>
			) : null}

			<Modal
				open={rejectTarget !== null}
				onClose={onCloseReject}
				confirmOnClose
				hasUnsavedChanges={Boolean(rejectReason.trim())}
				title="Reject Payment"
			>
				{rejectTarget ? (
					<div className="space-y-4">
						<p className="text-sm text-ink-secondary">
							Reject payment for{" "}
							<strong className="text-ink-primary">
								{getRowDisplayName(rejectTarget)}
							</strong>
							{rejectTarget.utrNumber ? (
								<>
									{" "}
									({referenceLabel}:{" "}
									<span className="font-mono tabular-nums text-ink-primary">
										{rejectTarget.utrNumber}
									</span>
									)
								</>
							) : null}
							. This will notify the {entityNoun}.
						</p>
						<Input
							label="Rejection reason"
							placeholder={`e.g., ${referenceLabel} does not match bank statement`}
							value={rejectReason}
							onChange={(e) => {
								setRejectReason(e.target.value);
							}}
						/>
						<div className="flex justify-end gap-2">
							<Button variant="secondary" onClick={onCloseReject}>
								Cancel
							</Button>
							<Button
								variant="danger"
								disabled={rejectReason.trim().length < 3 || actionPending}
								loading={actionPending}
								onClick={() => {
									onConfirmReject(rejectTarget.id, rejectReason.trim());
								}}
							>
								{actionPending ? "Rejecting…" : "Confirm Rejection"}
							</Button>
						</div>
					</div>
				) : null}
			</Modal>

			<Modal
				open={holdTarget !== null}
				onClose={onCloseHold}
				confirmOnClose
				hasUnsavedChanges={Boolean(holdNote.trim())}
				title="Flag / Hold Payment for Review"
			>
				{holdTarget ? (
					<div className="space-y-4">
						<p className="text-sm text-ink-secondary">
							Place payment for{" "}
							<strong className="text-ink-primary">
								{getRowDisplayName(holdTarget)}
							</strong>
							{holdTarget.utrNumber ? (
								<>
									{" "}
									({referenceLabel}:{" "}
									<span className="font-mono tabular-nums text-ink-primary">
										{holdTarget.utrNumber}
									</span>
									)
								</>
							) : null}{" "}
							on secondary review hold.
						</p>
						<Textarea
							label="Admin note"
							placeholder="e.g., Checking bank settlement batch..."
							maxLength={500}
							value={holdNote}
							onChange={(e) => {
								setHoldNote(e.target.value);
							}}
						/>
						<div className="flex justify-end gap-2">
							<Button variant="secondary" onClick={onCloseHold}>
								Cancel
							</Button>
							<Button
								disabled={actionPending}
								loading={actionPending}
								onClick={() => {
									onConfirmHold(holdTarget.id, holdNote.trim());
								}}
							>
								{actionPending ? "Saving…" : "Place on Hold"}
							</Button>
						</div>
					</div>
				) : null}
			</Modal>
		</>
	);
}
