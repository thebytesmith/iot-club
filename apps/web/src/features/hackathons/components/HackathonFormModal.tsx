import { useEffect, useRef, useState } from "react";
import {
	normalizeEligibilityScope,
	type EventContactInfoDto,
	type HackathonDto,
	type HackathonEligibility,
	type HackathonFaqDto,
	type HackathonProblemStatementDto,
	type HackathonScheduleSlotDto,
	type MediaAssetDto,
	type ProblemStatementsReleaseMode,
} from "@iot-club/shared";
import { EventBannerUploader } from "../../../components/media/EventBannerUploader";
import { EligibilityFields } from "../../../components/ui/EligibilityFields";
import {
	Button,
	ErrorBanner,
	Input,
	Modal,
	ModalCancelButton,
	Textarea,
} from "../../../components/ui/Primitives";
import {
	fromIstDateTimeInput,
	fromLocalDateTimeInput,
	toIstDateTimeInput,
	toLocalDateTimeInput,
} from "../../../lib/date-input";
import {
	PaymentConfigPanel,
	type PaymentConfigFormValue,
} from "../../events/components/PaymentConfigPanel";
import { HackathonFormCollections } from "./HackathonFormCollections";
import {
	DEFAULT_RUBRIC,
	formatPrizesValue,
	toHackathonSlug,
	type HackathonFormPayload,
} from "./hackathon-form-types";

export type { HackathonFormPayload } from "./hackathon-form-types";

export function HackathonFormModal({
	open,
	mode,
	initial,
	submitting,
	error,
	onClose,
	onSubmit,
	onQrUpdated,
	onBannerUpdated,
}: {
	open: boolean;
	mode: "create" | "edit";
	initial?: HackathonDto;
	submitting: boolean;
	error: { message: string; requestId?: string } | null;
	onClose: () => void;
	onSubmit: (
		payload: HackathonFormPayload,
		pendingQrFile?: File | null,
		pendingBannerFile?: File | null,
	) => void;
	onQrUpdated?: () => void;
	onBannerUpdated?: () => void;
}) {
	const isDraftOrCreate = mode === "create" || initial?.status === "draft";

	const [title, setTitle] = useState("");
	const [slug, setSlug] = useState("");
	const [slugTouched, setSlugTouched] = useState(false);
	const [eyebrowText, setEyebrowText] = useState("");
	const [description, setDescription] = useState("");
	const [venue, setVenue] = useState("");
	const [venueError, setVenueError] = useState<string | undefined>(undefined);
	const [startsAt, setStartsAt] = useState("");
	const [endsAt, setEndsAt] = useState("");
	const [regOpens, setRegOpens] = useState("");
	const [regOpensError, setRegOpensError] = useState<string | undefined>(
		undefined,
	);
	const [regCloses, setRegCloses] = useState("");
	const formContainerRef = useRef<HTMLDivElement | null>(null);
	const [subDeadline, setSubDeadline] = useState("");
	const [minSize, setMinSize] = useState("1");
	const [maxSize, setMaxSize] = useState("4");
	const [eligibility, setEligibility] = useState<HackathonEligibility>("open");
	const [eligibilityLabel, setEligibilityLabel] = useState("");
	const [eligibilityNote, setEligibilityNote] = useState("");
	const [allowedColleges, setAllowedColleges] = useState<string[]>([]);
	const [allowedDepartments, setAllowedDepartments] = useState<string[]>([]);
	const [eligibilityErrors, setEligibilityErrors] = useState<{
		allowedColleges?: string | undefined;
		allowedDepartments?: string | undefined;
	}>({});
	const [rubric, setRubric] = useState(DEFAULT_RUBRIC);
	const [tracksRaw, setTracksRaw] = useState("");
	const [schedule, setSchedule] = useState<HackathonScheduleSlotDto[]>([]);
	const [problems, setProblems] = useState<HackathonProblemStatementDto[]>([]);
	const [releaseMode, setReleaseMode] =
		useState<ProblemStatementsReleaseMode>("scheduled");
	const [releaseAtInput, setReleaseAtInput] = useState("");
	const [faqs, setFaqs] = useState<HackathonFaqDto[]>([]);
	const [prizes, setPrizes] = useState("");
	const [rulesUrl, setRulesUrl] = useState("");
	const [contactName, setContactName] = useState("");
	const [contactEmail, setContactEmail] = useState("");
	const [contactPhone, setContactPhone] = useState("");
	const [contactSocial, setContactSocial] = useState("");
	const [requireRepoUrl, setRequireRepoUrl] = useState(true);
	const [requireDemoUrl, setRequireDemoUrl] = useState(false);
	const [requirePitchDeckUrl, setRequirePitchDeckUrl] = useState(false);
	const [submissionOpenHoursBefore, setSubmissionOpenHoursBefore] =
		useState("");
	const [allowSubmissions, setAllowSubmissions] = useState(true);
	const [postRegistrationMessage, setPostRegistrationMessage] = useState("");
	const [paymentConfig, setPaymentConfig] = useState<PaymentConfigFormValue>({
		requiresPayment: false,
		feeAmount: "",
		upiId: "",
		bankingName: "",
		paymentInstructions: "",
		confirmationLink: "",
		confirmationLinkLabel: "",
	});
	const [pendingQrFile, setPendingQrFile] = useState<File | null>(null);
	const [liveQrUrl, setLiveQrUrl] = useState<string | undefined>(undefined);
	const [pendingBannerFile, setPendingBannerFile] = useState<File | null>(null);
	const [liveBanner, setLiveBanner] = useState<
		MediaAssetDto | null | undefined
	>(undefined);
	const [dirty, setDirty] = useState(false);

	useEffect(() => {
		if (!open) return;
		if (mode === "edit" && initial) {
			setTitle(initial.title);
			setSlug(initial.slug);
			setSlugTouched(true);
			setEyebrowText(initial.eyebrowText ?? "");
			setDescription(initial.description);
			setVenue(initial.venue);
			setVenueError(undefined);
			setStartsAt(toLocalDateTimeInput(initial.startsAt));
			setEndsAt(toLocalDateTimeInput(initial.endsAt));
			setRegOpens(
				initial.registrationOpensAt
					? toLocalDateTimeInput(initial.registrationOpensAt)
					: "",
			);
			setRegOpensError(undefined);
			setRegCloses(toLocalDateTimeInput(initial.registrationClosesAt));
			setSubDeadline(toLocalDateTimeInput(initial.submissionDeadline));
			setMinSize(String(initial.minTeamSize));
			setMaxSize(String(initial.maxTeamSize));
			setEligibility(initial.eligibility);
			setEligibilityLabel(initial.eligibilityLabel ?? "");
			setEligibilityNote(initial.eligibilityNote ?? "");
			setAllowedColleges(initial.allowedColleges ?? []);
			setAllowedDepartments(initial.allowedDepartments ?? []);
			setEligibilityErrors({});
			setRubric(initial.rubric.length > 0 ? initial.rubric : DEFAULT_RUBRIC);
			setTracksRaw((initial.tracks ?? []).join(", "));
			setSchedule(initial.schedule ?? []);
			setProblems(initial.problemStatements ?? []);
			setReleaseMode(
				initial.problemStatementsReleaseMode ??
					initial.problemStatementsMeta?.releaseMode ??
					"scheduled",
			);
			setReleaseAtInput(toIstDateTimeInput(initial.problemStatementsReleaseAt));
			setFaqs(initial.faqs ?? []);
			setPrizes(formatPrizesValue(initial.prizes));
			setRulesUrl(initial.rulesUrl ?? "");
			setContactName(initial.contactInfo?.name ?? "");
			setContactEmail(initial.contactInfo?.email ?? "");
			setContactPhone(initial.contactInfo?.phone ?? "");
			setContactSocial(initial.contactInfo?.socialHandle ?? "");
			setRequireRepoUrl(initial.submissionRequirements?.requireRepoUrl ?? true);
			setRequireDemoUrl(
				initial.submissionRequirements?.requireDemoUrl ?? false,
			);
			setRequirePitchDeckUrl(
				initial.submissionRequirements?.requirePitchDeckUrl ?? false,
			);
			setSubmissionOpenHoursBefore(
				initial.submissionOpenHoursBefore != null
					? String(initial.submissionOpenHoursBefore)
					: "",
			);
			setAllowSubmissions(initial.allowSubmissions ?? true);
			setPostRegistrationMessage(initial.postRegistrationMessage ?? "");
			setPaymentConfig({
				requiresPayment: initial.requiresPayment,
				feeAmount: initial.feeAmount != null ? String(initial.feeAmount) : "",
				upiId: initial.upiId ?? "",
				bankingName: initial.bankingName ?? "",
				paymentInstructions: initial.paymentInstructions ?? "",
				confirmationLink: initial.confirmationLink ?? "",
				confirmationLinkLabel: initial.confirmationLinkLabel ?? "",
			});
			setLiveQrUrl(initial.paymentQrUrl);
			setPendingQrFile(null);
			setLiveBanner(initial.banner);
			setPendingBannerFile(null);
		} else if (mode === "create") {
			setTitle("");
			setSlug("");
			setSlugTouched(false);
			setEyebrowText("");
			setDescription("");
			setVenue("");
			setVenueError(undefined);
			setStartsAt("");
			setEndsAt("");
			setRegOpens("");
			setRegOpensError(undefined);
			setRegCloses("");
			setSubDeadline("");
			setMinSize("1");
			setMaxSize("4");
			setEligibility("open");
			setEligibilityLabel("");
			setEligibilityNote("");
			setAllowedColleges([]);
			setAllowedDepartments([]);
			setEligibilityErrors({});
			setRubric(DEFAULT_RUBRIC);
			setTracksRaw("");
			setSchedule([]);
			setProblems([]);
			setReleaseMode("scheduled");
			setReleaseAtInput("");
			setFaqs([]);
			setPrizes("");
			setRulesUrl("");
			setContactName("");
			setContactEmail("");
			setContactPhone("");
			setContactSocial("");
			setRequireRepoUrl(true);
			setRequireDemoUrl(false);
			setRequirePitchDeckUrl(false);
			setSubmissionOpenHoursBefore("");
			setAllowSubmissions(true);
			setPostRegistrationMessage("");
			setPaymentConfig({
				requiresPayment: false,
				feeAmount: "",
				upiId: "",
				bankingName: "",
				paymentInstructions: "",
				confirmationLink: "",
				confirmationLinkLabel: "",
			});
			setLiveQrUrl(undefined);
			setPendingQrFile(null);
			setLiveBanner(undefined);
			setPendingBannerFile(null);
		}
		setDirty(false);
	}, [open, mode, initial]);

	const handleSubmit = () => {
		let hasValidationError = false;
		if (venue.trim().length < 2) {
			setVenueError("Venue is required (at least 2 characters)");
			hasValidationError = true;
		} else {
			setVenueError(undefined);
		}
		if (!regOpens.trim()) {
			setRegOpensError("Registration Opens is required");
			hasValidationError = true;
		} else if (
			regCloses.trim() &&
			fromLocalDateTimeInput(regOpens) >= fromLocalDateTimeInput(regCloses)
		) {
			setRegOpensError("Registration Opens must be before Registration Closes");
			hasValidationError = true;
		} else {
			setRegOpensError(undefined);
		}
		const scope = normalizeEligibilityScope(eligibility);
		const nextEligErrors: {
			allowedColleges?: string;
			allowedDepartments?: string;
		} = {};
		if (scope === "department_only") {
			if (allowedColleges.length === 0) {
				nextEligErrors.allowedColleges =
					"Department Only requires at least 1 default College.";
				hasValidationError = true;
			}
			if (allowedDepartments.length === 0) {
				nextEligErrors.allowedDepartments =
					"Department Only requires at least 1 default Department.";
				hasValidationError = true;
			}
		} else if (eligibility === "college_only" && allowedColleges.length === 0) {
			nextEligErrors.allowedColleges =
				"College Students Only requires at least 1 default College.";
			hasValidationError = true;
		}
		setEligibilityErrors(nextEligErrors);
		if (hasValidationError) {
			window.requestAnimationFrame(() => {
				const firstInvalid =
					formContainerRef.current?.querySelector<HTMLElement>(
						'[aria-invalid="true"]',
					);
				if (firstInvalid) {
					firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
					firstInvalid.focus();
				}
			});
			return;
		}

		const tracks = Array.from(
			new Set(
				tracksRaw
					.split(",")
					.map((t) => t.trim())
					.filter(Boolean),
			),
		);
		const cleanedProblems = problems
			.map((p) => {
				const summary = (p.summary ?? "").trim();
				const descriptionText = (p.description || summary).trim();
				return {
					...(p.id?.trim() ? { id: p.id.trim() } : {}),
					...(p.code?.trim() ? { code: p.code.trim() } : {}),
					track: p.track.trim(),
					title: p.title.trim(),
					...(summary ? { summary } : {}),
					description: descriptionText,
					...(p.details?.trim() ? { details: p.details.trim() } : {}),
					...(p.briefUrl?.trim() ? { briefUrl: p.briefUrl.trim() } : {}),
				};
			})
			.filter((p) => p.track && p.title && p.description);
		const cleanedFaqs = faqs
			.map((f) => ({
				question: f.question.trim(),
				answer: f.answer.trim(),
			}))
			.filter((f) => f.question && f.answer);
		const cleanedSchedule = schedule
			.map((s) => ({
				time: s.time.trim(),
				title: s.title.trim(),
				detail: s.detail.trim(),
			}))
			.filter((s) => s.time && s.title && s.detail);
		const contactInfo: EventContactInfoDto = {};
		if (contactName.trim()) contactInfo.name = contactName.trim();
		if (contactEmail.trim())
			contactInfo.email = contactEmail.trim().toLowerCase();
		if (contactPhone.trim()) contactInfo.phone = contactPhone.trim();
		if (contactSocial.trim()) contactInfo.socialHandle = contactSocial.trim();
		const hasContact = Object.keys(contactInfo).length > 0;

		onSubmit(
			{
				title: title.trim(),
				...(slug.trim() ? { slug: slug.trim() } : {}),
				...(eyebrowText.trim()
					? { eyebrowText: eyebrowText.trim() }
					: mode === "edit"
						? { eyebrowText: null }
						: {}),
				description: description.trim(),
				venue: venue.trim(),
				startsAt: fromLocalDateTimeInput(startsAt),
				endsAt: fromLocalDateTimeInput(endsAt),
				registrationOpensAt: fromLocalDateTimeInput(regOpens),
				registrationClosesAt: fromLocalDateTimeInput(regCloses),
				submissionDeadline: fromLocalDateTimeInput(subDeadline),
				eligibility,
				...(eligibilityLabel.trim()
					? { eligibilityLabel: eligibilityLabel.trim() }
					: mode === "edit"
						? { eligibilityLabel: null }
						: {}),
				...(eligibilityNote.trim()
					? { eligibilityNote: eligibilityNote.trim() }
					: mode === "edit"
						? { eligibilityNote: null }
						: {}),
				allowedColleges,
				allowedDepartments,
				...(isDraftOrCreate
					? {
							minTeamSize: Number(minSize),
							maxTeamSize: Number(maxSize),
							rubric: rubric.map((r) => ({
								key: r.key.trim(),
								label: r.label.trim(),
								maxScore: r.maxScore,
								weight: r.weight,
							})),
						}
					: {}),
				requiresPayment: paymentConfig.requiresPayment,
				...(paymentConfig.requiresPayment
					? {
							feeAmount: paymentConfig.feeAmount.trim()
								? Number(paymentConfig.feeAmount)
								: null,
							upiId: paymentConfig.upiId.trim() || null,
							bankingName: paymentConfig.bankingName.trim() || null,
							paymentInstructions:
								paymentConfig.paymentInstructions.trim() || null,
							confirmationLink:
								paymentConfig.confirmationLink?.trim() || null,
							confirmationLinkLabel:
								paymentConfig.confirmationLinkLabel?.trim() || null,
						}
					: mode === "edit"
						? {
								feeAmount: null,
								upiId: null,
								bankingName: null,
								paymentInstructions: null,
								confirmationLink: null,
								confirmationLinkLabel: null,
							}
						: {}),
				tracks,
				schedule: cleanedSchedule,
				problemStatements: cleanedProblems,
				problemStatementsReleaseMode: releaseMode,
				problemStatementsReleaseAt:
					releaseMode === "scheduled"
						? fromIstDateTimeInput(releaseAtInput)
						: null,
				faqs: cleanedFaqs,
				...(prizes.trim()
					? { prizes: prizes.trim() }
					: mode === "edit"
						? { prizes: null }
						: {}),
				...(rulesUrl.trim()
					? { rulesUrl: rulesUrl.trim() }
					: mode === "edit"
						? { rulesUrl: null }
						: {}),
				...(hasContact
					? { contactInfo }
					: mode === "edit"
						? { contactInfo: null }
						: {}),
				...(postRegistrationMessage.trim()
					? { postRegistrationMessage: postRegistrationMessage.trim() }
					: mode === "edit"
						? { postRegistrationMessage: null }
						: {}),
				submissionRequirements: {
					requireRepoUrl,
					requireDemoUrl,
					requirePitchDeckUrl,
				},
				submissionOpenHoursBefore: submissionOpenHoursBefore.trim()
					? Number(submissionOpenHoursBefore)
					: null,
				allowSubmissions,
			},
			pendingQrFile,
			pendingBannerFile,
		);
	};

	return (
		<Modal
			open={open}
			onClose={onClose}
			confirmOnClose
			hasUnsavedChanges={dirty}
			title={mode === "create" ? "Create Hackathon" : "Edit Hackathon"}
			footer={
				<div className="flex justify-end gap-2">
					<ModalCancelButton
						fallbackClose={onClose}
						label="Cancel"
						disabled={submitting}
					/>
					<Button loading={submitting} onClick={handleSubmit}>
						{submitting
							? "Saving…"
							: mode === "create"
								? "Create Hackathon"
								: "Save Changes"}
					</Button>
				</div>
			}
		>
			{error ? (
				<div className="mb-4">
					<ErrorBanner message={error.message} requestId={error.requestId} />
				</div>
			) : null}
			<div
				ref={formContainerRef}
				className="space-y-4"
				onChange={() => {
					setDirty(true);
				}}
			>
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<Input
						label="Title"
						value={title}
						onChange={(e) => {
							const nextTitle = e.target.value;
							setTitle(nextTitle);
							if (mode === "create" && !slugTouched) {
								setSlug(toHackathonSlug(nextTitle));
							}
							setDirty(true);
						}}
					/>
					<Input
						label="Page Link"
						placeholder="auto-generated-from-title"
						hint={`Public URL: /events/${slug.trim() || toHackathonSlug(title) || "your-slug"}`}
						value={slug}
						onChange={(e) => {
							setSlugTouched(true);
							setSlug(e.target.value.toLowerCase());
							setDirty(true);
						}}
					/>
				</div>
				<Input
					label="Eyebrow Text"
					placeholder="SCHOOL OF INSTRUMENTATION PRESENTS"
					value={eyebrowText}
					onChange={(e) => {
						setEyebrowText(e.target.value);
					}}
				/>
				<Textarea
					label="Description"
					value={description}
					onChange={(e) => {
						setDescription(e.target.value);
					}}
				/>
				<Input
					label="Venue"
					required
					placeholder="Building, room, or venue name"
					error={venueError}
					value={venue}
					onChange={(e) => {
						setVenue(e.target.value);
						if (venueError) setVenueError(undefined);
					}}
				/>
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<Input
						label="Starts At"
						type="datetime-local"
						value={startsAt}
						onChange={(e) => {
							setStartsAt(e.target.value);
						}}
					/>
					<Input
						label="Ends At"
						type="datetime-local"
						value={endsAt}
						onChange={(e) => {
							setEndsAt(e.target.value);
						}}
					/>
					<Input
						label="Registration Opens"
						required
						type="datetime-local"
						error={regOpensError}
						value={regOpens}
						onChange={(e) => {
							setRegOpens(e.target.value);
							if (regOpensError) setRegOpensError(undefined);
						}}
					/>
					<Input
						label="Registration Closes"
						type="datetime-local"
						value={regCloses}
						onChange={(e) => {
							setRegCloses(e.target.value);
						}}
					/>
					<Input
						label="Submission Deadline"
						type="datetime-local"
						value={subDeadline}
						onChange={(e) => {
							setSubDeadline(e.target.value);
						}}
					/>
					{isDraftOrCreate ? (
						<>
							<Input
								label="Min Team Size"
								type="number"
								value={minSize}
								onChange={(e) => {
									setMinSize(e.target.value);
								}}
							/>
							<Input
								label="Max Team Size"
								type="number"
								value={maxSize}
								onChange={(e) => {
									setMaxSize(e.target.value);
								}}
							/>
						</>
					) : null}
					<div className="sm:col-span-2">
						<EligibilityFields
							eligibility={eligibility}
							onEligibilityChange={(val) => {
								setEligibility(val);
								setEligibilityErrors({});
							}}
							eligibilityLabel={eligibilityLabel}
							onEligibilityLabelChange={setEligibilityLabel}
							eligibilityNote={eligibilityNote}
							onEligibilityNoteChange={setEligibilityNote}
							allowedColleges={allowedColleges}
							onAllowedCollegesChange={(val) => {
								setAllowedColleges(val);
								setEligibilityErrors((prev) => ({
									...prev,
									allowedColleges: undefined,
								}));
							}}
							allowedDepartments={allowedDepartments}
							onAllowedDepartmentsChange={(val) => {
								setAllowedDepartments(val);
								setEligibilityErrors((prev) => ({
									...prev,
									allowedDepartments: undefined,
								}));
							}}
							errors={eligibilityErrors}
						/>
					</div>
				</div>

				<HackathonFormCollections
					isDraftOrCreate={isDraftOrCreate}
					rubric={rubric}
					setRubric={setRubric}
					tracksRaw={tracksRaw}
					setTracksRaw={setTracksRaw}
					schedule={schedule}
					setSchedule={setSchedule}
					problems={problems}
					setProblems={setProblems}
					startsAtIso={
						startsAt ? fromLocalDateTimeInput(startsAt) : initial?.startsAt
					}
					releaseMode={releaseMode}
					setReleaseMode={setReleaseMode}
					releaseAtInput={releaseAtInput}
					setReleaseAtInput={setReleaseAtInput}
					faqs={faqs}
					setFaqs={setFaqs}
					prizes={prizes}
					setPrizes={setPrizes}
					rulesUrl={rulesUrl}
					setRulesUrl={setRulesUrl}
					requireRepoUrl={requireRepoUrl}
					setRequireRepoUrl={setRequireRepoUrl}
					requireDemoUrl={requireDemoUrl}
					setRequireDemoUrl={setRequireDemoUrl}
					requirePitchDeckUrl={requirePitchDeckUrl}
					setRequirePitchDeckUrl={setRequirePitchDeckUrl}
					submissionOpenHoursBefore={submissionOpenHoursBefore}
					setSubmissionOpenHoursBefore={setSubmissionOpenHoursBefore}
					allowSubmissions={allowSubmissions}
					setAllowSubmissions={setAllowSubmissions}
					contactName={contactName}
					setContactName={setContactName}
					contactEmail={contactEmail}
					setContactEmail={setContactEmail}
					contactPhone={contactPhone}
					setContactPhone={setContactPhone}
					contactSocial={contactSocial}
					setContactSocial={setContactSocial}
					postRegistrationMessage={postRegistrationMessage}
					setPostRegistrationMessage={setPostRegistrationMessage}
				/>

				<EventBannerUploader<HackathonDto>
					eventId={mode === "edit" ? initial?.id : undefined}
					currentBanner={liveBanner}
					eventTitle={title || "Hackathon cover"}
					uploadPathPrefix="/hackathons"
					label="Cover Image"
					emptyHint="No cover image uploaded."
					removeModalTitle="Remove Cover Image?"
					removeModalBody="The cover image will be removed from this hackathon."
					pendingFile={pendingBannerFile}
					onPendingFileChange={(file) => {
						setPendingBannerFile(file);
						setDirty(true);
					}}
					onUpdated={(updated) => {
						setLiveBanner(updated.banner);
						onBannerUpdated?.();
					}}
				/>

				<PaymentConfigPanel
					value={paymentConfig}
					onChange={(next) => {
						setPaymentConfig(next);
						setDirty(true);
					}}
					eventId={mode === "edit" ? initial?.id : undefined}
					uploadPathPrefix="/hackathons"
					currentQrUrl={liveQrUrl}
					pendingQrFile={pendingQrFile}
					onPendingQrFileChange={(file) => {
						setPendingQrFile(file);
						setDirty(true);
					}}
					onQrUpdated={(updated) => {
						setLiveQrUrl(updated.paymentQrUrl);
						onQrUpdated?.();
					}}
				/>
			</div>
		</Modal>
	);
}
