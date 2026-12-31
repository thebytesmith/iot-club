import type { ChangeEvent } from "react";
import type { UseFormReturn } from "react-hook-form";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import {
	PARTICIPATION_MODES,
	type participateInEventSchema,
	type EventDto,
	type UserPublicDto,
} from "@iot-club/shared";
import type { z } from "zod";
import {
	Button,
	Input,
	Select,
	StatusBadge,
	Textarea,
} from "../../components/ui/Primitives";

export type ParticipateFormValues = z.input<typeof participateInEventSchema>;

export function EventParticipationPaymentFields({
	event,
	form,
	screenshotInputId,
	screenshotFile,
	screenshotPreview,
	screenshotError,
	onScreenshotSelect,
	onClearScreenshot,
	locked = false,
}: {
	event: EventDto;
	form: UseFormReturn<ParticipateFormValues>;
	screenshotInputId: string;
	screenshotFile: File | null;
	screenshotPreview: string | null;
	screenshotError: string | null;
	onScreenshotSelect: (e: ChangeEvent<HTMLInputElement>) => void;
	onClearScreenshot: () => void;
	locked?: boolean;
}) {
	if (!event.requiresPayment) {
		return null;
	}

	if (locked) {
		return (
			<div className="space-y-2 rounded-md border border-line bg-subtle p-4">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<span className="text-sm font-semibold text-ink-primary">
						{event.title} — UPI Payment
					</span>
					{event.feeAmount != null ? (
						<StatusBadge tone="accent">
							<span className="tabular-nums">₹{event.feeAmount}</span>
						</StatusBadge>
					) : null}
				</div>
				<p className="text-xs text-ink-secondary">
					Tick the box above to show the payment QR.
				</p>
			</div>
		);
	}

	return (
		<div className="space-y-3 rounded-md border border-line bg-subtle p-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<span className="text-sm font-semibold text-ink-primary">
					{event.title} — UPI Payment
				</span>
				{event.feeAmount != null ? (
					<StatusBadge tone="accent">
						<span className="tabular-nums">₹{event.feeAmount}</span>
					</StatusBadge>
				) : null}
			</div>
			{event.paymentQrUrl ? (
				<img
					src={event.paymentQrUrl}
					alt={`UPI payment QR for ${event.title}`}
					className="aspect-square h-36 w-36 rounded-md border border-line object-contain p-1"
					style={{ backgroundColor: "var(--bg-qr-canvas)" }}
				/>
			) : null}
			{event.bankingName || event.upiId ? (
				<div className="space-y-1 text-xs text-ink-secondary">
					{event.bankingName ? (
						<p>
							Payee:{" "}
							<strong className="text-ink-primary">{event.bankingName}</strong>
						</p>
					) : null}
					{event.upiId ? (
						<p className="font-mono text-ink-primary">UPI ID: {event.upiId}</p>
					) : null}
				</div>
			) : null}
			<Input
				label="UPI Transaction ID *"
				placeholder="Enter 12-digit UPI Transaction ID"
				maxLength={12}
				className="font-mono tabular-nums"
				error={form.formState.errors.utrNumber?.message}
				{...form.register("utrNumber")}
			/>
			<div className="space-y-2">
				<div className="flex flex-wrap items-center gap-2">
					<label
						htmlFor={screenshotInputId}
						className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-hover"
					>
						{screenshotFile ? (
							<Upload className="h-4 w-4" aria-hidden="true" />
						) : (
							<ImagePlus className="h-4 w-4" aria-hidden="true" />
						)}
						<span>
							{screenshotFile
								? "Replace Screenshot *"
								: "Upload Payment Screenshot *"}
						</span>
					</label>
					<input
						id={screenshotInputId}
						type="file"
						accept="image/jpeg,image/png,image/webp"
						onChange={onScreenshotSelect}
						className="sr-only"
					/>
					{screenshotFile ? (
						<Button
							type="button"
							variant="danger"
							size="sm"
							onClick={onClearScreenshot}
						>
							<Trash2 className="h-4 w-4" aria-hidden="true" />
							Remove
						</Button>
					) : null}
				</div>
				{screenshotError ? (
					<p role="alert" className="text-xs text-danger-text">
						{screenshotError}
					</p>
				) : null}
				{screenshotPreview ? (
					<img
						src={screenshotPreview}
						alt="Payment screenshot preview"
						className="max-h-40 w-full rounded-md border border-line bg-surface object-contain"
					/>
				) : null}
			</div>

			<div className="space-y-1.5 rounded-md border border-warning-border bg-warning-bg p-3 text-xs text-warning-text">
				<p className="font-medium">
					Non-refundable registration: Paid event registrations cannot be
					cancelled and fees are non-refundable.
				</p>
				<label className="flex cursor-pointer items-start gap-2 pt-1 text-ink-primary">
					<input
						type="checkbox"
						className="mt-0.5 h-4 w-4 shrink-0"
						{...form.register("nonRefundableAccepted")}
					/>
					<span>
						I acknowledge that this registration cannot be cancelled and the fee
						is non-refundable. *
					</span>
				</label>
				{form.formState.errors.nonRefundableAccepted?.message ? (
					<p role="alert" className="text-xs text-danger-text">
						{form.formState.errors.nonRefundableAccepted.message}
					</p>
				) : null}
			</div>
		</div>
	);
}

function DepartmentOrganizationField({
	eligibility = "open",
	allowedDepartments = [],
	form,
	label,
	placeholder,
}: {
	eligibility?: string | undefined;
	allowedDepartments?: string[] | undefined;
	form: UseFormReturn<ParticipateFormValues>;
	label: string;
	placeholder: string;
}) {
	if (allowedDepartments.length === 1) {
		return (
			<Input
				label={eligibility === "department_only" ? "Department *" : `${label} *`}
				value={allowedDepartments[0]}
				readOnly
				disabled
				hint={
					eligibility === "department_only"
						? "Auto-filled for this department-only event"
						: `Open to ${allowedDepartments[0]} students`
				}
			/>
		);
	}
	if (allowedDepartments.length > 1) {
		return (
			<Select
				label={eligibility === "department_only" ? "Department *" : `${label} *`}
				error={form.formState.errors.organization?.message}
				{...form.register("organization")}
			>
				<option value="">Select department...</option>
				{allowedDepartments.map((dept) => (
					<option key={dept} value={dept}>
						{dept}
					</option>
				))}
			</Select>
		);
	}
	return (
		<Input
			label={label}
			placeholder={placeholder}
			error={form.formState.errors.organization?.message}
			{...form.register("organization")}
		/>
	);
}

export function EventParticipationDetailFields({
	user,
	isCompetition,
	participationMode,
	eligibility = "open",
	allowedDepartments = [],
	form,
}: {
	user: UserPublicDto | null;
	isCompetition: boolean;
	participationMode: string | undefined;
	eligibility?: string | undefined;
	allowedDepartments?: string[] | undefined;
	form: UseFormReturn<ParticipateFormValues>;
}) {
	return (
		<>
			{!user ? (
				<>
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<Input
							label="Full Name"
							placeholder="Your full name"
							autoComplete="name"
							error={form.formState.errors.fullName?.message}
							{...form.register("fullName")}
						/>
						<Input
							label="Email Address"
							type="email"
							placeholder="you@example.com"
							autoComplete="email"
							error={form.formState.errors.email?.message}
							{...form.register("email")}
						/>
					</div>

					<Input
						label="Create Participant Password"
						type="password"
						required
						autoComplete="new-password"
						hint="Minimum 10 characters - unlocks your Participant Dashboard"
						error={form.formState.errors.password?.message}
						{...form.register("password")}
					/>

					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<Input
							label="Phone"
							placeholder="+91 9876543210"
							error={form.formState.errors.phone?.message}
							{...form.register("phone")}
						/>
						<DepartmentOrganizationField
							eligibility={eligibility}
							allowedDepartments={allowedDepartments}
							form={form}
							label="College / Department"
							placeholder="Institute or Department"
						/>
					</div>

					<Input
						label={
							eligibility === "open"
								? "Enrollment No. (Optional for external visitors)"
								: "Enrollment Number (optional)"
						}
						placeholder="DE2502030"
						error={form.formState.errors.enrollmentNumber?.message}
						{...form.register("enrollmentNumber")}
					/>
				</>
			) : (
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<Input
						label="Contact Phone"
						placeholder="+91 9876543210"
						error={form.formState.errors.phone?.message}
						{...form.register("phone")}
					/>
					<DepartmentOrganizationField
						eligibility={eligibility}
						allowedDepartments={allowedDepartments}
						form={form}
						label="Department / Team Affiliation"
						placeholder="School of Instrumentation"
					/>
				</div>
			)}

			{isCompetition ? (
				<>
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<Select
							label="Participation Mode"
							error={form.formState.errors.participationMode?.message}
							{...form.register("participationMode")}
						>
							{PARTICIPATION_MODES.map((m) => (
								<option key={m} value={m}>
									{m === "solo" ? "Solo Participant" : "Team Entry"}
								</option>
							))}
						</Select>
						{participationMode === "team" ? (
							<Input
								label="Team Name"
								placeholder="e.g., Circuit Breakers"
								error={form.formState.errors.teamName?.message}
								{...form.register("teamName")}
							/>
						) : null}
					</div>
					<Textarea
						label="Project Idea / Problem Track"
						placeholder="Briefly describe what you plan to build..."
						error={form.formState.errors.projectIdea?.message}
						{...form.register("projectIdea")}
					/>
				</>
			) : (
				<Textarea
					label="Topics / Questions for Session"
					placeholder="Anything specific you want covered during the session..."
					error={form.formState.errors.notes?.message}
					{...form.register("notes")}
				/>
			)}
		</>
	);
}
