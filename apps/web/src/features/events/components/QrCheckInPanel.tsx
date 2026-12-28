import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
	AlertCircle,
	Camera,
	Check,
	CheckCircle2,
	ChevronDown,
	ChevronUp,
	Copy,
	QrCode,
	VideoOff,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { formatDateTime } from "../../../lib/format-date";
import {
	Button,
	Card,
	Input,
	StatusBadge,
} from "../../../components/ui/Primitives";

export interface QrScanFeedback {
	type: "success" | "already_checked_in" | "error";
	message: string;
	timestamp?: string;
}

export function MemberQrTicketCard({
	qrTicket,
	eventTitle,
	attendeeName,
	registrationStatus,
	checkedIn = false,
	onDismiss,
}: {
	qrTicket: { qrToken: string; expiresAt: string };
	eventTitle?: string | undefined;
	attendeeName?: string | undefined;
	registrationStatus?: string | undefined;
	checkedIn?: boolean | undefined;
	onDismiss?: (() => void) | undefined;
}) {
	const [showFallback, setShowFallback] = useState(false);
	const [copied, setCopied] = useState(false);

	const handleCopy = async () => {
		try {
			await navigator.clipboard.writeText(qrTicket.qrToken);
			setCopied(true);
			window.setTimeout(() => {
				setCopied(false);
			}, 2000);
		} catch {
			setShowFallback(true);
		}
	};

	return (
		<Card className="space-y-4 border-info-border bg-info-bg/40">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<QrCode className="h-4 w-4 text-accent-text" aria-hidden="true" />
					<h2 className="text-sm font-semibold text-ink-primary">
						{eventTitle
							? `Check-In QR Ticket - ${eventTitle}`
							: "Single-Use Check-In QR Ticket"}
					</h2>
				</div>
				<div className="flex items-center gap-2">
					<StatusBadge tone={checkedIn ? "success" : "info"}>
						{checkedIn ? "Checked in" : "Ready to scan"}
					</StatusBadge>
					{onDismiss ? (
						<Button variant="ghost" size="sm" onClick={onDismiss}>
							Dismiss
						</Button>
					) : null}
				</div>
			</div>

			<div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
				<div
					className="inline-flex shrink-0 rounded-lg border border-line p-4"
					style={{ backgroundColor: "var(--bg-qr-canvas)" }}
					data-testid="qr-code-container"
				>
					<QRCodeSVG
						value={qrTicket.qrToken}
						size={224}
						level="M"
						title={
							eventTitle
								? `QR ticket for ${eventTitle}`
								: "Event check-in QR ticket"
						}
					/>
				</div>

				<div className="flex-1 space-y-2 text-sm">
					{eventTitle ? (
						<p className="font-medium text-ink-primary">{eventTitle}</p>
					) : null}
					{attendeeName ? (
						<p className="text-ink-secondary">
							Attendee:{" "}
							<span className="font-medium text-ink-primary">
								{attendeeName}
							</span>
						</p>
					) : null}
					{registrationStatus ? (
						<p className="text-ink-secondary">
							Registration:{" "}
							<span className="font-medium capitalize text-ink-primary">
								{registrationStatus}
							</span>
						</p>
					) : null}
					<p className="text-xs text-ink-muted tabular-nums">
						Valid until {formatDateTime(qrTicket.expiresAt)}
					</p>
					<p className="text-xs text-ink-secondary">
						Present this QR code to event staff at check-in.
					</p>

					<div className="flex flex-wrap items-center gap-2 pt-2">
						<Button
							type="button"
							variant="secondary"
							size="sm"
							onClick={() => {
								setShowFallback((prev) => !prev);
							}}
						>
							{showFallback ? (
								<ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
							) : (
								<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
							)}
							View Code
						</Button>
					</div>

					{showFallback ? (
						<div className="space-y-2 rounded-md border border-line bg-surface p-3">
							<div className="flex items-center justify-between gap-2">
								<span className="text-xs font-medium text-ink-secondary">
									Manual Check-In Code
								</span>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									onClick={() => {
										void handleCopy();
									}}
								>
									{copied ? (
										<Check
											className="h-3.5 w-3.5 text-success-text"
											aria-hidden="true"
										/>
									) : (
										<Copy className="h-3.5 w-3.5" aria-hidden="true" />
									)}
									{copied ? "Copied" : "Copy"}
								</Button>
							</div>
							<p className="break-all font-mono text-xs text-ink-primary">
								{qrTicket.qrToken}
							</p>
						</div>
					) : null}
				</div>
			</div>
		</Card>
	);
}

export function QrCheckInPanel({
	qrScanInput,
	setQrScanInput,
	checkingIn,
	onCheckIn,
	scanFeedback,
	outOfWindowToken,
	onCancelOutOfWindow,
}: {
	qrScanInput: string;
	setQrScanInput: (v: string) => void;
	checkingIn: boolean;
	onCheckIn: (token: string, reason?: string) => void;
	scanFeedback?: QrScanFeedback | null | undefined;
	outOfWindowToken?: string | null | undefined;
	onCancelOutOfWindow?: (() => void) | undefined;
}) {
	const [cameraOpen, setCameraOpen] = useState(false);
	const [cameraError, setCameraError] = useState<string | null>(null);
	const [outOfWindowReason, setOutOfWindowReason] = useState("");
	const videoRef = useRef<HTMLVideoElement | null>(null);
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const streamRef = useRef<MediaStream | null>(null);
	const rafRef = useRef<number | null>(null);
	const checkingInRef = useRef(checkingIn);
	const lastScannedRef = useRef<{ token: string; at: number } | null>(null);
	const onCheckInRef = useRef(onCheckIn);

	checkingInRef.current = checkingIn;
	onCheckInRef.current = onCheckIn;

	const stopCamera = useCallback(() => {
		if (rafRef.current !== null) {
			window.cancelAnimationFrame(rafRef.current);
			rafRef.current = null;
		}
		if (streamRef.current) {
			for (const track of streamRef.current.getTracks()) {
				track.stop();
			}
			streamRef.current = null;
		}
		if (videoRef.current) {
			videoRef.current.srcObject = null;
		}
		setCameraOpen(false);
	}, []);

	useEffect(() => {
		if (!outOfWindowToken) {
			setOutOfWindowReason("");
		}
	}, [outOfWindowToken]);

	useEffect(() => {
		return () => {
			stopCamera();
		};
	}, [stopCamera]);

	const startCamera = useCallback(async () => {
		setCameraError(null);

		if (typeof window !== "undefined" && !window.isSecureContext) {
			setCameraError(
				"Camera scanning requires HTTPS or localhost. Use the manual token input below.",
			);
			return;
		}

		if (
			typeof navigator === "undefined" ||
			!("mediaDevices" in navigator) ||
			typeof navigator.mediaDevices.getUserMedia !== "function"
		) {
			setCameraError(
				"Camera access is not supported in this browser. Use the manual token input below.",
			);
			return;
		}

		try {
			const stream = await navigator.mediaDevices.getUserMedia({
				video: { facingMode: { ideal: "environment" } },
				audio: false,
			});
			streamRef.current = stream;
			setCameraOpen(true);

			const attachAndScan = () => {
				const video = videoRef.current;
				if (!video) {
					rafRef.current = window.requestAnimationFrame(attachAndScan);
					return;
				}
				if (video.srcObject !== stream) {
					video.srcObject = stream;
					void video.play().catch(() => undefined);
				}

				const tick = () => {
					if (!streamRef.current) return;
					const v = videoRef.current;
					const canvas = canvasRef.current;
					if (
						v &&
						canvas &&
						v.readyState >= 2 &&
						v.videoWidth > 0 &&
						v.videoHeight > 0
					) {
						canvas.width = v.videoWidth;
						canvas.height = v.videoHeight;
						const ctx = canvas.getContext("2d", { willReadFrequently: true });
						if (ctx) {
							ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
							const imageData = ctx.getImageData(
								0,
								0,
								canvas.width,
								canvas.height,
							);
							const decoded = jsQR(
								imageData.data,
								imageData.width,
								imageData.height,
								{
									inversionAttempts: "dontInvert",
								},
							);
							if (decoded?.data) {
								const token = decoded.data.trim();
								const now = Date.now();
								const prev = lastScannedRef.current;
								const isDuplicate =
									prev !== null && prev.token === token && now - prev.at < 3000;
								if (
									token.length >= 16 &&
									!checkingInRef.current &&
									!isDuplicate
								) {
									lastScannedRef.current = { token, at: now };
									onCheckInRef.current(token);
								}
							}
						}
					}
					rafRef.current = window.requestAnimationFrame(tick);
				};

				rafRef.current = window.requestAnimationFrame(tick);
			};

			rafRef.current = window.requestAnimationFrame(attachAndScan);
		} catch (err) {
			stopCamera();
			const name = err instanceof Error ? err.name : "";
			if (name === "NotAllowedError" || name === "PermissionDeniedError") {
				setCameraError(
					"Camera permission denied. Allow camera access in browser settings or use the manual token input below.",
				);
			} else if (name === "NotFoundError" || name === "OverconstrainedError") {
				setCameraError(
					"No camera available on this device. Use the manual token input below.",
				);
			} else {
				setCameraError(
					"Unable to start camera scanner. Use the manual token input below.",
				);
			}
		}
	}, [stopCamera]);

	return (
		<div className="space-y-3 rounded-md border border-line bg-subtle p-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-xs font-medium text-ink-secondary">
					Scan attendee QR tickets with your camera or paste a token manually.
				</p>
				{cameraOpen ? (
					<Button
						type="button"
						variant="secondary"
						size="sm"
						onClick={stopCamera}
					>
						<VideoOff className="h-4 w-4" aria-hidden="true" />
						Stop Camera
					</Button>
				) : (
					<Button
						type="button"
						variant="secondary"
						size="sm"
						onClick={() => {
							void startCamera();
						}}
					>
						<Camera className="h-4 w-4" aria-hidden="true" />
						Scan QR with Camera
					</Button>
				)}
			</div>

			{cameraError ? (
				<div
					role="alert"
					className="flex items-start gap-2 rounded-md border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-text"
				>
					<AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
					<span>{cameraError}</span>
				</div>
			) : null}

			{cameraOpen ? (
				<div className="overflow-hidden rounded-md border border-line bg-surface p-2">
					<video
						ref={videoRef}
						playsInline
						muted
						autoPlay
						className="mx-auto max-h-64 w-full max-w-sm rounded object-cover"
					/>
					<canvas ref={canvasRef} className="hidden" />
				</div>
			) : null}

			{scanFeedback ? (
				<div
					role="status"
					className={
						scanFeedback.type === "success"
							? "flex items-start gap-2 rounded-md border border-success-border bg-success-bg px-3 py-2 text-xs text-success-text"
							: scanFeedback.type === "already_checked_in"
								? "flex items-start gap-2 rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-text"
								: "flex items-start gap-2 rounded-md border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-text"
					}
				>
					{scanFeedback.type === "success" ? (
						<CheckCircle2
							className="mt-0.5 h-4 w-4 shrink-0"
							aria-hidden="true"
						/>
					) : (
						<AlertCircle
							className="mt-0.5 h-4 w-4 shrink-0"
							aria-hidden="true"
						/>
					)}
					<div>
						<p className="font-medium">{scanFeedback.message}</p>
						{scanFeedback.timestamp ? (
							<p className="mt-0.5 opacity-80 tabular-nums">
								{formatDateTime(scanFeedback.timestamp)}
							</p>
						) : null}
					</div>
				</div>
			) : null}

			{outOfWindowToken ? (
				<div className="space-y-3 rounded-md border border-warning-border bg-warning-bg/40 p-3">
					<Input
						label="Out-of-Window Check-In Reason"
						placeholder="Reason for check-in outside event window (min 3 chars)..."
						value={outOfWindowReason}
						onChange={(e) => {
							setOutOfWindowReason(e.target.value);
						}}
					/>
					<div className="flex flex-wrap items-center gap-2">
						<Button
							type="button"
							size="sm"
							disabled={outOfWindowReason.trim().length < 3}
							loading={checkingIn}
							onClick={() => {
								onCheckIn(outOfWindowToken, outOfWindowReason.trim());
							}}
						>
							Submit with Reason
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => {
								setOutOfWindowReason("");
								onCancelOutOfWindow?.();
							}}
						>
							Cancel
						</Button>
					</div>
				</div>
			) : null}

			<div className="flex flex-col gap-3 sm:flex-row sm:items-end">
				<div className="flex-1">
					<Input
						label="Event Check-In Code"
						placeholder="Paste or scan member check-in code..."
						value={qrScanInput}
						onChange={(e) => {
							setQrScanInput(e.target.value);
						}}
					/>
				</div>
				<Button
					disabled={qrScanInput.trim().length < 16}
					loading={checkingIn}
					onClick={() => {
						onCheckIn(qrScanInput.trim());
					}}
				>
					<QrCode className="h-4 w-4" aria-hidden="true" />
					Verify &amp; Check In
				</Button>
			</div>
		</div>
	);
}
