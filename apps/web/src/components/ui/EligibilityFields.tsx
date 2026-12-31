import {
	CANONICAL_ELIGIBILITY_TIERS,
	type EligibilityTier,
} from "@iot-club/shared";
import { Input, Select, Textarea } from "./Primitives";

const TIER_LABELS: Record<string, string> = {
	open: "Open to All",
	college_only: "College Students Only",
	department_only: "Department Only",
	members_only: "Club Members Only",
};

export interface EligibilityFieldsProps {
	eligibility: EligibilityTier;
	onEligibilityChange: (value: EligibilityTier) => void;
	eligibilityLabel: string;
	onEligibilityLabelChange: (value: string) => void;
	eligibilityNote: string;
	onEligibilityNoteChange: (value: string) => void;
	allowedDepartmentsText: string;
	onAllowedDepartmentsTextChange: (value: string) => void;
	errors?: {
		eligibility?: string | undefined;
		eligibilityLabel?: string | undefined;
		eligibilityNote?: string | undefined;
		allowedDepartments?: string | undefined;
	};
}

export function EligibilityFields({
	eligibility,
	onEligibilityChange,
	eligibilityLabel,
	onEligibilityLabelChange,
	eligibilityNote,
	onEligibilityNoteChange,
	allowedDepartmentsText,
	onAllowedDepartmentsTextChange,
	errors,
}: EligibilityFieldsProps) {
	return (
		<div className="space-y-3 rounded-lg border border-line bg-subtle p-3">
			<p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
				Who Can Join
			</p>
			<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
				<Select
					label="Who Can Join"
					value={eligibility}
					error={errors?.eligibility}
					onChange={(e) => {
						onEligibilityChange(e.target.value as EligibilityTier);
					}}
				>
					{eligibility === "college" ? (
						<option value="college">
							College Students Only (Legacy Enrollment)
						</option>
					) : null}
					{CANONICAL_ELIGIBILITY_TIERS.map((tier) => (
						<option key={tier} value={tier}>
							{TIER_LABELS[tier]}
						</option>
					))}
				</Select>

				<Input
					label="Custom Badge Text (Optional)"
					placeholder="e.g. SOI Students Only"
					maxLength={60}
					hint="Replaces the default badge label on event cards and pages."
					error={errors?.eligibilityLabel}
					value={eligibilityLabel}
					onChange={(e) => {
						onEligibilityLabelChange(e.target.value);
					}}
				/>
			</div>

			<Textarea
				label="Short Note for Students (Optional)"
				placeholder="e.g. Open to School of Instrumentation students only."
				maxLength={240}
				rows={2}
				error={errors?.eligibilityNote}
				value={eligibilityNote}
				onChange={(e) => {
					onEligibilityNoteChange(e.target.value);
				}}
			/>

			<Input
				label={
					eligibility === "department_only"
						? "Allowed Departments *"
						: "Allowed Departments (Optional)"
				}
				placeholder="e.g. School of Instrumentation (SOI)"
				hint={
					eligibility === "department_only"
						? "Enter 1 department to auto-fill and lock the field, or separate multiple departments with commas for a dropdown. Avoid commas inside a single department name."
						: "Leave blank for any department. Enter 1 to auto-fill and lock, or separate multiple departments with commas for a dropdown (avoid commas inside a single name)."
				}
				error={errors?.allowedDepartments}
				value={allowedDepartmentsText}
				onChange={(e) => {
					onAllowedDepartmentsTextChange(e.target.value);
				}}
			/>
		</div>
	);
}
