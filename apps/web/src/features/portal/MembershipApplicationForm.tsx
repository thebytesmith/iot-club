import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Loader2 } from "lucide-react";
import {
	createMembershipApplicationSchema,
	type HomePageConfigDto,
	type MembershipApplicationDto,
} from "@iot-club/shared";
import type { z } from "zod";
import userIcon from "../../assets/portal/user_icon.webp";
import {
	apiRequest,
	toApiErrorState,
	type ApiErrorState,
} from "../../lib/api-client";
import { scrollToFirstFormError } from "../../lib/form-errors";
import { MembershipWorkflowCard } from "./MembershipWorkflowCard";

type ApplicationFormValues = z.input<typeof createMembershipApplicationSchema>;

const CUSTOM_FOCUS_OPTION = "__custom__";

const YEAR_OPTIONS = [
	{ value: 1, label: "1st Year" },
	{ value: 2, label: "2nd Year" },
	{ value: 3, label: "3rd Year" },
	{ value: 4, label: "4th Year" },
	{ value: 5, label: "5th Year" },
] as const;

export function MembershipApplicationView({
	joinSection,
}: {
	joinSection: HomePageConfigDto["joinSection"];
}) {
	const categories = joinSection.interestCategories;
	const firstCategory = categories[0];
	const [submittedApp, setSubmittedApp] =
		useState<MembershipApplicationDto | null>(null);
	const [serverError, setServerError] = useState<ApiErrorState | null>(null);
	const [useCustomFocus, setUseCustomFocus] = useState(false);

	const form = useForm<ApplicationFormValues>({
		resolver: zodResolver(createMembershipApplicationSchema),
		defaultValues: {
			fullName: "",
			email: "",
			enrollmentNumber: "",
			department: "",
			yearOfStudy: 1,
			interestCategory: firstCategory?.name ?? "Tech",
			interestSubCategory:
				firstCategory?.subCategories[0] ??
				"Embedded Systems & Microcontrollers",
			statement: "",
			agreedToGuidelines: false as unknown as true,
		},
	});

	const selectedCategory = form.watch("interestCategory");
	const currentCategoryObj =
		categories.find((c) => c.name === selectedCategory) ?? firstCategory;
	const subCategories = useMemo(
		() => currentCategoryObj?.subCategories ?? [],
		[currentCategoryObj],
	);

	useEffect(() => {
		if (
			!useCustomFocus &&
			currentCategoryObj &&
			!subCategories.includes(form.getValues("interestSubCategory"))
		) {
			form.setValue(
				"interestSubCategory",
				currentCategoryObj.subCategories[0] ?? "",
			);
		}
	}, [currentCategoryObj, form, subCategories, useCustomFocus]);

	const applyMutation = useMutation({
		mutationFn: (values: ApplicationFormValues) =>
			apiRequest<MembershipApplicationDto>("/membership/applications", {
				method: "POST",
				body: values,
			}),
		onSuccess: (res) => {
			setServerError(null);
			setSubmittedApp(res.data);
			setUseCustomFocus(false);
			form.reset({
				fullName: "",
				email: "",
				enrollmentNumber: "",
				department: "",
				yearOfStudy: 1,
				interestCategory: firstCategory?.name ?? "Tech",
				interestSubCategory:
					firstCategory?.subCategories[0] ??
					"Embedded Systems & Microcontrollers",
				statement: "",
				agreedToGuidelines: false as unknown as true,
			});
		},
		onError: (err) => {
			setSubmittedApp(null);
			setServerError(
				toApiErrorState(
					err,
					"Failed to submit membership application. Please try again.",
				),
			);
		},
	});

	return (
		<div className="portal-join-page-grid">
			<MembershipWorkflowCard joinSection={joinSection} />

			<div className="apply-card portal-join-card-form">
				<div className="apply-card__pill">
					<span className="apply-card__pill-text">CLUB APPLICATION</span>
				</div>

				<h2 id="apply-box-heading" className="apply-card__heading">
					Membership Form
				</h2>

				<form
					className="apply-card__form"
					aria-labelledby="apply-box-heading"
					onSubmit={form.handleSubmit((values) => {
						setServerError(null);
						setSubmittedApp(null);
						applyMutation.mutate(values);
					}, scrollToFirstFormError)}
					noValidate
				>
					<div className="apply-field">
						<label htmlFor="apply-name" className="apply-field__label">
							FULL NAME <span aria-hidden="true">*</span>
						</label>
						<div className="apply-field__input-wrap apply-field__input-wrap--with-icon">
							<img
								src={userIcon}
								alt=""
								className="apply-field__icon"
								aria-hidden="true"
								draggable={false}
							/>
							<input
								id="apply-name"
								type="text"
								className="apply-field__input"
								placeholder="Your Full Name"
								autoComplete="name"
								aria-invalid={form.formState.errors.fullName ? "true" : "false"}
								aria-describedby={
									form.formState.errors.fullName
										? "apply-name-error"
										: undefined
								}
								{...form.register("fullName")}
							/>
						</div>
						{form.formState.errors.fullName ? (
							<p
								id="apply-name-error"
								className="apply-field__error"
								role="alert"
							>
								{form.formState.errors.fullName.message}
							</p>
						) : null}
					</div>

					<div className="apply-field">
						<label htmlFor="apply-email" className="apply-field__label">
							EMAIL ADDRESS <span aria-hidden="true">*</span>
						</label>
						<div className="apply-field__input-wrap">
							<input
								id="apply-email"
								type="email"
								className="apply-field__input"
								placeholder="you@example.com"
								autoComplete="email"
								aria-invalid={form.formState.errors.email ? "true" : "false"}
								aria-describedby={
									form.formState.errors.email
										? "apply-email-error"
										: "apply-email-hint"
								}
								{...form.register("email")}
							/>
						</div>
						<span id="apply-email-hint" className="apply-field__hint">
							Once an admin approves your application, your email will be ready
							for account setup.
						</span>
						{form.formState.errors.email ? (
							<p
								id="apply-email-error"
								className="apply-field__error"
								role="alert"
							>
								{form.formState.errors.email.message}
							</p>
						) : null}
					</div>

					<div className="apply-card__row-2">
						<div className="apply-field">
							<label htmlFor="apply-enrollment" className="apply-field__label">
								ENROLLMENT NO. <span aria-hidden="true">*</span>
							</label>
							<div className="apply-field__input-wrap">
								<input
									id="apply-enrollment"
									type="text"
									className="apply-field__input"
									placeholder="DE2502030"
									aria-invalid={
										form.formState.errors.enrollmentNumber ? "true" : "false"
									}
									aria-describedby={
										form.formState.errors.enrollmentNumber
											? "apply-enrollment-error"
											: "apply-enrollment-hint"
									}
									{...form.register("enrollmentNumber")}
								/>
							</div>
							<span id="apply-enrollment-hint" className="apply-field__hint">
								Format: DE2502030
							</span>
							{form.formState.errors.enrollmentNumber ? (
								<p
									id="apply-enrollment-error"
									className="apply-field__error"
									role="alert"
								>
									{form.formState.errors.enrollmentNumber.message}
								</p>
							) : null}
						</div>

						<div className="apply-field">
							<label htmlFor="apply-year" className="apply-field__label">
								YEAR OF STUDY <span aria-hidden="true">*</span>
							</label>
							<div className="apply-field__select-wrap">
								<select
									id="apply-year"
									className="apply-field__select"
									aria-invalid={
										form.formState.errors.yearOfStudy ? "true" : "false"
									}
									aria-describedby={
										form.formState.errors.yearOfStudy
											? "apply-year-error"
											: "apply-year-hint"
									}
									{...form.register("yearOfStudy", {
										valueAsNumber: true,
									})}
								>
									{YEAR_OPTIONS.map((yr) => (
										<option key={yr.value} value={yr.value}>
											{yr.label}
										</option>
									))}
								</select>
								<ChevronDown
									className="apply-field__chevron h-4 w-4"
									aria-hidden="true"
								/>
							</div>
							<span id="apply-year-hint" className="apply-field__hint">
								Auto-increments every July 1.
							</span>
							{form.formState.errors.yearOfStudy ? (
								<p
									id="apply-year-error"
									className="apply-field__error"
									role="alert"
								>
									{form.formState.errors.yearOfStudy.message}
								</p>
							) : null}
						</div>
					</div>

					<div className="apply-field">
						<label htmlFor="apply-dept" className="apply-field__label">
							DEPARTMENT / SCHOOL
						</label>
						<div className="apply-field__input-wrap">
							<input
								id="apply-dept"
								type="text"
								className="apply-field__input"
								placeholder="School of Instrumentation"
								{...form.register("department")}
							/>
						</div>
					</div>

					<div className="apply-card__row-2">
						<div className="apply-field">
							<label htmlFor="apply-category" className="apply-field__label">
								TRACK / TEAM <span aria-hidden="true">*</span>
							</label>
							<div className="apply-field__select-wrap">
								<select
									id="apply-category"
									className="apply-field__select"
									value={selectedCategory}
									onChange={(e) => {
										const nextTrack = e.target.value;
										form.setValue("interestCategory", nextTrack, {
											shouldValidate: true,
										});
										const matched = categories.find(
											(c) => c.name === nextTrack,
										);
										setUseCustomFocus(false);
										form.setValue(
											"interestSubCategory",
											matched?.subCategories[0] ?? "",
											{ shouldValidate: true },
										);
									}}
								>
									{categories.map((cat) => (
										<option key={cat.name} value={cat.name}>
											{cat.name}
										</option>
									))}
								</select>
								<ChevronDown
									className="apply-field__chevron h-4 w-4"
									aria-hidden="true"
								/>
							</div>
						</div>

						<div className="apply-field">
							<label htmlFor="apply-subcategory" className="apply-field__label">
								FOCUS AREA <span aria-hidden="true">*</span>
							</label>
							<div className="apply-field__select-wrap">
								<select
									id="apply-subcategory"
									className="apply-field__select"
									value={
										useCustomFocus
											? CUSTOM_FOCUS_OPTION
											: form.watch("interestSubCategory")
									}
									onChange={(e) => {
										const val = e.target.value;
										if (val === CUSTOM_FOCUS_OPTION) {
											setUseCustomFocus(true);
											form.setValue("interestSubCategory", "", {
												shouldValidate: true,
											});
										} else {
											setUseCustomFocus(false);
											form.setValue("interestSubCategory", val, {
												shouldValidate: true,
											});
										}
									}}
								>
									{subCategories.map((sub) => (
										<option key={sub} value={sub}>
											{sub}
										</option>
									))}
									<option value={CUSTOM_FOCUS_OPTION}>Other (Specify)</option>
								</select>
								<ChevronDown
									className="apply-field__chevron h-4 w-4"
									aria-hidden="true"
								/>
							</div>
						</div>
					</div>

					{useCustomFocus ? (
						<div className="apply-field">
							<label
								htmlFor="apply-custom-focus"
								className="apply-field__label"
							>
								CUSTOM FOCUS AREA <span aria-hidden="true">*</span>
							</label>
							<div className="apply-field__input-wrap">
								<input
									id="apply-custom-focus"
									type="text"
									className="apply-field__input"
									placeholder="Describe your focus area..."
									aria-invalid={
										form.formState.errors.interestSubCategory ? "true" : "false"
									}
									{...form.register("interestSubCategory")}
								/>
							</div>
							{form.formState.errors.interestSubCategory ? (
								<p className="apply-field__error" role="alert">
									{form.formState.errors.interestSubCategory.message}
								</p>
							) : null}
						</div>
					) : null}

					<div className="apply-field">
						<label htmlFor="apply-statement" className="apply-field__label">
							WHY YOU WANNA JOIN
						</label>
						<div className="apply-field__input-wrap">
							<textarea
								id="apply-statement"
								className="apply-field__textarea"
								placeholder="Tell us why you want to join the IoT Club..."
								{...form.register("statement")}
							/>
						</div>
					</div>

					<div className="apply-checkbox-row">
						<input
							id="apply-guidelines"
							type="checkbox"
							className="apply-checkbox"
							aria-invalid={
								form.formState.errors.agreedToGuidelines ? "true" : "false"
							}
							{...form.register("agreedToGuidelines")}
						/>
						<label htmlFor="apply-guidelines" className="apply-checkbox-label">
							I agree to follow lab safety &amp; shared equipment guidelines.
						</label>
					</div>
					{form.formState.errors.agreedToGuidelines ? (
						<p className="apply-field__error" role="alert">
							{form.formState.errors.agreedToGuidelines.message}
						</p>
					) : null}

					{serverError ? (
						<div
							className="apply-card__status apply-card__status--error"
							role="alert"
						>
							<span>{serverError.message}</span>
							{serverError.requestId ? (
								<span>Request ID: {serverError.requestId}</span>
							) : null}
						</div>
					) : null}

					{submittedApp ? (
						<div
							className="apply-card__status"
							role="status"
							aria-live="polite"
						>
							<p>
								<strong>Application submitted.</strong> Your email{" "}
								<code>{submittedApp.email}</code> is pending admin review.
							</p>
							<p>
								Once approved, you will receive an email and can register at{" "}
								<Link to="/register">/register</Link>.
							</p>
						</div>
					) : null}

					<button
						type="submit"
						className="apply-card__submit"
						disabled={applyMutation.isPending}
					>
						<span className="apply-card__submit-label">
							{applyMutation.isPending ? (
								<>
									<Loader2
										className="h-4 w-4 animate-spin"
										aria-hidden="true"
									/>
									<span>SUBMITTING...</span>
								</>
							) : (
								<span>SUBMIT APPLICATION</span>
							)}
						</span>
					</button>
				</form>
			</div>
		</div>
	);
}
