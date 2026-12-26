import type { Dispatch, SetStateAction } from "react";
import type {
	EventProblemStatementDto,
	HackathonScheduleSlotDto,
} from "@iot-club/shared";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input, Textarea } from "../../../components/ui/Primitives";
import type { RubricItem } from "./hackathon-form-types";

interface HackathonFormCollectionsProps {
	isDraftOrCreate: boolean;
	rubric: RubricItem[];
	setRubric: Dispatch<SetStateAction<RubricItem[]>>;
	tracksRaw: string;
	setTracksRaw: (v: string) => void;
	schedule: HackathonScheduleSlotDto[];
	setSchedule: Dispatch<SetStateAction<HackathonScheduleSlotDto[]>>;
	problems: EventProblemStatementDto[];
	setProblems: Dispatch<SetStateAction<EventProblemStatementDto[]>>;
	prizes: string;
	setPrizes: (v: string) => void;
	rulesUrl: string;
	setRulesUrl: (v: string) => void;
	requireRepoUrl: boolean;
	setRequireRepoUrl: (v: boolean) => void;
	requireDemoUrl: boolean;
	setRequireDemoUrl: (v: boolean) => void;
	requirePitchDeckUrl: boolean;
	setRequirePitchDeckUrl: (v: boolean) => void;
	contactName: string;
	setContactName: (v: string) => void;
	contactEmail: string;
	setContactEmail: (v: string) => void;
	contactPhone: string;
	setContactPhone: (v: string) => void;
	contactSocial: string;
	setContactSocial: (v: string) => void;
	postRegistrationMessage: string;
	setPostRegistrationMessage: (v: string) => void;
}

export function HackathonFormCollections({
	isDraftOrCreate,
	rubric,
	setRubric,
	tracksRaw,
	setTracksRaw,
	schedule,
	setSchedule,
	problems,
	setProblems,
	prizes,
	setPrizes,
	rulesUrl,
	setRulesUrl,
	requireRepoUrl,
	setRequireRepoUrl,
	requireDemoUrl,
	setRequireDemoUrl,
	requirePitchDeckUrl,
	setRequirePitchDeckUrl,
	contactName,
	setContactName,
	contactEmail,
	setContactEmail,
	contactPhone,
	setContactPhone,
	contactSocial,
	setContactSocial,
	postRegistrationMessage,
	setPostRegistrationMessage,
}: HackathonFormCollectionsProps) {
	return (
		<>
			{isDraftOrCreate ? (
				<div className="space-y-2 rounded-md border border-line bg-subtle p-3">
					<div className="flex items-center justify-between">
						<span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
							Judging Rubric
						</span>
						<Button
							type="button"
							variant="secondary"
							size="sm"
							onClick={() => {
								setRubric((prev) => [
									...prev,
									{
										key: `criterion_${prev.length + 1}`,
										label: "",
										maxScore: 10,
										weight: 1,
									},
								]);
							}}
						>
							<Plus className="h-3.5 w-3.5" aria-hidden="true" />
							Add Criterion
						</Button>
					</div>
					{rubric.map((item, idx) => (
						<div
							key={idx}
							className="grid grid-cols-1 gap-2 rounded border border-line bg-surface p-2 sm:grid-cols-4"
						>
							<Input
								label="Key"
								value={item.key}
								onChange={(e) => {
									const val = e.target.value;
									setRubric((prev) =>
										prev.map((r, i) => (i === idx ? { ...r, key: val } : r)),
									);
								}}
							/>
							<Input
								label="Label"
								value={item.label}
								onChange={(e) => {
									const val = e.target.value;
									setRubric((prev) =>
										prev.map((r, i) => (i === idx ? { ...r, label: val } : r)),
									);
								}}
							/>
							<Input
								label="Max Score"
								type="number"
								value={String(item.maxScore)}
								onChange={(e) => {
									const val = Number(e.target.value);
									setRubric((prev) =>
										prev.map((r, i) =>
											i === idx ? { ...r, maxScore: val } : r,
										),
									);
								}}
							/>
							<div className="flex items-end gap-1">
								<Input
									label="Weight"
									type="number"
									value={String(item.weight)}
									onChange={(e) => {
										const val = Number(e.target.value);
										setRubric((prev) =>
											prev.map((r, i) =>
												i === idx ? { ...r, weight: val } : r,
											),
										);
									}}
								/>
								{rubric.length > 1 ? (
									<Button
										type="button"
										variant="ghost"
										size="sm"
										aria-label="Remove criterion"
										onClick={() => {
											setRubric((prev) => prev.filter((_, i) => i !== idx));
										}}
									>
										<Trash2 className="h-4 w-4" aria-hidden="true" />
									</Button>
								) : null}
							</div>
						</div>
					))}
				</div>
			) : null}

			<Input
				label="Tracks (comma-separated"
				placeholder="Edge AI, LoRaWAN, Robotics"
				value={tracksRaw}
				onChange={(e) => {
					setTracksRaw(e.target.value);
				}}
			/>

			<div className="space-y-2 rounded-md border border-line bg-subtle p-3">
				<div className="flex items-center justify-between">
					<span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
						Schedule Slots
					</span>
					<Button
						type="button"
						variant="secondary"
						size="sm"
						onClick={() => {
							setSchedule((prev) => [
								...prev,
								{ time: "", title: "", detail: "" },
							]);
						}}
					>
						<Plus className="h-3.5 w-3.5" aria-hidden="true" />
						Add Slot
					</Button>
				</div>
				{schedule.map((slot, idx) => (
					<div
						key={idx}
						className="space-y-2 rounded border border-line bg-surface p-2"
					>
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
							<Input
								label="Time"
								placeholder="e.g., 09:00 AM"
								value={slot.time}
								onChange={(e) => {
									const val = e.target.value;
									setSchedule((prev) =>
										prev.map((s, i) => (i === idx ? { ...s, time: val } : s)),
									);
								}}
							/>
							<Input
								label="Title"
								placeholder="e.g., Opening & Briefing"
								value={slot.title}
								onChange={(e) => {
									const val = e.target.value;
									setSchedule((prev) =>
										prev.map((s, i) => (i === idx ? { ...s, title: val } : s)),
									);
								}}
							/>
						</div>
						<Textarea
							label="Detail"
							value={slot.detail}
							onChange={(e) => {
								const val = e.target.value;
								setSchedule((prev) =>
									prev.map((s, i) => (i === idx ? { ...s, detail: val } : s)),
								);
							}}
						/>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => {
								setSchedule((prev) => prev.filter((_, i) => i !== idx));
							}}
						>
							Remove Slot
						</Button>
					</div>
				))}
			</div>

			<div className="space-y-2 rounded-md border border-line bg-subtle p-3">
				<div className="flex items-center justify-between">
					<span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
						Problem Statements
					</span>
					<Button
						type="button"
						variant="secondary"
						size="sm"
						onClick={() => {
							setProblems((prev) => [
								...prev,
								{ track: "", title: "", description: "" },
							]);
						}}
					>
						<Plus className="h-3.5 w-3.5" aria-hidden="true" />
						Add Statement
					</Button>
				</div>
				{problems.map((prob, idx) => (
					<div
						key={idx}
						className="space-y-2 rounded border border-line bg-surface p-2"
					>
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
							<Input
								label="Track"
								value={prob.track}
								onChange={(e) => {
									const val = e.target.value;
									setProblems((prev) =>
										prev.map((p, i) => (i === idx ? { ...p, track: val } : p)),
									);
								}}
							/>
							<Input
								label="Title"
								value={prob.title}
								onChange={(e) => {
									const val = e.target.value;
									setProblems((prev) =>
										prev.map((p, i) => (i === idx ? { ...p, title: val } : p)),
									);
								}}
							/>
						</div>
						<Textarea
							label="Description"
							value={prob.description}
							onChange={(e) => {
								const val = e.target.value;
								setProblems((prev) =>
									prev.map((p, i) =>
										i === idx ? { ...p, description: val } : p,
									),
								);
							}}
						/>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => {
								setProblems((prev) => prev.filter((_, i) => i !== idx));
							}}
						>
							Remove Statement
						</Button>
					</div>
				))}
			</div>

			<Textarea
				label="Prizes Summary"
				placeholder="1st Place: INR 15,000 + Hardware Kit..."
				value={prizes}
				onChange={(e) => {
					setPrizes(e.target.value);
				}}
			/>
			<Input
				label="Rules URL (https://"
				placeholder="https://..."
				value={rulesUrl}
				onChange={(e) => {
					setRulesUrl(e.target.value);
				}}
			/>

			<div className="space-y-2 rounded-md border border-line bg-subtle p-3">
				<p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
					Submission Requirements
				</p>
				<div className="flex flex-wrap gap-4 text-sm text-ink-primary">
					<label className="inline-flex items-center gap-2">
						<input
							type="checkbox"
							checked={requireRepoUrl}
							onChange={(e) => {
								setRequireRepoUrl(e.target.checked);
							}}
						/>
						Require Repository URL
					</label>
					<label className="inline-flex items-center gap-2">
						<input
							type="checkbox"
							checked={requireDemoUrl}
							onChange={(e) => {
								setRequireDemoUrl(e.target.checked);
							}}
						/>
						Require Demo URL
					</label>
					<label className="inline-flex items-center gap-2">
						<input
							type="checkbox"
							checked={requirePitchDeckUrl}
							onChange={(e) => {
								setRequirePitchDeckUrl(e.target.checked);
							}}
						/>
						Require Pitch Deck URL
					</label>
				</div>
			</div>

			<div className="space-y-2 rounded-md border border-line bg-subtle p-3">
				<p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
					Organizer Contact
				</p>
				<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
					<Input
						label="Contact Name"
						value={contactName}
						onChange={(e) => {
							setContactName(e.target.value);
						}}
					/>
					<Input
						label="Contact Email"
						type="email"
						value={contactEmail}
						onChange={(e) => {
							setContactEmail(e.target.value);
						}}
					/>
					<Input
						label="Contact Phone"
						value={contactPhone}
						onChange={(e) => {
							setContactPhone(e.target.value);
						}}
					/>
					<Input
						label="Social Handle"
						value={contactSocial}
						onChange={(e) => {
							setContactSocial(e.target.value);
						}}
					/>
				</div>
			</div>

			<Textarea
				label="Post-Registration Note"
				placeholder="Message shown to confirmed/registered teams..."
				value={postRegistrationMessage}
				onChange={(e) => {
					setPostRegistrationMessage(e.target.value);
				}}
			/>
		</>
	);
}
