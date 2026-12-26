import { Link } from "react-router-dom";
import type { UseFormReturn } from "react-hook-form";
import type {
	participantRegisterSchema,
	registerSchema,
} from "@iot-club/shared";
import type { z } from "zod";
import { scrollToFirstFormError } from "../../lib/form-errors";
import {
	AuthField,
	AuthInput,
	AuthPasswordInput,
	AuthSubmitButton,
} from "./auth-ui";

type ParticipantRegisterValues = z.infer<typeof participantRegisterSchema>;
type RegisterInputValues = z.input<typeof registerSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

export function ParticipantRegisterPanel({
	hidden,
	form,
	onSubmit,
}: {
	hidden: boolean;
	form: UseFormReturn<ParticipantRegisterValues>;
	onSubmit: (values: ParticipantRegisterValues) => Promise<void>;
}) {
	return (
		<div
			id="auth-panel-participant"
			role="tabpanel"
			aria-labelledby="auth-tab-participant"
			hidden={hidden}
		>
			<form
				onSubmit={form.handleSubmit(onSubmit, scrollToFirstFormError)}
				className="portal-auth-card__form"
				noValidate
			>
				<AuthInput
					label="Full Name"
					autoComplete="name"
					error={form.formState.errors.fullName?.message}
					{...form.register("fullName")}
				/>
				<AuthInput
					label="Email Address"
					type="email"
					autoComplete="email"
					placeholder="you@example.com"
					error={form.formState.errors.email?.message}
					{...form.register("email")}
				/>
				<AuthPasswordInput
					label="Password"
					required
					autoComplete="new-password"
					hint="Minimum 10 characters"
					error={form.formState.errors.password?.message}
					{...form.register("password")}
				/>
				<div className="portal-auth-card__row-2">
					<AuthInput
						label="Phone"
						error={form.formState.errors.phone?.message}
						{...form.register("phone")}
					/>
					<AuthInput
						label="College / Department"
						error={form.formState.errors.department?.message}
						{...form.register("department")}
					/>
				</div>
				<AuthSubmitButton
					loading={form.formState.isSubmitting}
					label="CREATE PARTICIPANT ACCOUNT"
					loadingLabel="Creating account…"
				/>
			</form>
			<div className="portal-auth-card__footer">
				<span>
					Applying for full IoT Club membership?{" "}
					<Link to="/join" className="portal-auth-link">
						Apply for Membership
					</Link>
				</span>
			</div>
		</div>
	);
}

export function MemberRegisterPanel({
	hidden,
	yearSelectId,
	form,
	onSubmit,
}: {
	hidden: boolean;
	yearSelectId: string;
	form: UseFormReturn<RegisterInputValues, unknown, RegisterValues>;
	onSubmit: (values: RegisterValues) => Promise<void>;
}) {
	return (
		<div
			id="auth-panel-member"
			role="tabpanel"
			aria-labelledby="auth-tab-member"
			hidden={hidden}
		>
			<form
				onSubmit={form.handleSubmit(onSubmit, scrollToFirstFormError)}
				className="portal-auth-card__form"
				noValidate
			>
				<AuthInput
					label="Full Name (inherited from application if left blank)"
					autoComplete="name"
					error={form.formState.errors.fullName?.message}
					{...form.register("fullName")}
				/>
				<AuthInput
					label="Email Address"
					type="email"
					autoComplete="email"
					placeholder="you@example.com"
					error={form.formState.errors.email?.message}
					{...form.register("email")}
				/>
				<AuthPasswordInput
					label="Password"
					autoComplete="new-password"
					hint="Minimum 10 characters"
					error={form.formState.errors.password?.message}
					{...form.register("password")}
				/>
				<div className="portal-auth-card__row-2">
					<AuthInput
						label="Enrollment Number"
						required
						placeholder="DE2502030"
						error={form.formState.errors.enrollmentNumber?.message}
						{...form.register("enrollmentNumber")}
					/>
					<AuthField
						label="Year of Study"
						htmlFor={yearSelectId}
						required
						error={form.formState.errors.yearOfStudy?.message}
					>
						<select
							id={yearSelectId}
							required
							className="brutal-select"
							aria-invalid={
								form.formState.errors.yearOfStudy ? "true" : "false"
							}
							aria-describedby={
								form.formState.errors.yearOfStudy
									? `${yearSelectId}-error`
									: undefined
							}
							{...form.register("yearOfStudy", {
								setValueAs: (v: string) => (v === "" ? undefined : Number(v)),
							})}
						>
							<option value="">Select year of study</option>
							<option value="1">1st Year</option>
							<option value="2">2nd Year</option>
							<option value="3">3rd Year</option>
							<option value="4">4th Year</option>
							<option value="5">5th Year</option>
						</select>
					</AuthField>
				</div>
				<AuthInput
					label="Department"
					required
					error={form.formState.errors.department?.message}
					{...form.register("department")}
				/>
				<AuthSubmitButton
					loading={form.formState.isSubmitting}
					label="CREATE ACCOUNT"
					loadingLabel="Creating account…"
				/>
			</form>
			<div className="portal-auth-card__footer">
				<span>
					Not applied yet?{" "}
					<Link to="/join" className="portal-auth-link">
						Apply for Membership
					</Link>
				</span>
			</div>
		</div>
	);
}
