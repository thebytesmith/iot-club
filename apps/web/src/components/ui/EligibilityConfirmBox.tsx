import {
	getEligibilityDisplayLabel,
	type EligibilityDisplayItem,
} from "@iot-club/shared";

function getEligibilityConfirmCopy(
	allowedColleges?: string[] | null,
	allowedDepartments?: string[] | null,
): string {
	if (allowedColleges && allowedColleges.length === 1 && allowedDepartments && allowedDepartments.length === 1) {
		return `I confirm everyone registering is from ${allowedDepartments[0]}, ${allowedColleges[0]}.`;
	}
	if (allowedDepartments && allowedDepartments.length === 1) {
		return `I confirm everyone registering is from ${allowedDepartments[0]}.`;
	}
	if (allowedColleges && allowedColleges.length === 1) {
		return `I confirm everyone registering is from ${allowedColleges[0]}.`;
	}
	return "I confirm everyone registering is eligible to join.";
}

export function EligibilityBanner({
	item,
}: {
	item: EligibilityDisplayItem;
}) {
	const label = getEligibilityDisplayLabel(item);
	const note = item.eligibilityNote?.trim();

	return (
		<div className="space-y-1.5 rounded-md border border-line bg-subtle p-3 text-xs text-ink-primary">
			<div className="flex flex-wrap items-center gap-2">
				<span className="brutal-pill brutal-pill--yellow">{label}</span>
			</div>
			{note ? (
				<p className="whitespace-pre-line text-ink-secondary">{note}</p>
			) : null}
		</div>
	);
}

export function EligibilityConfirmBox({
	item,
	checked,
	onChange,
	disabled = false,
	error,
	id,
}: {
	item: EligibilityDisplayItem;
	checked: boolean;
	onChange: (checked: boolean) => void;
	disabled?: boolean;
	error?: string | undefined;
	id?: string;
}) {
	const label = getEligibilityDisplayLabel(item);
	const note = item.eligibilityNote?.trim();
	const confirmText = getEligibilityConfirmCopy(
		item.allowedColleges,
		item.allowedDepartments,
	);

	return (
		<div className="space-y-2 rounded-md border border-line bg-subtle p-3 text-xs text-ink-primary">
			<div className="flex flex-wrap items-center gap-2">
				<span className="brutal-pill brutal-pill--yellow">{label}</span>
			</div>
			{note ? (
				<p className="whitespace-pre-line text-ink-secondary">{note}</p>
			) : null}
			<label
				htmlFor={id}
				className="flex cursor-pointer items-start gap-2.5 pt-1 text-ink-primary"
			>
				<input
					id={id}
					type="checkbox"
					checked={checked}
					disabled={disabled}
					onChange={(e) => {
						onChange(e.target.checked);
					}}
					aria-invalid={error ? "true" : undefined}
					className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
				/>
				<span>{confirmText} *</span>
			</label>
			{error ? (
				<p role="alert" className="text-xs text-danger-text">
					{error}
				</p>
			) : null}
		</div>
	);
}
