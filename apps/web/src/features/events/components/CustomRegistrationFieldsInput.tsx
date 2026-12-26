import type { EventRegistrationFieldDto } from "@iot-club/shared";
import { Input, Select } from "../../../components/ui/Primitives";

export function CustomRegistrationFieldsInput({
	fields,
	values,
	errors,
	onChange,
	theme = "dashboard",
}: {
	fields: EventRegistrationFieldDto[] | undefined;
	values: Record<string, string | boolean>;
	errors: Record<string, string>;
	onChange: (key: string, value: string | boolean) => void;
	theme?: "dashboard" | "portal";
}) {
	if (!fields || fields.length === 0) return null;

	return (
		<div className="space-y-3 rounded-md border border-line bg-subtle p-3">
			<p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
				Additional Registration Questions
			</p>
			{fields.map((field) => {
				const inputId = `custom-field-${field.key}`;
				const errorId = `${inputId}-error`;
				const errorMsg = errors[field.key];

				if (field.type === "checkbox") {
					const checked = Boolean(values[field.key]);
					return (
						<div key={field.key} className="space-y-1">
							<label
								htmlFor={inputId}
								className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink-primary"
							>
								<input
									id={inputId}
									type="checkbox"
									checked={checked}
									aria-invalid={Boolean(errorMsg)}
									aria-describedby={errorMsg ? errorId : undefined}
									onChange={(e) => {
										onChange(field.key, e.target.checked);
									}}
									className="h-4 w-4 shrink-0"
								/>
								<span>
									{field.label}
									{field.required ? " *" : ""}
								</span>
							</label>
							{errorMsg ? (
								<p
									id={errorId}
									role="alert"
									className="text-xs text-danger-text"
								>
									{errorMsg}
								</p>
							) : null}
						</div>
					);
				}

				if (field.type === "select") {
					const strVal =
						typeof values[field.key] === "string"
							? (values[field.key] as string)
							: "";
					if (theme === "portal") {
						return (
							<div key={field.key} className="brutal-field">
								<label htmlFor={inputId} className="brutal-field__label">
									{field.label}
									{field.required ? " *" : ""}
								</label>
								<select
									id={inputId}
									className="brutal-input min-h-11 text-base"
									value={strVal}
									aria-invalid={Boolean(errorMsg)}
									aria-describedby={errorMsg ? errorId : undefined}
									onChange={(e) => {
										onChange(field.key, e.target.value);
									}}
								>
									<option value="">Select an option</option>
									{(field.options ?? []).map((opt) => (
										<option key={opt} value={opt}>
											{opt}
										</option>
									))}
								</select>
								{errorMsg ? (
									<p
										id={errorId}
										role="alert"
										className="text-xs text-danger-text"
									>
										{errorMsg}
									</p>
								) : null}
							</div>
						);
					}

					return (
						<Select
							key={field.key}
							id={inputId}
							label={`${field.label}${field.required ? " *" : ""}`}
							value={strVal}
							error={errorMsg}
							onChange={(e) => {
								onChange(field.key, e.target.value);
							}}
						>
							<option value="">Select an option</option>
							{(field.options ?? []).map((opt) => (
								<option key={opt} value={opt}>
									{opt}
								</option>
							))}
						</Select>
					);
				}

				const strVal =
					typeof values[field.key] === "string"
						? (values[field.key] as string)
						: "";

				if (theme === "portal") {
					return (
						<div key={field.key} className="brutal-field">
							<label htmlFor={inputId} className="brutal-field__label">
								{field.label}
								{field.required ? " *" : ""}
							</label>
							<input
								id={inputId}
								type="text"
								className="brutal-input min-h-11 text-base"
								value={strVal}
								aria-invalid={Boolean(errorMsg)}
								aria-describedby={errorMsg ? errorId : undefined}
								onChange={(e) => {
									onChange(field.key, e.target.value);
								}}
							/>
							{errorMsg ? (
								<p
									id={errorId}
									role="alert"
									className="text-xs text-danger-text"
								>
									{errorMsg}
								</p>
							) : null}
						</div>
					);
				}

				return (
					<Input
						key={field.key}
						id={inputId}
						label={`${field.label}${field.required ? " *" : ""}`}
						value={strVal}
						error={errorMsg}
						onChange={(e) => {
							onChange(field.key, e.target.value);
						}}
					/>
				);
			})}
		</div>
	);
}
