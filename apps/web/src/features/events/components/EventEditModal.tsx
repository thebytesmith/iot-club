import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
	EVENT_MODES,
	EVENT_TYPES,
	updateEventSchema,
	type EligibilityTier,
	type EventDto,
} from "@iot-club/shared";
import type { z } from "zod";
import { EligibilityFields } from "../../../components/ui/EligibilityFields";
import {
	Button,
	Input,
	Modal,
	ModalCancelButton,
	Select,
	Textarea,
} from "../../../components/ui/Primitives";
import { EventBannerUploader } from "../../../components/media/EventBannerUploader";
import {
	fromLocalDateTimeInput,
	toLocalDateTimeInput,
} from "../../../lib/date-input";
import { scrollToFirstFormError } from "../../../lib/form-errors";
import { PaymentConfigPanel } from "./PaymentConfigPanel";
import { EventExtendedFormSections } from "./EventExtendedFormSections";
import {
	buildExtendedUpdatePayload,
	EMPTY_EXTENDED_STATE,
	eventToExtendedState,
	type EventExtendedFormState,
} from "./event-extended-state";
import {
	EventEditCompetitionSection,
	EventEditWorkshopSection,
	toNullableIsoDate,
	toNullableNumber,
	toNullableText,
	type UpdateEventInput,
} from "./EventEditSections";

type UpdateEventValues = z.infer<typeof updateEventSchema>;

function toRequiredIsoDate(value: string): string {
	return value ? fromLocalDateTimeInput(value) : "";
}

function toEventEditDefaults(event: EventDto): UpdateEventInput {
	return {
		title: event.title,
		slug: event.slug,
		shortSummary: event.shortSummary ?? "",
		description: event.description,
		type: event.type,
		mode: event.mode,
		venue: event.venue,
		meetingUrl: event.meetingUrl ?? "",
		startsAt: toLocalDateTimeInput(event.startsAt),
		endsAt: toLocalDateTimeInput(event.endsAt),
		registrationOpensAt: toLocalDateTimeInput(event.registrationOpensAt),
		registrationClosesAt: toLocalDateTimeInput(event.registrationClosesAt),
		cancellationDeadline: toLocalDateTimeInput(event.cancellationDeadline),
		capacity: event.capacity !== null ? String(event.capacity) : "",
		eligibility: event.eligibility ?? "open",
		eligibilityLabel: event.eligibilityLabel ?? "",
		eligibilityNote: event.eligibilityNote ?? "",
		allowedColleges: event.allowedColleges ?? [],
		allowedDepartments: event.allowedDepartments ?? [],
		attendancePoints: String(event.attendancePoints),
		waitlistEnabled: event.waitlistEnabled,
		waitlistCapacity:
			typeof event.waitlistCapacity === "number"
				? String(event.waitlistCapacity)
				: "",
		isPublic: event.isPublic,
		requiresPayment: event.requiresPayment,
		feeAmount: event.feeAmount != null ? String(event.feeAmount) : "",
		upiId: event.upiId ?? "",
		bankingName: event.bankingName ?? "",
		paymentInstructions: event.paymentInstructions ?? "",
		confirmationLink: event.confirmationLink ?? "",
		confirmationLinkLabel: event.confirmationLinkLabel ?? "",
		prerequisites: event.prerequisites ?? "",
		toolsRequired: event.toolsRequired ?? "",
		resourcesUrl: event.resourcesUrl ?? "",
		certificateAvailable: Boolean(event.certificateAvailable),
		minTeamSize: event.minTeamSize != null ? String(event.minTeamSize) : "",
		maxTeamSize: event.maxTeamSize != null ? String(event.maxTeamSize) : "",
		submissionDeadline: toLocalDateTimeInput(event.submissionDeadline),
		prizes: event.prizes ?? "",
		judgingRubric: event.judgingRubric ?? "",
		rulesUrl: event.rulesUrl ?? "",
	};
}

export function EventEditModal({
	event,
	canManageBanner,
	open,
	onClose,
	updatingEvent,
	onConfirmEdit,
	onBannerUpdated,
}: {
	event: EventDto;
	canManageBanner: boolean;
	open: boolean;
	onClose: () => void;
	updatingEvent: boolean;
	onConfirmEdit: (payload: Record<string, unknown>) => void;
	onBannerUpdated: () => void;
}) {
	const editFormId = useId();
	const [instructorName, setInstructorName] = useState("");
	const [instructorOrg, setInstructorOrg] = useState("");
	const [instructorBio, setInstructorBio] = useState("");
	const [tracksText, setTracksText] = useState("");
	const [extendedState, setExtendedState] =
		useState<EventExtendedFormState>(EMPTY_EXTENDED_STATE);
	const [extraDirty, setExtraDirty] = useState(false);

	const form = useForm<UpdateEventInput, unknown, UpdateEventValues>({
		resolver: zodResolver(updateEventSchema),
		defaultValues: toEventEditDefaults(event),
	});

	useEffect(() => {
		if (!open) return;
		form.reset(toEventEditDefaults(event));
		setInstructorName(event.instructor?.name ?? "");
		setInstructorOrg(event.instructor?.org ?? "");
		setInstructorBio(event.instructor?.bio ?? "");
		setTracksText((event.tracks ?? []).join(", "));
		setExtendedState(eventToExtendedState(event));
		setExtraDirty(false);
	}, [open, event, form]);

	const watchedType = form.watch("type") ?? event.type;
	const watchedTitle = form.watch("title") ?? event.title;
	const watchedSlug = form.watch("slug") ?? "";
	const watchedMode = form.watch("mode") ?? event.mode;
	const watchedWaitlistEnabled = Boolean(form.watch("waitlistEnabled"));
	const watchedCertificateAvailable = Boolean(
		form.watch("certificateAvailable"),
	);
	const watchedRequiresPayment = Boolean(form.watch("requiresPayment"));
	const watchedFeeAmount = form.watch("feeAmount");
	const watchedUpiId = form.watch("upiId");
	const watchedBankingName = form.watch("bankingName");
	const watchedPaymentInstructions = form.watch("paymentInstructions");
	const watchedConfirmationLink = form.watch("confirmationLink");
	const watchedConfirmationLinkLabel = form.watch("confirmationLinkLabel");

	const { errors } = form.formState;

	const handleEditSubmit = (values: UpdateEventValues) => {
		const nextType = values.type ?? event.type;
		const isWorkshopType =
			nextType === "workshop" ||
			nextType === "session" ||
			nextType === "seminar";
		const isCompetitionType = nextType === "competition";
		const tracks = tracksText
			.split(",")
			.map((t) => t.trim())
			.filter(Boolean);

		const payload: Record<string, unknown> = {
			...values,
			eligibilityLabel:
				typeof values.eligibilityLabel === "string" &&
				values.eligibilityLabel.trim()
					? values.eligibilityLabel.trim()
					: null,
			eligibilityNote:
				typeof values.eligibilityNote === "string" &&
				values.eligibilityNote.trim()
					? values.eligibilityNote.trim()
					: null,
			allowedColleges: values.allowedColleges ?? [],
			allowedDepartments: values.allowedDepartments ?? [],
			...(values.startsAt instanceof Date
				? { startsAt: values.startsAt.toISOString() }
				: {}),
			...(values.endsAt instanceof Date
				? { endsAt: values.endsAt.toISOString() }
				: {}),
			...(values.registrationOpensAt instanceof Date
				? { registrationOpensAt: values.registrationOpensAt.toISOString() }
				: {}),
			...(values.registrationClosesAt instanceof Date
				? { registrationClosesAt: values.registrationClosesAt.toISOString() }
				: {}),
			...(values.cancellationDeadline instanceof Date
				? { cancellationDeadline: values.cancellationDeadline.toISOString() }
				: {}),
			...(values.submissionDeadline instanceof Date
				? { submissionDeadline: values.submissionDeadline.toISOString() }
				: {}),
			...(isWorkshopType
				? {
						instructor: instructorName.trim()
							? {
									name: instructorName.trim(),
									...(instructorOrg.trim()
										? { org: instructorOrg.trim() }
										: {}),
									...(instructorBio.trim()
										? { bio: instructorBio.trim() }
										: {}),
								}
							: null,
					}
				: {}),
			...(isCompetitionType ? { tracks } : {}),
			...buildExtendedUpdatePayload(
				extendedState,
				nextType,
				Boolean(values.certificateAvailable),
			),
			requiresPayment: Boolean(values.requiresPayment),
			...(values.requiresPayment
				? {}
				: {
						feeAmount: null,
						upiId: null,
						bankingName: null,
						paymentInstructions: null,
						confirmationLink: null,
						confirmationLinkLabel: null,
					}),
		};

		onConfirmEdit(payload);
	};

	return (
		<Modal
			open={open}
			onClose={onClose}
			confirmOnClose
			hasUnsavedChanges={form.formState.isDirty || extraDirty}
			title="Edit Event"
			footer={
				<div className="flex justify-end gap-2">
					<ModalCancelButton fallbackClose={onClose} />
					<Button type="submit" form={editFormId} loading={updatingEvent}>
						Save Changes
					</Button>
				</div>
			}
		>
			<form
				id={editFormId}
				noValidate
				className="space-y-4"
				onSubmit={form.handleSubmit(handleEditSubmit, scrollToFirstFormError)}
			>
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<Input
						label="Title"
						error={errors.title?.message}
						{...form.register("title")}
					/>
					<Input
						label="Page Link"
						placeholder="auto-generated-from-title"
						hint={`Public URL: /events/${(typeof watchedSlug === "string" ? watchedSlug.trim() : "") || "your-slug"}`}
						error={errors.slug?.message}
						{...form.register("slug", {
							setValueAs: (v: string) => {
								const t = v.trim().toLowerCase();
								return t ? t : undefined;
							},
						})}
					/>
				</div>
				<Input
					label="Short Summary"
					placeholder="One-line summary for cards and previews"
					error={errors.shortSummary?.message}
					{...form.register("shortSummary", { setValueAs: toNullableText })}
				/>
				<Textarea
					label="Description"
					error={errors.description?.message}
					{...form.register("description")}
				/>
				<EligibilityFields
					eligibility={(form.watch("eligibility") as EligibilityTier | undefined) ?? "open"}
					onEligibilityChange={(val) => {
						form.setValue("eligibility", val, { shouldDirty: true });
					}}
					eligibilityLabel={
						typeof form.watch("eligibilityLabel") === "string"
							? (form.watch("eligibilityLabel") as string)
							: ""
					}
					onEligibilityLabelChange={(val) => {
						form.setValue("eligibilityLabel", val, { shouldDirty: true });
					}}
					eligibilityNote={
						typeof form.watch("eligibilityNote") === "string"
							? (form.watch("eligibilityNote") as string)
							: ""
					}
					onEligibilityNoteChange={(val) => {
						form.setValue("eligibilityNote", val, { shouldDirty: true });
					}}
					allowedColleges={
						Array.isArray(form.watch("allowedColleges"))
							? (form.watch("allowedColleges") as string[])
							: []
					}
					onAllowedCollegesChange={(val) => {
						form.setValue("allowedColleges", val, { shouldDirty: true });
						setExtraDirty(true);
					}}
					allowedDepartments={
						Array.isArray(form.watch("allowedDepartments"))
							? (form.watch("allowedDepartments") as string[])
							: []
					}
					onAllowedDepartmentsChange={(val) => {
						form.setValue("allowedDepartments", val, { shouldDirty: true });
						setExtraDirty(true);
					}}
					errors={{
						eligibility: errors.eligibility?.message,
						eligibilityLabel: errors.eligibilityLabel?.message,
						eligibilityNote: errors.eligibilityNote?.message,
						allowedColleges: errors.allowedColleges?.message,
						allowedDepartments: errors.allowedDepartments?.message,
					}}
				/>
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<Select
						label="Type"
						error={errors.type?.message}
						{...form.register("type")}
					>
						{EVENT_TYPES.map((t) => (
							<option key={t} value={t}>
								{t}
							</option>
						))}
					</Select>
					<Select
						label="Mode"
						error={errors.mode?.message}
						{...form.register("mode")}
					>
						{EVENT_MODES.map((m) => (
							<option key={m} value={m}>
								{m.replace("_", " ")}
							</option>
						))}
					</Select>
				</div>
				<Input
					label="Venue"
					placeholder="e.g., IoT Lab 204 or Online (Google Meet)"
					error={errors.venue?.message}
					{...form.register("venue")}
				/>
				{watchedMode !== "in_person" ? (
					<Input
						label="Meeting URL (https://)"
						placeholder="https://meet.example.com/..."
						error={errors.meetingUrl?.message}
						{...form.register("meetingUrl", { setValueAs: toNullableText })}
					/>
				) : null}
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<Input
						label="Starts At"
						type="datetime-local"
						error={errors.startsAt?.message}
						{...form.register("startsAt", { setValueAs: toRequiredIsoDate })}
					/>
					<Input
						label="Ends At"
						type="datetime-local"
						error={errors.endsAt?.message}
						{...form.register("endsAt", { setValueAs: toRequiredIsoDate })}
					/>
					<Input
						label="Registration Opens"
						type="datetime-local"
						error={errors.registrationOpensAt?.message}
						{...form.register("registrationOpensAt", {
							setValueAs: toRequiredIsoDate,
						})}
					/>
					<Input
						label="Registration Closes"
						type="datetime-local"
						error={errors.registrationClosesAt?.message}
						{...form.register("registrationClosesAt", {
							setValueAs: toRequiredIsoDate,
						})}
					/>
				</div>
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
					<Input
						label="Cancellation Deadline"
						type="datetime-local"
						error={errors.cancellationDeadline?.message}
						{...form.register("cancellationDeadline", {
							setValueAs: toNullableIsoDate,
						})}
					/>
					<Input
						label="Capacity (blank = unlimited)"
						type="number"
						min={1}
						error={errors.capacity?.message}
						{...form.register("capacity", { setValueAs: toNullableNumber })}
					/>
					<Input
						label="Attendance Points"
						type="number"
						min={0}
						error={errors.attendancePoints?.message}
						{...form.register("attendancePoints", {
							setValueAs: (v: string) => (v.trim() === "" ? 0 : Number(v)),
						})}
					/>
				</div>
				<div className="flex flex-wrap items-center gap-4 text-sm text-ink-primary">
					<label className="inline-flex items-center gap-2">
						<input type="checkbox" {...form.register("waitlistEnabled")} />
						Enable waitlist
					</label>
					<label className="inline-flex items-center gap-2">
						<input type="checkbox" {...form.register("isPublic")} />
						Public listing
					</label>
				</div>
				{watchedWaitlistEnabled ? (
					<Input
						label="Waitlist Capacity (blank = unlimited)"
						type="number"
						min={1}
						error={errors.waitlistCapacity?.message}
						{...form.register("waitlistCapacity", {
							setValueAs: toNullableNumber,
						})}
					/>
				) : null}
				{watchedType === "workshop" ||
				watchedType === "session" ||
				watchedType === "seminar" ? (
					<EventEditWorkshopSection
						instructorName={instructorName}
						setInstructorName={setInstructorName}
						instructorOrg={instructorOrg}
						setInstructorOrg={setInstructorOrg}
						instructorBio={instructorBio}
						setInstructorBio={setInstructorBio}
						onExtraDirty={() => {
							setExtraDirty(true);
						}}
						register={form.register}
						errors={errors}
					/>
				) : null}
				{watchedType === "competition" ? (
					<EventEditCompetitionSection
						tracksText={tracksText}
						setTracksText={setTracksText}
						onExtraDirty={() => {
							setExtraDirty(true);
						}}
						register={form.register}
						errors={errors}
					/>
				) : null}
				{canManageBanner ? (
					<>
						<EventBannerUploader
							eventId={event.id}
							currentBanner={event.banner}
							eventTitle={watchedTitle || event.title}
							onUpdated={onBannerUpdated}
						/>
						<PaymentConfigPanel
							eventId={event.id}
							currentQrUrl={event.paymentQrUrl}
							value={{
								requiresPayment: watchedRequiresPayment,
								feeAmount:
									typeof watchedFeeAmount === "number" ||
									typeof watchedFeeAmount === "string"
										? String(watchedFeeAmount)
										: "",
								upiId: watchedUpiId ?? "",
								bankingName: watchedBankingName ?? "",
								paymentInstructions: watchedPaymentInstructions ?? "",
								confirmationLink: watchedConfirmationLink ?? "",
								confirmationLinkLabel: watchedConfirmationLinkLabel ?? "",
							}}
							errors={{
								...(errors.feeAmount?.message
									? { feeAmount: errors.feeAmount.message }
									: {}),
								...(errors.upiId?.message
									? { upiId: errors.upiId.message }
									: {}),
								...(errors.bankingName?.message
									? { bankingName: errors.bankingName.message }
									: {}),
								...(errors.paymentInstructions?.message
									? { paymentInstructions: errors.paymentInstructions.message }
									: {}),
								...(errors.confirmationLink?.message
									? { confirmationLink: errors.confirmationLink.message }
									: {}),
								...(errors.confirmationLinkLabel?.message
									? {
											confirmationLinkLabel:
												errors.confirmationLinkLabel.message,
										}
									: {}),
							}}
							onChange={(next) => {
								form.setValue("requiresPayment", next.requiresPayment, {
									shouldDirty: true,
									shouldValidate: true,
								});
								form.setValue(
									"feeAmount",
									next.feeAmount.trim() ? Number(next.feeAmount) : null,
									{ shouldDirty: true, shouldValidate: true },
								);
								form.setValue("upiId", toNullableText(next.upiId), {
									shouldDirty: true,
									shouldValidate: true,
								});
								form.setValue("bankingName", toNullableText(next.bankingName), {
									shouldDirty: true,
									shouldValidate: true,
								});
								form.setValue(
									"paymentInstructions",
									toNullableText(next.paymentInstructions),
									{ shouldDirty: true, shouldValidate: true },
								);
								form.setValue(
									"confirmationLink",
									toNullableText(next.confirmationLink ?? ""),
									{ shouldDirty: true, shouldValidate: true },
								);
								form.setValue(
									"confirmationLinkLabel",
									toNullableText(next.confirmationLinkLabel ?? ""),
									{ shouldDirty: true, shouldValidate: true },
								);
							}}
							onQrUpdated={onBannerUpdated}
						/>
						<EventExtendedFormSections
							eventId={event.id}
							eventType={watchedType}
							certificateAvailable={watchedCertificateAvailable}
							state={extendedState}
							setState={(next) => {
								setExtendedState(next);
								setExtraDirty(true);
							}}
						/>
					</>
				) : null}
			</form>
		</Modal>
	);
}
