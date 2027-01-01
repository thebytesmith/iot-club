import { useEffect, useId, useMemo, useState, type ChangeEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
	getEligibilityRequirements,
	hasSpecificEligibility,
	isCollegeAllowed,
	isDepartmentAllowed,
	normalizeIndianMobilePhone,
	participateInEventSchema,
	UPI_REFERENCE_ERROR,
	UPI_REFERENCE_REGEX,
	type EventDto,
	type EventRegistrationDto,
	type UserPublicDto,
} from "@iot-club/shared";
import type { z } from "zod";
import { ImagePlus, Loader2 } from "lucide-react";
import { apiRequest, setAccessToken } from "../../lib/api-client";
import { scrollToFirstFormError } from "../../lib/form-errors";
import { useAuth } from "../../lib/auth-store";
import { useToast } from "../../components/ui/toast-context";
import {
	EligibilityBanner,
	EligibilityConfirmBox,
} from "../../components/ui/EligibilityConfirmBox";
import { validateClientImageFile } from "../../components/media/media-utils";
import { CustomRegistrationFieldsInput } from "../events/components/CustomRegistrationFieldsInput";
import {
	buildCleanCustomAnswersPayload,
	validateCustomAnswersClient,
} from "../events/components/event-extended-state";

interface ParticipateResponse {
	registration: EventRegistrationDto;
	accessToken?: string;
	user?: UserPublicDto;
}

type PublicParticipateValues = z.input<typeof participateInEventSchema>;

export function PublicEventRegistrationForm({
	event,
	slug,
	eligibilityConfirmed: controlledConfirmed,
	onEligibilityConfirmedChange,
}: {
	event: EventDto;
	slug: string | undefined;
	eligibilityConfirmed?: boolean;
	onEligibilityConfirmedChange?: (checked: boolean) => void;
}) {
	const { user, setUser } = useAuth();
	const queryClient = useQueryClient();
	const { showErrorToast } = useToast();
	const screenshotInputId = useId();
	const eligibilityConfirmId = useId();

	const allowedColleges = useMemo(
		() => event.allowedColleges ?? [],
		[event.allowedColleges],
	);
	const allowedDepartments = useMemo(
		() => event.allowedDepartments ?? [],
		[event.allowedDepartments],
	);
	const req = useMemo(
		() =>
			getEligibilityRequirements(
				event.eligibility,
				allowedColleges,
				allowedDepartments,
			),
		[event.eligibility, allowedColleges, allowedDepartments],
	);
	const needsEligibilityConfirm = hasSpecificEligibility(event);

	const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
	const [screenshotPreview, setScreenshotPreview] = useState<string | null>(
		null,
	);
	const [screenshotError, setScreenshotError] = useState<string | null>(null);
	const [localConfirmed, setLocalConfirmed] = useState(false);
	const [eligibilityError, setEligibilityError] = useState<string | undefined>(
		undefined,
	);
	const [customAnswers, setCustomAnswers] = useState<
		Record<string, string | boolean>
	>({});
	const [customErrors, setCustomErrors] = useState<Record<string, string>>({});

	const eligibilityConfirmed = controlledConfirmed ?? localConfirmed;
	const setEligibilityConfirmed = (checked: boolean) => {
		setLocalConfirmed(checked);
		onEligibilityConfirmedChange?.(checked);
		if (checked) {
			setEligibilityError(undefined);
		}
	};

	const defaultDepartment =
		allowedDepartments.length === 1
			? allowedDepartments[0]
			: user?.department &&
				  (allowedDepartments.length === 0 ||
						isDepartmentAllowed(user.department, allowedDepartments))
				? user.department
				: "";

	const defaultCollege =
		allowedColleges.length === 1 ? allowedColleges[0] : "";

	const form = useForm<PublicParticipateValues>({
		resolver: zodResolver(participateInEventSchema),
		defaultValues: {
			fullName: "",
			email: "",
			password: "",
			phone: "",
			enrollmentNumber: user?.enrollmentNumber ?? "",
			college: defaultCollege,
			department: defaultDepartment,
			organization: defaultDepartment,
			branch: "",
			year: user?.yearOfStudy,
			utrNumber: "",
			nonRefundableAccepted: false,
		},
	});

	useEffect(() => {
		if (allowedColleges.length === 1) {
			form.setValue("college", allowedColleges[0]);
		}
		if (allowedDepartments.length === 1) {
			form.setValue("department", allowedDepartments[0]);
			form.setValue("organization", allowedDepartments[0]);
		}
	}, [allowedColleges, allowedDepartments, form]);

	const nonRefundableAccepted = Boolean(form.watch("nonRefundableAccepted"));

	useEffect(() => {
		if (!screenshotFile) {
			setScreenshotPreview(null);
			return undefined;
		}
		const url = URL.createObjectURL(screenshotFile);
		setScreenshotPreview(url);
		return () => {
			URL.revokeObjectURL(url);
		};
	}, [screenshotFile]);

	const registerMutation = useMutation({
		mutationFn: async (values: PublicParticipateValues) => {
			const trimmedName = values.fullName?.trim() ?? "";
			const trimmedEmail = values.email?.trim() ?? "";
			const rawPassword = values.password ?? "";
			const trimmedPhone = normalizeIndianMobilePhone(values.phone?.trim() ?? "");
			const trimmedEnrollment = values.enrollmentNumber?.trim().toUpperCase() ?? "";
			const trimmedCollege =
				allowedColleges.length === 1
					? allowedColleges[0]
					: (values.college?.trim() ?? "");
			const trimmedDepartment =
				allowedDepartments.length === 1
					? allowedDepartments[0]
					: (values.department?.trim() || values.organization?.trim() || "");
			const trimmedBranch = values.branch?.trim() ?? "";
			const parsedYear =
				typeof values.year === "number"
					? values.year
					: typeof values.year === "string" && values.year.trim() !== ""
						? Number(values.year)
						: undefined;
			const trimmedUtr = values.utrNumber?.trim() ?? "";

			const res = await apiRequest<ParticipateResponse>(
				`/events/${event.id}/participate`,
				{
					method: "POST",
					body: {
						...(!user
							? {
									fullName: trimmedName,
									email: trimmedEmail,
									password: rawPassword,
								}
							: {}),
						...(trimmedPhone ? { phone: trimmedPhone } : {}),
						...(trimmedEnrollment ? { enrollmentNumber: trimmedEnrollment } : {}),
						...(trimmedCollege ? { college: trimmedCollege } : {}),
						...(trimmedDepartment
							? {
									department: trimmedDepartment,
									organization: trimmedDepartment,
								}
							: {}),
						...(trimmedBranch ? { branch: trimmedBranch } : {}),
						...(parsedYear != null && !Number.isNaN(parsedYear)
							? { year: parsedYear }
							: {}),
						...(needsEligibilityConfirm ? { eligibilityConfirmed: true } : {}),
						...(Object.keys(customAnswers).length > 0
							? {
									customAnswers: buildCleanCustomAnswersPayload(
										event.registrationFields,
										customAnswers,
									),
								}
							: {}),
						...(event.requiresPayment
							? {
									utrNumber: trimmedUtr,
									nonRefundableAccepted: true,
								}
							: {}),
					},
				},
			);

			if (res.data.accessToken && res.data.user) {
				setAccessToken(res.data.accessToken);
				setUser(res.data.user);
			}

			if (event.requiresPayment && screenshotFile) {
				const formData = new FormData();
				formData.append("screenshot", screenshotFile);
				await apiRequest<EventRegistrationDto>(
					`/events/${event.id}/registrations/${res.data.registration.id}/payment-screenshot`,
					{
						method: "POST",
						body: formData,
						isFormData: true,
					},
				);
			}

			return res.data;
		},
		onSuccess: () => {
			setScreenshotError(null);
			setScreenshotFile(null);
			setEligibilityConfirmed(false);
			setEligibilityError(undefined);
			form.reset({
				fullName: "",
				email: "",
				password: "",
				phone: "",
				enrollmentNumber: user?.enrollmentNumber ?? "",
				college: allowedColleges.length === 1 ? allowedColleges[0] : "",
				department: allowedDepartments.length === 1 ? allowedDepartments[0] : "",
				organization: allowedDepartments.length === 1 ? allowedDepartments[0] : "",
				branch: "",
				year: user?.yearOfStudy,
				utrNumber: "",
				nonRefundableAccepted: false,
			});
			setCustomAnswers({});
			setCustomErrors({});
			void queryClient.invalidateQueries({ queryKey: ["public-event", slug] });
			void queryClient.invalidateQueries({ queryKey: ["registrations", "me"] });
		},
		onError: (err) => {
			showErrorToast(err, "Failed to submit registration.");
		},
	});

	const handleScreenshotSelect = (e: ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		const fileError = validateClientImageFile(file);
		if (fileError) {
			setScreenshotError(fileError);
			return;
		}
		setScreenshotError(null);
		setScreenshotFile(file);
	};

	const applyManualChecks = (values: PublicParticipateValues): boolean => {
		let hasManualError = false;

		if (!user) {
			if ((values.fullName?.trim() ?? "").length < 2) {
				form.setError("fullName", {
					type: "manual",
					message: "Please enter your full name (at least 2 chars).",
				});
				hasManualError = true;
			}
			if (!(values.email?.trim() ?? "")) {
				form.setError("email", {
					type: "manual",
					message: "Please enter your email address.",
				});
				hasManualError = true;
			}
			if ((values.password ?? "").length < 10) {
				form.setError("password", {
					type: "manual",
					message:
						"Please create a password (minimum 10 characters) for your account.",
				});
				hasManualError = true;
			}
		}

		if (!/^\d{10}$/.test(normalizeIndianMobilePhone(values.phone?.trim() ?? ""))) {
			form.setError("phone", {
				type: "manual",
				message: "Please enter a valid 10-digit mobile number.",
			});
			hasManualError = true;
		}

		if (
			req.enrollmentNumberRequired &&
			(values.enrollmentNumber?.trim() ?? "").length < 3
		) {
			form.setError("enrollmentNumber", {
				type: "manual",
				message: "Enrollment Number is required for this event.",
			});
			hasManualError = true;
		}

		const collegeValue =
			allowedColleges.length === 1
				? allowedColleges[0]
				: (values.college?.trim() ?? "");
		if (
			(req.collegeRequired && !collegeValue) ||
			(allowedColleges.length > 0 &&
				collegeValue &&
				!isCollegeAllowed(collegeValue, allowedColleges))
		) {
			form.setError("college", {
				type: "manual",
				message:
					allowedColleges.length > 0
						? `College must be ${allowedColleges.join("; ")}.`
						: "College is required.",
			});
			hasManualError = true;
		}

		const deptValue =
			allowedDepartments.length === 1
				? allowedDepartments[0]
				: (values.department?.trim() || values.organization?.trim() || "");
		if (
			(req.departmentRequired && !deptValue) ||
			(allowedDepartments.length > 0 &&
				deptValue &&
				!isDepartmentAllowed(deptValue, allowedDepartments))
		) {
			form.setError("department", {
				type: "manual",
				message:
					allowedDepartments.length > 0
						? `Department must be ${allowedDepartments.join("; ")}.`
						: "Department is required.",
			});
			hasManualError = true;
		}

		if (req.branchRequired && !(values.branch?.trim() ?? "")) {
			form.setError("branch", {
				type: "manual",
				message: "Branch is required.",
			});
			hasManualError = true;
		}

		const yearNum =
			typeof values.year === "number"
				? values.year
				: typeof values.year === "string" && values.year.trim() !== ""
					? Number(values.year)
					: NaN;
		if (
			req.yearRequired &&
			(Number.isNaN(yearNum) || yearNum < 1 || yearNum > 6)
		) {
			form.setError("year", {
				type: "manual",
				message: "Year (1-6) is required.",
			});
			hasManualError = true;
		}

		if (needsEligibilityConfirm && !eligibilityConfirmed) {
			setEligibilityError("Please tick the confirmation box before registering.");
			hasManualError = true;
		} else {
			setEligibilityError(undefined);
		}

		if (event.requiresPayment) {
			if (!values.nonRefundableAccepted) {
				form.setError("nonRefundableAccepted", {
					type: "manual",
					message:
						"You must acknowledge that paid registrations are non-refundable and cannot be cancelled.",
				});
				hasManualError = true;
			}
			const trimmedUtr = values.utrNumber?.trim() ?? "";
			if (!UPI_REFERENCE_REGEX.test(trimmedUtr)) {
				form.setError("utrNumber", {
					type: "manual",
					message: UPI_REFERENCE_ERROR,
				});
				hasManualError = true;
			}
			if (!screenshotFile) {
				setScreenshotError(
					"Please attach your payment screenshot (JPEG, PNG, or WebP).",
				);
				hasManualError = true;
			} else {
				setScreenshotError(null);
			}
		}

		const nextCustomErrors = validateCustomAnswersClient(
			event.registrationFields,
			customAnswers,
		);
		if (Object.keys(nextCustomErrors).length > 0) {
			setCustomErrors(nextCustomErrors);
			hasManualError = true;
		} else {
			setCustomErrors({});
		}

		return hasManualError;
	};

	const handleValidatedSubmit = (values: PublicParticipateValues) => {
		if (applyManualChecks(values)) {
			requestAnimationFrame(() => {
				scrollToFirstFormError(form.formState.errors);
			});
			return;
		}

		registerMutation.mutate(values);
	};

	return (
		<form
			onSubmit={form.handleSubmit(handleValidatedSubmit, (errors) => {
				applyManualChecks(form.getValues());
				requestAnimationFrame(() => {
					scrollToFirstFormError(errors);
				});
			})}
			className="space-y-3"
			noValidate
		>
			{needsEligibilityConfirm ? <EligibilityBanner item={event} /> : null}
			{!user ? (
				<>
					<div className="brutal-field">
						<label htmlFor="ev-reg-name" className="brutal-field__label">
							Full Name
						</label>
						<input
							id="ev-reg-name"
							type="text"
							required
							className="brutal-input"
							aria-invalid={form.formState.errors.fullName ? "true" : undefined}
							aria-describedby={
								form.formState.errors.fullName ? "ev-reg-name-err" : undefined
							}
							{...form.register("fullName")}
						/>
						{form.formState.errors.fullName?.message ? (
							<p
								id="ev-reg-name-err"
								role="alert"
								className="text-xs text-danger-text"
							>
								{form.formState.errors.fullName.message}
							</p>
						) : null}
					</div>
					<div className="brutal-field">
						<label htmlFor="ev-reg-email" className="brutal-field__label">
							Email
						</label>
						<input
							id="ev-reg-email"
							type="email"
							required
							className="brutal-input"
							aria-invalid={form.formState.errors.email ? "true" : undefined}
							aria-describedby={
								form.formState.errors.email ? "ev-reg-email-err" : undefined
							}
							{...form.register("email")}
						/>
						{form.formState.errors.email?.message ? (
							<p
								id="ev-reg-email-err"
								role="alert"
								className="text-xs text-danger-text"
							>
								{form.formState.errors.email.message}
							</p>
						) : null}
					</div>
					<div className="brutal-field">
						<label htmlFor="ev-reg-pass" className="brutal-field__label">
							Create Password (min 10 chars)
						</label>
						<input
							id="ev-reg-pass"
							type="password"
							required
							className="brutal-input"
							aria-invalid={form.formState.errors.password ? "true" : undefined}
							aria-describedby={
								form.formState.errors.password ? "ev-reg-pass-err" : undefined
							}
							{...form.register("password")}
						/>
						{form.formState.errors.password?.message ? (
							<p
								id="ev-reg-pass-err"
								role="alert"
								className="text-xs text-danger-text"
							>
								{form.formState.errors.password.message}
							</p>
						) : null}
					</div>
				</>
			) : null}

			<div className="brutal-field">
				<label htmlFor="ev-reg-phone" className="brutal-field__label">
					10-Digit Mobile *
				</label>
				<input
					id="ev-reg-phone"
					type="tel"
					placeholder="9876543210"
					className="brutal-input"
					aria-invalid={form.formState.errors.phone ? "true" : undefined}
					aria-describedby={
						form.formState.errors.phone ? "ev-reg-phone-err" : undefined
					}
					{...form.register("phone")}
				/>
				{form.formState.errors.phone?.message ? (
					<p
						id="ev-reg-phone-err"
						role="alert"
						className="text-xs text-danger-text"
					>
						{form.formState.errors.phone.message}
					</p>
				) : null}
			</div>

			<div className="brutal-field">
				<label htmlFor="ev-reg-enroll" className="brutal-field__label">
					Enrollment Number {req.enrollmentNumberRequired ? "*" : "(optional)"}
				</label>
				<input
					id="ev-reg-enroll"
					type="text"
					placeholder="e.g. 23BTCSE001"
					className="brutal-input"
					aria-invalid={
						form.formState.errors.enrollmentNumber ? "true" : undefined
					}
					{...form.register("enrollmentNumber")}
				/>
				{form.formState.errors.enrollmentNumber?.message ? (
					<p role="alert" className="text-xs text-danger-text">
						{form.formState.errors.enrollmentNumber.message}
					</p>
				) : null}
			</div>

			<div className="brutal-field">
				<label htmlFor="ev-reg-college" className="brutal-field__label">
					College {req.collegeRequired || allowedColleges.length > 0 ? "*" : "(optional)"}
				</label>
				{allowedColleges.length === 1 ? (
					<>
						<input
							id="ev-reg-college"
							type="text"
							readOnly
							className="brutal-input bg-subtle text-ink-secondary"
							value={allowedColleges[0]}
						/>
						<p className="text-xs text-ink-secondary">
							Auto-filled and locked for this event
						</p>
					</>
				) : allowedColleges.length > 1 ? (
					<select
						id="ev-reg-college"
						className="brutal-select"
						aria-invalid={form.formState.errors.college ? "true" : undefined}
						{...form.register("college")}
					>
						<option value="">Select college...</option>
						{allowedColleges.map((col) => (
							<option key={col} value={col}>
								{col}
							</option>
						))}
					</select>
				) : (
					<input
						id="ev-reg-college"
						type="text"
						placeholder="College / Institute"
						className="brutal-input"
						aria-invalid={form.formState.errors.college ? "true" : undefined}
						{...form.register("college")}
					/>
				)}
				{form.formState.errors.college?.message ? (
					<p role="alert" className="text-xs text-danger-text">
						{form.formState.errors.college.message}
					</p>
				) : null}
			</div>

			<div className="brutal-field">
				<label htmlFor="ev-reg-dept" className="brutal-field__label">
					Department{" "}
					{req.departmentRequired || allowedDepartments.length > 0
						? "*"
						: "(optional)"}
				</label>
				{allowedDepartments.length === 1 ? (
					<>
						<input
							id="ev-reg-dept"
							type="text"
							readOnly
							className="brutal-input bg-subtle text-ink-secondary"
							value={allowedDepartments[0]}
						/>
						<p className="text-xs text-ink-secondary">
							Auto-filled and locked for this event
						</p>
					</>
				) : allowedDepartments.length > 1 ? (
					<select
						id="ev-reg-dept"
						className="brutal-select"
						aria-invalid={
							form.formState.errors.department ? "true" : undefined
						}
						aria-describedby={
							form.formState.errors.department ? "ev-reg-dept-err" : undefined
						}
						{...form.register("department")}
					>
						<option value="">Select department...</option>
						{allowedDepartments.map((dept) => (
							<option key={dept} value={dept}>
								{dept}
							</option>
						))}
					</select>
				) : (
					<input
						id="ev-reg-dept"
						type="text"
						placeholder="e.g. School of Instrumentation (SOI)"
						className="brutal-input"
						aria-invalid={
							form.formState.errors.department ? "true" : undefined
						}
						aria-describedby={
							form.formState.errors.department ? "ev-reg-dept-err" : undefined
						}
						{...form.register("department")}
					/>
				)}
				{form.formState.errors.department?.message ? (
					<p
						id="ev-reg-dept-err"
						role="alert"
						className="text-xs text-danger-text"
					>
						{form.formState.errors.department.message}
					</p>
				) : null}
			</div>

			<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
				<div className="brutal-field">
					<label htmlFor="ev-reg-branch" className="brutal-field__label">
						Branch {req.branchRequired ? "*" : "(optional)"}
					</label>
					<input
						id="ev-reg-branch"
						type="text"
						placeholder="e.g. CSE / ECE / IoT"
						className="brutal-input"
						aria-invalid={form.formState.errors.branch ? "true" : undefined}
						{...form.register("branch")}
					/>
					{form.formState.errors.branch?.message ? (
						<p role="alert" className="text-xs text-danger-text">
							{form.formState.errors.branch.message}
						</p>
					) : null}
				</div>
				<div className="brutal-field">
					<label htmlFor="ev-reg-year" className="brutal-field__label">
						Year {req.yearRequired ? "*" : "(optional)"}
					</label>
					<input
						id="ev-reg-year"
						type="number"
						min={1}
						max={6}
						placeholder="1-6"
						className="brutal-input"
						aria-invalid={form.formState.errors.year ? "true" : undefined}
						{...form.register("year")}
					/>
					{form.formState.errors.year?.message ? (
						<p role="alert" className="text-xs text-danger-text">
							{form.formState.errors.year.message}
						</p>
					) : null}
				</div>
			</div>

			<CustomRegistrationFieldsInput
				fields={event.registrationFields}
				values={customAnswers}
				errors={customErrors}
				theme="portal"
				onChange={(key, value) => {
					setCustomAnswers((prev) => ({ ...prev, [key]: value }));
					setCustomErrors((prev) => {
						if (!prev[key]) return prev;
						return Object.fromEntries(
							Object.entries(prev).filter(([k]) => k !== key),
						);
					});
				}}
			/>

			{event.requiresPayment ? (
				<>
					<div className="brutal-field">
						<label htmlFor="ev-reg-utr" className="brutal-field__label">
							UPI Transaction ID *
						</label>
						<input
							id="ev-reg-utr"
							type="text"
							required
							maxLength={12}
							placeholder="Enter 12-digit UPI Transaction ID"
							className="brutal-input font-mono tabular-nums"
							aria-invalid={
								form.formState.errors.utrNumber ? "true" : undefined
							}
							aria-describedby={
								form.formState.errors.utrNumber ? "ev-reg-utr-err" : undefined
							}
							{...form.register("utrNumber")}
						/>
						{form.formState.errors.utrNumber?.message ? (
							<p
								id="ev-reg-utr-err"
								role="alert"
								className="text-xs text-danger-text"
							>
								{form.formState.errors.utrNumber.message}
							</p>
						) : null}
					</div>

					<div className="space-y-2">
						<label
							htmlFor={screenshotInputId}
							className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-hover"
						>
							<ImagePlus className="h-4 w-4" aria-hidden="true" />
							<span>
								{screenshotFile
									? "Change Payment Screenshot"
									: "Attach Payment Screenshot"}
							</span>
						</label>
						<input
							id={screenshotInputId}
							type="file"
							accept="image/jpeg,image/png,image/webp"
							onChange={handleScreenshotSelect}
							aria-invalid={screenshotError ? "true" : undefined}
							className="sr-only"
						/>
						{screenshotError ? (
							<p role="alert" className="text-xs text-danger-text">
								{screenshotError}
							</p>
						) : null}
						{screenshotPreview ? (
							<img
								src={screenshotPreview}
								alt="Selected payment screenshot preview"
								className="max-h-40 w-full rounded-md border border-line bg-surface object-contain"
							/>
						) : null}
					</div>

					<div className="space-y-1.5 rounded-md border border-warning-border bg-warning-bg p-3 text-xs text-warning-text">
						<p className="font-medium">
							Non-refundable: Paid registrations cannot be cancelled and fees
							are non-refundable.
						</p>
						<label className="flex cursor-pointer items-start gap-2 pt-1 text-ink-primary">
							<input
								type="checkbox"
								className="mt-0.5 h-4 w-4 shrink-0"
								aria-invalid={
									form.formState.errors.nonRefundableAccepted
										? "true"
										: undefined
								}
								{...form.register("nonRefundableAccepted")}
							/>
							<span>
								I acknowledge that this registration cannot be cancelled and is
								non-refundable. *
							</span>
						</label>
						{form.formState.errors.nonRefundableAccepted?.message ? (
							<p role="alert" className="text-xs text-danger-text">
								{form.formState.errors.nonRefundableAccepted.message}
							</p>
						) : null}
					</div>
				</>
			) : null}

			{needsEligibilityConfirm ? (
				<EligibilityConfirmBox
					id={eligibilityConfirmId}
					item={event}
					checked={eligibilityConfirmed}
					onChange={setEligibilityConfirmed}
					disabled={registerMutation.isPending}
					error={eligibilityError}
				/>
			) : null}

			<button
				type="submit"
				disabled={
					registerMutation.isPending ||
					(needsEligibilityConfirm && !eligibilityConfirmed) ||
					(event.requiresPayment && !nonRefundableAccepted)
				}
				className="brutal-btn w-full justify-center"
			>
				{registerMutation.isPending ? (
					<>
						<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
						Submitting...
					</>
				) : event.requiresPayment ? (
					"Submit Registration & Payment"
				) : (
					"Register for Event"
				)}
			</button>
		</form>
	);
}
