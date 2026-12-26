import { useEffect, useId, useState, type ChangeEvent } from "react";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import type { EventDto } from "@iot-club/shared";
import { apiRequest } from "../../lib/api-client";
import { Button, Modal } from "../ui/Primitives";
import { useToast } from "../ui/toast-context";
import { validateClientImageFile } from "./media-utils";

interface EventBannerUploaderProps {
	eventId?: string;
	currentBanner?: EventDto["banner"];
	eventTitle?: string;
	pendingFile?: File | null;
	onPendingFileChange?: (file: File | null) => void;
	onUpdated?: (updatedEvent: EventDto) => void;
}

export function EventBannerUploader({
	eventId,
	currentBanner,
	eventTitle = "Event banner",
	pendingFile = null,
	onPendingFileChange,
	onUpdated,
}: EventBannerUploaderProps) {
	const inputId = useId();
	const { showErrorToast } = useToast();
	const [previewUrl, setPreviewUrl] = useState<string | null>(null);
	const [validationError, setValidationError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

	useEffect(() => {
		if (!pendingFile) {
			setPreviewUrl(null);
			return undefined;
		}
		const objectUrl = URL.createObjectURL(pendingFile);
		setPreviewUrl(objectUrl);
		return () => {
			URL.revokeObjectURL(objectUrl);
		};
	}, [pendingFile]);

	const activeUrl = eventId ? (currentBanner?.url ?? null) : previewUrl;

	const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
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
			onPendingFileChange?.(file);
			return;
		}

		setBusy(true);
		try {
			const formData = new FormData();
			formData.append("banner", file);
			const res = await apiRequest<EventDto>(`/events/${eventId}/banner`, {
				method: "POST",
				body: formData,
				isFormData: true,
			});
			onUpdated?.(res.data);
		} catch (err) {
			showErrorToast(err, "Failed to upload event banner.");
		} finally {
			setBusy(false);
		}
	};

	const handleRemove = async () => {
		setValidationError(null);
		if (!eventId) {
			onPendingFileChange?.(null);
			return;
		}
		setBusy(true);
		try {
			const res = await apiRequest<EventDto>(`/events/${eventId}/banner`, {
				method: "DELETE",
			});
			onUpdated?.(res.data);
		} catch (err) {
			showErrorToast(err, "Failed to remove event banner.");
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="space-y-3 rounded-md border border-line bg-subtle p-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<p className="text-sm font-medium text-ink-primary">Event Banner</p>
					<p className="text-xs text-ink-muted">
						JPEG, PNG, WebP · Max 5 MB · Recommended 16:9
					</p>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<label
						htmlFor={inputId}
						className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink-primary transition-colors hover:bg-hover ${
							busy ? "pointer-events-none opacity-60" : ""
						}`}
					>
						{busy ? (
							<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
						) : activeUrl ? (
							<Upload className="h-4 w-4" aria-hidden="true" />
						) : (
							<ImagePlus className="h-4 w-4" aria-hidden="true" />
						)}
						<span>
							{busy
								? "Uploading..."
								: activeUrl
									? "Replace Banner"
									: "Upload Banner"}
						</span>
					</label>
					<input
						id={inputId}
						type="file"
						accept="image/jpeg,image/png,image/webp"
						disabled={busy}
						onChange={(e) => {
							void handleFileChange(e);
						}}
						className="sr-only"
					/>

					{activeUrl ? (
						<Button
							type="button"
							variant="danger"
							size="sm"
							disabled={busy}
							onClick={() => {
								setConfirmRemoveOpen(true);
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

			{activeUrl ? (
				<img
					src={activeUrl}
					alt={currentBanner?.alt || eventTitle}
					className="aspect-[16/9] max-h-56 w-full rounded-md border border-line object-cover"
				/>
			) : (
				<div className="flex aspect-[16/9] max-h-40 w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong bg-surface p-4 text-center text-xs text-ink-muted">
					<ImagePlus className="h-5 w-5" aria-hidden="true" />
					<span>
						No custom banner uploaded. Category header will display instead.
					</span>
				</div>
			)}

			<Modal
				open={confirmRemoveOpen}
				onClose={() => {
					setConfirmRemoveOpen(false);
				}}
				title="Remove Event Banner?"
			>
				<div className="space-y-4">
					<p className="text-sm text-ink-secondary">
						The custom banner will be removed and the event type image will
						display instead.
					</p>
					<div className="flex justify-end gap-2">
						<Button
							variant="secondary"
							onClick={() => {
								setConfirmRemoveOpen(false);
							}}
						>
							Keep Banner
						</Button>
						<Button
							variant="danger"
							loading={busy}
							onClick={() => {
								setConfirmRemoveOpen(false);
								void handleRemove();
							}}
						>
							Remove Banner
						</Button>
					</div>
				</div>
			</Modal>
		</div>
	);
}
