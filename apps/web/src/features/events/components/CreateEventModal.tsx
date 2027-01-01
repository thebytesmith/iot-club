import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
	createEventSchema,
	EVENT_MODES,
	EVENT_TYPES,
	type EventDto,
} from "@iot-club/shared";
import { apiRequest } from "../../../lib/api-client";
import { scrollToFirstFormError } from "../../../lib/form-errors";
import { EligibilityFields } from "../../../components/ui/EligibilityFields";
import {
	Button,
	Input,
	Modal,
	ModalCancelButton,
	Select,
	Textarea,
} from "../../../components/ui/Primitives";
import { useToast } from "../../../components/ui/toast-context";
import { EventBannerUploader } from "../../../components/media/EventBannerUploader";
import {
	buildExtendedCreatePayload,
	EMPTY_EXTENDED_STATE,
	type EventExtendedFormState,
} from "./event-extended-state";
import {
	CreateEventTypeFields,
	type CreateEventFormInput,
	type CreateEventFormValues,
} from "./CreateEventTypeFields";

interface CreateEventModalProps {
	open: boolean;
	onClose: () => void;
}

export function CreateEventModal({ open, onClose }: CreateEventModalProps) {
	const queryClient = useQueryClient();
	const { showErrorToast } = useToast();
	const [pendingBanner, setPendingBanner] = useState<File | null>(null);
	const [pendingPaymentQr, setPendingPaymentQr] = useState<File | null>(null);
	const [instructorName, setInstructorName] = useState("");
	const [instructorOrg, setInstructorOrg] = useState("");
	const [instructorBio, setInstructorBio] = useState("");
	const [tracksText, setTracksText] = useState("");
	const [extendedState, setExtendedState] =
		useState<EventExtendedFormState>(EMPTY_EXTENDED_STATE);

	const form = useForm<CreateEventFormInput, unknown, CreateEventFormValues>({
		resolver: zodResolver(createEventSchema),
		defaultValues: {
			type: "workshop",
			mode: "in_person",
			waitlistEnabled: false,
			attendancePoints: 10,
			isPublic: true,
			coOrganizers: [],
			capacity: 30,
			eligibility: "open",
			eligibilityLabel: "",
			eligibilityNote: "",
			allowedColleges: [],
			allowedDepartments: [],
			requiresPayment: false,
			feeAmount: null,
			upiId: null,
			bankingName: null,
			paymentInstructions: null,
			confirmationLink: undefined,
			confirmationLinkLabel: undefined,
			certificateAvailable: false,
			tracks: [],
		},
	});

	const createMutation = useMutation({
		mutationFn: async (values: CreateEventFormValues) => {
			const tracks = tracksText
				.split(",")
				.map((t) => t.trim())
				.filter(Boolean);
			const cleanOptional = (val: string | undefined) =>
				val && val.trim() ? val.trim() : undefined;
			const isWorkshopType =
				values.type === "workshop" ||
				values.type === "session" ||
				values.type === "seminar";
			const isCompetitionType = values.type === "competition";

			const payload: CreateEventFormValues = {
				...values,
				shortSummary: cleanOptional(values.shortSummary),
				eligibility: values.eligibility,
				eligibilityLabel: cleanOptional(values.eligibilityLabel),
				eligibilityNote: cleanOptional(values.eligibilityNote),
				allowedColleges: values.allowedColleges ?? [],
				allowedDepartments: values.allowedDepartments ?? [],
				venue: values.venue.trim(),
				meetingUrl: cleanOptional(values.meetingUrl),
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
								: undefined,
							prerequisites: cleanOptional(values.prerequisites),
							toolsRequired: cleanOptional(values.toolsRequired),
							resourcesUrl: cleanOptional(values.resourcesUrl),
							certificateAvailable: values.certificateAvailable,
						}
					: {
							instructor: undefined,
							prerequisites: undefined,
							toolsRequired: undefined,
							resourcesUrl: undefined,
							certificateAvailable: false,
						}),
				...(isCompetitionType
					? {
							minTeamSize: values.minTeamSize || undefined,
							maxTeamSize: values.maxTeamSize || undefined,
							submissionDeadline: values.submissionDeadline || undefined,
							tracks,
							prizes: cleanOptional(values.prizes),
							judgingRubric: cleanOptional(values.judgingRubric),
							rulesUrl: cleanOptional(values.rulesUrl),
						}
					: {
							minTeamSize: undefined,
							maxTeamSize: undefined,
							submissionDeadline: undefined,
							tracks: [],
							prizes: undefined,
							judgingRubric: undefined,
							rulesUrl: undefined,
						}),
				...(values.requiresPayment
					? {}
					: {
							requiresPayment: false,
							feeAmount: null,
							upiId: null,
							bankingName: null,
							paymentInstructions: null,
							confirmationLink: undefined,
							confirmationLinkLabel: undefined,
						}),
				...buildExtendedCreatePayload(
					extendedState,
					values.type,
					values.certificateAvailable,
				),
				...(isCompetitionType ? { sponsors: [] } : {}),
			};
			const res = await apiRequest<EventDto>("/events", {
				method: "POST",
				body: payload,
			});
			if (
				isCompetitionType &&
				extendedState.sponsors.some(
					(s) => s.name.trim() && (s.pendingLogoFile || s.logoUrl),
				)
			) {
				const uploadedSponsors = await Promise.all(
					extendedState.sponsors
						.filter((s) => s.name.trim())
						.map(async (s) => {
							if (s.pendingLogoFile) {
								const logoForm = new FormData();
								logoForm.append("logo", s.pendingLogoFile);
								const uploaded = await apiRequest<{
									url: string;
									publicId: string;
								}>(`/events/${res.data.id}/sponsor-logo`, {
									method: "POST",
									body: logoForm,
									isFormData: true,
								});
								return {
									name: s.name.trim(),
									logoUrl: uploaded.data.url,
									logoPublicId: uploaded.data.publicId,
									...(s.websiteUrl?.trim()
										? { websiteUrl: s.websiteUrl.trim() }
										: {}),
								};
							}
							return {
								name: s.name.trim(),
								logoUrl: s.logoUrl.trim(),
								...(s.logoPublicId ? { logoPublicId: s.logoPublicId } : {}),
								...(s.websiteUrl?.trim()
									? { websiteUrl: s.websiteUrl.trim() }
									: {}),
							};
						}),
				);
				const validSponsors = uploadedSponsors.filter((s) => s.logoUrl);
				if (validSponsors.length > 0) {
					await apiRequest<EventDto>(`/events/${res.data.id}`, {
						method: "PATCH",
						body: { sponsors: validSponsors },
					});
				}
			}
			if (pendingBanner) {
				const formData = new FormData();
				formData.append("banner", pendingBanner);
				await apiRequest<EventDto>(`/events/${res.data.id}/banner`, {
					method: "POST",
					body: formData,
					isFormData: true,
				});
			}
			if (values.requiresPayment && pendingPaymentQr) {
				const qrData = new FormData();
				qrData.append("qr", pendingPaymentQr);
				await apiRequest<EventDto>(`/events/${res.data.id}/payment-qr`, {
					method: "POST",
					body: qrData,
					isFormData: true,
				});
			}
			return res.data;
		},
		onSuccess: () => {
			onClose();
			setPendingBanner(null);
			setPendingPaymentQr(null);
			setInstructorName("");
			setInstructorOrg("");
			setInstructorBio("");
			setTracksText("");
			setExtendedState(EMPTY_EXTENDED_STATE);
			form.reset();
			void queryClient.invalidateQueries({ queryKey: ["events"] });
		},
		onError: (err) => {
			showErrorToast(err, "Failed to create event.");
		},
	});

	const rawSlug = form.watch("slug");
	const slugHint =
		typeof rawSlug === "string" && rawSlug.trim()
			? rawSlug.trim()
			: "your-slug";

	return (
		<Modal
			open={open}
			onClose={onClose}
			confirmOnClose
			hasUnsavedChanges={Boolean(
				form.formState.isDirty ||
				pendingBanner ||
				pendingPaymentQr ||
				instructorName.trim() ||
				instructorOrg.trim() ||
				instructorBio.trim() ||
				tracksText.trim() ||
				JSON.stringify(extendedState) !== JSON.stringify(EMPTY_EXTENDED_STATE),
			)}
			title="Create Event"
		>
			<form
				onSubmit={form.handleSubmit((values) => {
					createMutation.mutate(values);
				}, scrollToFirstFormError)}
				className="space-y-4"
				noValidate
			>
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<Input
						label="Title"
						error={form.formState.errors.title?.message}
						{...form.register("title", {
							onChange: (e: { target: { value: string } }) => {
								if (!form.getFieldState("slug").isDirty) {
									const generated = e.target.value
										.toLowerCase()
										.trim()
										.replace(/[^a-z0-9]+/g, "-")
										.replace(/^-+|-+$/g, "")
										.slice(0, 120);
									form.setValue("slug", generated);
								}
							},
						})}
					/>
					<Input
						label="Page Link"
						placeholder="auto-generated-from-title"
						hint={`Public URL: /events/${slugHint}`}
						error={form.formState.errors.slug?.message}
						{...form.register("slug")}
					/>
				</div>
				<Input
					label="Short Summary"
					placeholder="One-line summary for event cards"
					error={form.formState.errors.shortSummary?.message}
					{...form.register("shortSummary")}
				/>
				<Textarea
					label="Description"
					error={form.formState.errors.description?.message}
					{...form.register("description")}
				/>
				<EligibilityFields
					eligibility={form.watch("eligibility") ?? "open"}
					onEligibilityChange={(val) => {
						form.setValue("eligibility", val, { shouldDirty: true });
					}}
					eligibilityLabel={form.watch("eligibilityLabel") ?? ""}
					onEligibilityLabelChange={(val) => {
						form.setValue("eligibilityLabel", val, { shouldDirty: true });
					}}
					eligibilityNote={form.watch("eligibilityNote") ?? ""}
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
					}}
					allowedDepartments={
						Array.isArray(form.watch("allowedDepartments"))
							? (form.watch("allowedDepartments") as string[])
							: []
					}
					onAllowedDepartmentsChange={(val) => {
						form.setValue("allowedDepartments", val, { shouldDirty: true });
					}}
					errors={{
						eligibility: form.formState.errors.eligibility?.message,
						eligibilityLabel: form.formState.errors.eligibilityLabel?.message,
						eligibilityNote: form.formState.errors.eligibilityNote?.message,
						allowedColleges:
							form.formState.errors.allowedColleges?.message,
						allowedDepartments:
							form.formState.errors.allowedDepartments?.message,
					}}
				/>
				<EventBannerUploader
					pendingFile={pendingBanner}
					onPendingFileChange={setPendingBanner}
					eventTitle={form.watch("title") || "New event banner"}
				/>
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<Select
						label="Type"
						error={form.formState.errors.type?.message}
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
						error={form.formState.errors.mode?.message}
						{...form.register("mode")}
					>
						{EVENT_MODES.map((m) => (
							<option key={m} value={m}>
								{m}
							</option>
						))}
					</Select>
				</div>
				<Input
					label="Venue"
					placeholder="e.g., IoT Lab 204 or Online (Google Meet)"
					error={form.formState.errors.venue?.message}
					{...form.register("venue")}
				/>
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<Input
						label="Starts At"
						type="datetime-local"
						error={form.formState.errors.startsAt?.message}
						{...form.register("startsAt")}
					/>
					<Input
						label="Ends At"
						type="datetime-local"
						error={form.formState.errors.endsAt?.message}
						{...form.register("endsAt")}
					/>
					<Input
						label="Registration Opens"
						type="datetime-local"
						error={form.formState.errors.registrationOpensAt?.message}
						{...form.register("registrationOpensAt")}
					/>
					<Input
						label="Registration Closes"
						type="datetime-local"
						error={form.formState.errors.registrationClosesAt?.message}
						{...form.register("registrationClosesAt")}
					/>
				</div>
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<Input
						label="Capacity (leave empty for unlimited)"
						type="number"
						error={form.formState.errors.capacity?.message}
						{...form.register("capacity", {
							setValueAs: (v: string) => (v === "" ? null : Number(v)),
						})}
					/>
					<Input
						label="Attendance Points"
						type="number"
						error={form.formState.errors.attendancePoints?.message}
						{...form.register("attendancePoints")}
					/>
				</div>
				<label className="flex items-center gap-2 text-sm text-ink-primary">
					<input
						type="checkbox"
						className="h-4 w-4"
						{...form.register("waitlistEnabled")}
					/>
					Enable Waitlist when full
				</label>

				<CreateEventTypeFields
					form={form}
					instructorName={instructorName}
					setInstructorName={setInstructorName}
					instructorOrg={instructorOrg}
					setInstructorOrg={setInstructorOrg}
					instructorBio={instructorBio}
					setInstructorBio={setInstructorBio}
					tracksText={tracksText}
					setTracksText={setTracksText}
					pendingPaymentQr={pendingPaymentQr}
					setPendingPaymentQr={setPendingPaymentQr}
					extendedState={extendedState}
					setExtendedState={setExtendedState}
				/>

				<div className="flex justify-end gap-2 pt-2">
					<ModalCancelButton fallbackClose={onClose} />
					<Button type="submit" loading={createMutation.isPending}>
						Create Draft Event
					</Button>
				</div>
			</form>
		</Modal>
	);
}
