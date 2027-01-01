import { useState, type KeyboardEvent } from "react";
import { Plus, X } from "lucide-react";
import {
	CANONICAL_ELIGIBILITY_TIERS,
	normalizeEligibilityScope,
	parseAllowedDefaultsInput,
	type EligibilityTier,
} from "@iot-club/shared";
import { Button, Input, Select, Textarea } from "./Primitives";

const TIER_LABELS: Record<string, string> = {
	open: "Open to All",
	college_only: "College Students Only",
	department_only: "Department Only",
	members_only: "Club Members Only",
};

function DefaultsChipInput({
	label,
	placeholder,
	hint,
	values,
	onChange,
	error,
}: {
	label: string;
	placeholder: string;
	hint: string;
	values: string[];
	onChange: (next: string[]) => void;
	error?: string | undefined;
}) {
	const [draft, setDraft] = useState("");

	const commitDraft = (raw: string) => {
		const parsed = parseAllowedDefaultsInput(raw);
		if (parsed.length === 0) return;
		const next = Array.from(new Set([...values, ...parsed]));
		onChange(next);
		setDraft("");
	};

	const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Enter" || e.key === ";") {
			e.preventDefault();
			commitDraft(draft);
		}
	};

	return (
		<div className="space-y-1.5">
			<div className="flex items-end gap-2">
				<div className="flex-1">
					<Input
						label={label}
						placeholder={placeholder}
						error={error}
						value={draft}
						onChange={(e) => {
							setDraft(e.target.value);
						}}
						onKeyDown={handleKeyDown}
						onBlur={() => {
							if (draft.trim()) {
								commitDraft(draft);
							}
						}}
					/>
				</div>
				<Button
					type="button"
					size="sm"
					variant="secondary"
					disabled={!draft.trim()}
					onClick={() => {
						commitDraft(draft);
					}}
				>
					<Plus className="h-3.5 w-3.5" aria-hidden="true" />
					Add
				</Button>
			</div>
			{values.length > 0 ? (
				<div className="flex flex-wrap gap-1.5">
					{values.map((item) => (
						<span
							key={item}
							className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-0.5 text-xs text-ink-primary"
						>
							<span>{item}</span>
							<button
								type="button"
								aria-label={`Remove ${item}`}
								onClick={() => {
									onChange(values.filter((v) => v !== item));
								}}
								className="rounded p-0.5 text-ink-muted hover:text-ink-primary"
							>
								<X className="h-3 w-3" aria-hidden="true" />
							</button>
						</span>
					))}
				</div>
			) : null}
			<p className="text-xs text-ink-muted">{hint}</p>
		</div>
	);
}

export interface EligibilityFieldsProps {
	eligibility: EligibilityTier;
	onEligibilityChange: (value: EligibilityTier) => void;
	eligibilityLabel: string;
	onEligibilityLabelChange: (value: string) => void;
	eligibilityNote: string;
	onEligibilityNoteChange: (value: string) => void;
	allowedColleges: string[];
	onAllowedCollegesChange: (value: string[]) => void;
	allowedDepartments: string[];
	onAllowedDepartmentsChange: (value: string[]) => void;
	errors?: {
		eligibility?: string | undefined;
		eligibilityLabel?: string | undefined;
		eligibilityNote?: string | undefined;
		allowedColleges?: string | undefined;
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
	allowedColleges,
	onAllowedCollegesChange,
	allowedDepartments,
	onAllowedDepartmentsChange,
	errors,
}: EligibilityFieldsProps) {
	const scope = normalizeEligibilityScope(eligibility);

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

			<div className="space-y-3 rounded-md border border-line bg-surface/60 p-3">
				<p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
					Defaults
				</p>
				<DefaultsChipInput
					label={
						scope === "department_only" || scope === "college_only"
							? "Allowed Colleges *"
							: "Allowed Colleges (Optional)"
					}
					placeholder="Type a college name (e.g. DAVV) and press Enter"
					hint={
						scope === "department_only" || scope === "college_only"
							? "Required. Enter 1 college to auto-fill and lock the field, or 2+ for a dropdown. Commas inside a name are preserved."
							: "Optional. Leave blank for free text, enter 1 to auto-fill and lock, or 2+ for a dropdown."
					}
					values={allowedColleges}
					onChange={onAllowedCollegesChange}
					error={errors?.allowedColleges}
				/>
				<DefaultsChipInput
					label={
						scope === "department_only"
							? "Allowed Departments *"
							: "Allowed Departments (Optional)"
					}
					placeholder="Type a department name (e.g. School of Instrumentation (SOI)) and press Enter"
					hint={
						scope === "department_only"
							? "Required for Department Only. Enter 1 department to auto-fill and lock, or 2+ for a dropdown. Commas inside a name are preserved."
							: "Optional. Leave blank for free text, enter 1 to auto-fill and lock, or 2+ for a dropdown."
					}
					values={allowedDepartments}
					onChange={onAllowedDepartmentsChange}
					error={errors?.allowedDepartments}
				/>
			</div>
		</div>
	);
}
