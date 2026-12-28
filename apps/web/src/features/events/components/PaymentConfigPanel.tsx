import type { ChangeEvent } from "react";
import { useEffect, useId, useState } from "react";
import { ImagePlus, Loader2, QrCode, Trash2, Upload } from "lucide-react";
import { apiRequest } from "../../../lib/api-client";
import { validateClientImageFile } from "../../../components/media/media-utils";
import {
	Button,
	Input,
	Modal,
	Textarea,
} from "../../../components/ui/Primitives";
import { useToast } from "../../../components/ui/toast-context";

export interface PaymentConfigFormValue {
	requiresPayment: boolean;
	feeAmount: string;
	upiId: string;
	bankingName: string;
	paymentInstructions: string;
	confirmationLink?: string;
	confirmationLinkLabel?: string;
}

export interface PaymentQrUpdatedEntity {
	id: string;
	paymentQrUrl?: string;
}

interface PaymentConfigPanelProps {
	value: PaymentConfigFormValue;
	onChange: (next: PaymentConfigFormValue) => void;
	eventId?: string | undefined;
	uploadPathPrefix?: "/events" | "/hackathons";
	currentQrUrl?: string | undefined;
	pendingQrFile?: File | null | undefined;
	onPendingQrFileChange?: (file: File | null) => void;
	onQrUpdated?: (updated: PaymentQrUpdatedEntity) => void;
	errors?: Partial<
		Record<
			| "feeAmount"
			| "upiId"
			| "bankingName"
			| "paymentInstructions"
			| "confirmationLink"
			| "confirmationLinkLabel",
			string
		>
	>;
}

/**
 * Reusable payment configuration panel for Events, Workshops, and Hackathons.
 * Supports free/paid toggle, fee/UPI/banking details, and UPI QR image upload.
 */
export function PaymentConfigPanel({
	value,
	onChange,
	eventId,
	uploadPathPrefix = "/events",
	currentQrUrl,
	pendingQrFile = null,
	onPendingQrFileChange,
	onQrUpdated,
	errors,
}: PaymentConfigPanelProps) {
	const qrInputId = useId();
	const { showErrorToast } = useToast();
	const [previewUrl, setPreviewUrl] = useState<string | null>(null);
	const [validationError, setValidationError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [confirmQrRemoveOpen, setConfirmQrRemoveOpen] = useState(false);

	useEffect(() => {
		if (!pendingQrFile) {
			setPreviewUrl(null);
			return undefined;
		}
		const objectUrl = URL.createObjectURL(pendingQrFile);
		setPreviewUrl(objectUrl);
		return () => {
			URL.revokeObjectURL(objectUrl);
		};
	}, [pendingQrFile]);

	const activeQrUrl = eventId ? (currentQrUrl ?? null) : previewUrl;

	const handleQrFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;

		const fileError = validateClientImageFile(file);
		if (fileError) {
			setValidationError(fileError);
			return;
		}

		setValidationError(null);
		if (!eventId) {
			onPendingQrFileChange?.(file);
			return;
		}

		setBusy(true);
		try {
			const formData = new FormData();
			formData.append("qr", file);
			const res = await apiRequest<PaymentQrUpdatedEntity>(
				`${uploadPathPrefix}/${eventId}/payment-qr`,
				{
					method: "POST",
					body: formData,
					isFormData: true,
				},
			);
			onQrUpdated?.(res.data);
		} catch (err) {
			showErrorToast(err, "Failed to upload payment QR image.");
		} finally {
			setBusy(false);
		}
	};

	const handleQrRemove = async () => {
		setValidationError(null);
		if (!eventId) {
			onPendingQrFileChange?.(null);
			return;
		}
		setBusy(true);
		try {
			const res = await apiRequest<PaymentQrUpdatedEntity>(
				`${uploadPathPrefix}/${eventId}/payment-qr`,
				{
					method: "DELETE",
				},
			);
			onQrUpdated?.(res.data);
		} catch (err) {
			showErrorToast(err, "Failed to remove payment QR image.");
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="space-y-4 rounded-md border border-line bg-subtle p-4">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<p className="text-sm font-semibold text-ink-primary">
						Registration Fee &amp; UPI Payment
					</p>
					<p className="text-xs text-ink-muted">
						Choose whether registration is free or requires UPI payment
						verification.
					</p>
				</div>
				<div
					className="inline-flex rounded-md border border-line bg-surface p-1"
					role="group"
					aria-label="Entry fee mode"
				>
					<button
						type="button"
						className={`min-h-9 rounded px-3 text-xs font-medium transition-colors ${
							!value.requiresPayment
								? "bg-accent text-ink-inverse"
								: "text-ink-secondary hover:text-ink-primary"
						}`}
						onClick={() => {
							onChange({
								...value,
								requiresPayment: false,
							});
						}}
					>
						Free entry
					</button>
					<button
						type="button"
						className={`min-h-9 rounded px-3 text-xs font-medium transition-colors ${
							value.requiresPayment
								? "bg-accent text-ink-inverse"
								: "text-ink-secondary hover:text-ink-primary"
						}`}
						onClick={() => {
							onChange({
								...value,
								requiresPayment: true,
							});
						}}
					>
						Requires payment
					</button>
				</div>
			</div>

			{value.requiresPayment ? (
				<div className="space-y-4 border-t border-line pt-4">
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<Input
							label="Banking / Payee Name"
							placeholder="e.g. IoT Club Official"
							value={value.bankingName}
							error={errors?.bankingName}
							onChange={(e) => {
								onChange({ ...value, bankingName: e.target.value });
							}}
						/>
						<Input
							label="UPI ID"
							placeholder="e.g. iotclub@upi"
							value={value.upiId}
							error={errors?.upiId}
							onChange={(e) => {
								onChange({ ...value, upiId: e.target.value });
							}}
						/>
					</div>

					<Input
						label="Fee Amount (INR)"
						type="number"
						min={1}
						step="any"
						placeholder="e.g. 250"
						value={value.feeAmount}
						error={errors?.feeAmount}
						onChange={(e) => {
							onChange({ ...value, feeAmount: e.target.value });
						}}
					/>

					<Textarea
						label="Payment Instructions"
						placeholder="Add any note for participants (max 500 characters)..."
						maxLength={500}
						value={value.paymentInstructions}
						error={errors?.paymentInstructions}
						onChange={(e) => {
							onChange({ ...value, paymentInstructions: e.target.value });
						}}
					/>

					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<Input
							label="Post-Payment Confirmation Link"
							type="url"
							placeholder="https://chat.whatsapp.com/..."
							maxLength={500}
							hint="Sent automatically in the confirmation email after payment is verified. Never shown publicly."
							value={value.confirmationLink ?? ""}
							error={errors?.confirmationLink}
							onChange={(e) => {
								onChange({ ...value, confirmationLink: e.target.value });
							}}
						/>
						<Input
							label="Confirmation Link Button Label (Optional)"
							type="text"
							placeholder="Join WhatsApp Group"
							maxLength={60}
							value={value.confirmationLinkLabel ?? ""}
							error={errors?.confirmationLinkLabel}
							onChange={(e) => {
								onChange({
									...value,
									confirmationLinkLabel: e.target.value,
								});
							}}
						/>
					</div>

					<div className="space-y-3 rounded-md border border-line bg-surface p-3">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<div>
								<p className="text-sm font-medium text-ink-primary">
									UPI QR Code Image
								</p>
								<p className="text-xs text-ink-muted">
									JPEG, PNG, WebP · Max 5 MB · Square 1:1 recommended
								</p>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<label
									htmlFor={qrInputId}
									className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-subtle px-3 py-1.5 text-sm font-medium text-ink-primary transition-colors hover:bg-hover ${
										busy ? "pointer-events-none opacity-60" : ""
									}`}
								>
									{busy ? (
										<Loader2
											className="h-4 w-4 animate-spin"
											aria-hidden="true"
										/>
									) : activeQrUrl ? (
										<Upload className="h-4 w-4" aria-hidden="true" />
									) : (
										<ImagePlus className="h-4 w-4" aria-hidden="true" />
									)}
									<span>
										{busy
											? "Uploading..."
											: activeQrUrl
												? "Replace QR"
												: "Upload QR"}
									</span>
								</label>
								<input
									id={qrInputId}
									type="file"
									accept="image/jpeg,image/png,image/webp"
									disabled={busy}
									onChange={(e) => {
										void handleQrFileChange(e);
									}}
									className="sr-only"
								/>
								{activeQrUrl ? (
									<Button
										type="button"
										variant="danger"
										size="sm"
										disabled={busy}
										onClick={() => {
											setConfirmQrRemoveOpen(true);
										}}
									>
										<Trash2 className="h-4 w-4" aria-hidden="true" />
										Remove
									</Button>
								) : null}
							</div>
						</div>

						{validationError ? (
							<p role="alert" className="text-xs text-danger-text">
								{validationError}
							</p>
						) : null}

						{activeQrUrl ? (
							<img
								src={activeQrUrl}
								alt="Event UPI payment QR code"
								className="aspect-square h-40 w-40 rounded-md border border-line object-contain p-1"
								style={{ backgroundColor: "var(--bg-qr-canvas)" }}
							/>
						) : (
							<div className="flex h-36 w-36 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong bg-subtle p-3 text-center text-xs text-ink-muted">
								<QrCode className="h-5 w-5" aria-hidden="true" />
								<span>No UPI QR uploaded</span>
							</div>
						)}
					</div>
				</div>
			) : null}
			<Modal
				open={confirmQrRemoveOpen}
				onClose={() => {
					setConfirmQrRemoveOpen(false);
				}}
				title="Remove Payment QR?"
			>
				<div className="space-y-4">
					<p className="text-sm text-ink-secondary">
						Participants will no longer see payment instructions for this event
						until a new QR code is added.
					</p>
					<div className="flex justify-end gap-2">
						<Button
							variant="secondary"
							onClick={() => {
								setConfirmQrRemoveOpen(false);
							}}
						>
							Keep QR Code
						</Button>
						<Button
							variant="danger"
							loading={busy}
							onClick={() => {
								setConfirmQrRemoveOpen(false);
								void handleQrRemove();
							}}
						>
							Remove QR Code
						</Button>
					</div>
				</div>
			</Modal>
		</div>
	);
}
