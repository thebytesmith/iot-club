import type { Dispatch, SetStateAction } from "react";
import {
	REGISTRATION_FIELD_TYPES,
	type EventType,
	type RegistrationFieldType,
} from "@iot-club/shared";
import { Plus, Trash2 } from "lucide-react";
import {
	Button,
	Input,
	Select,
	Textarea,
} from "../../../components/ui/Primitives";
import type { EventExtendedFormState } from "./event-extended-state";
import { EventExtendedCompetitionSection } from "./EventExtendedCompetitionSection";
import { EventExtendedLogisticsSection } from "./EventExtendedLogisticsSection";

export function EventExtendedFormSections({
	eventId,
	eventType,
	certificateAvailable,
	state,
	setState,
}: {
	eventId?: string;
	eventType: EventType;
	certificateAvailable: boolean;
	state: EventExtendedFormState;
	setState: Dispatch<SetStateAction<EventExtendedFormState>>;
}) {
	const isWorkshopType =
		eventType === "workshop" ||
		eventType === "session" ||
		eventType === "seminar";
	const isCompetitionType = eventType === "competition";

	return (
		<div className="space-y-3">
			<EventExtendedLogisticsSection state={state} setState={setState} />

			<details className="rounded-md border border-line bg-subtle p-3">
				<summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-ink-secondary">
					Custom Registration Questions ({state.registrationFields.length})
				</summary>
				<div className="mt-3 space-y-2">
					<Button
						type="button"
						size="sm"
						variant="secondary"
						onClick={() => {
							setState((p) => ({
								...p,
								registrationFields: [
									...p.registrationFields,
									{
										key: `field_${p.registrationFields.length + 1}`,
										label: "",
										type: "text",
										required: false,
										options: [],
									},
								],
							}));
						}}
					>
						<Plus className="h-3.5 w-3.5" aria-hidden="true" />
						Add Question
					</Button>
					{state.registrationFields.map((field, idx) => (
						<div
							key={`regfield-${idx}`}
							className="space-y-2 rounded border border-line bg-surface p-2"
						>
							<div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
								<Input
									label="Key (e.g. github_url)"
									value={field.key}
									onChange={(e) => {
										setState((p) => ({
											...p,
											registrationFields: p.registrationFields.map((f, i) =>
												i === idx ? { ...f, key: e.target.value } : f,
											),
										}));
									}}
								/>
								<Input
									label="Label"
									value={field.label}
									onChange={(e) => {
										setState((p) => ({
											...p,
											registrationFields: p.registrationFields.map((f, i) =>
												i === idx ? { ...f, label: e.target.value } : f,
											),
										}));
									}}
								/>
								<Select
									label="Type"
									value={field.type}
									onChange={(e) => {
										const nextType = e.target.value as RegistrationFieldType;
										setState((p) => ({
											...p,
											registrationFields: p.registrationFields.map((f, i) =>
												i === idx
													? {
															key: f.key,
															label: f.label,
															required: f.required,
															type: nextType,
															...(nextType === "select"
																? { options: f.options ?? ["Option 1"] }
																: {}),
														}
													: f,
											),
										}));
									}}
								>
									{REGISTRATION_FIELD_TYPES.map((t) => (
										<option key={t} value={t}>
											{t}
										</option>
									))}
								</Select>
							</div>
							{field.type === "select" ? (
								<Input
									label="Options (comma-separated)"
									value={(field.options ?? []).join(", ")}
									onChange={(e) => {
										const opts = e.target.value
											.split(",")
											.map((o) => o.trim())
											.filter(Boolean);
										setState((p) => ({
											...p,
											registrationFields: p.registrationFields.map((f, i) =>
												i === idx ? { ...f, options: opts } : f,
											),
										}));
									}}
								/>
							) : null}
							<div className="flex items-center justify-between gap-2">
								<label className="flex min-h-11 items-center gap-2 text-xs text-ink-primary">
									<input
										type="checkbox"
										checked={field.required}
										onChange={(e) => {
											setState((p) => ({
												...p,
												registrationFields: p.registrationFields.map((f, i) =>
													i === idx ? { ...f, required: e.target.checked } : f,
												),
											}));
										}}
									/>
									Required
								</label>
								<Button
									type="button"
									size="sm"
									variant="danger"
									onClick={() => {
										setState((p) => ({
											...p,
											registrationFields: p.registrationFields.filter(
												(_, i) => i !== idx,
											),
										}));
									}}
								>
									<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
									Remove
								</Button>
							</div>
						</div>
					))}
				</div>
			</details>

			{isWorkshopType ? (
				<details className="rounded-md border border-line bg-subtle p-3">
					<summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-ink-secondary">
						Workshop &amp; Session Extras
					</summary>
					<div className="mt-3 space-y-3">
						<Textarea
							label="Hardware Provided by Club"
							rows={2}
							placeholder="ESP32-S3 devkits, breadboards, jumper wires"
							value={state.hardwareProvided}
							onChange={(e) => {
								setState((p) => ({ ...p, hardwareProvided: e.target.value }));
							}}
						/>
						{certificateAvailable ? (
							<Textarea
								label="Certificate Criteria"
								rows={2}
								placeholder="Complete all lab exercises and attend at least 80% of sessions"
								value={state.certificateCriteria}
								onChange={(e) => {
									setState((p) => ({
										...p,
										certificateCriteria: e.target.value,
									}));
								}}
							/>
						) : null}
					</div>
				</details>
			) : null}

			{isCompetitionType ? (
				<EventExtendedCompetitionSection
					eventId={eventId}
					state={state}
					setState={setState}
				/>
			) : null}
		</div>
	);
}
