import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import type { HackathonDto, HackathonSubmissionDto } from "@iot-club/shared";
import {
	MemberSearchPicker,
	type MemberPickerOption,
} from "../../../components/ui/MemberSearchPicker";
import {
	Button,
	Card,
	Input,
	Modal,
	StatusBadge,
	Textarea,
} from "../../../components/ui/Primitives";

export interface AssignedJudgeItem {
	userId: string;
	fullName: string;
	email: string;
	assignedTracks: string[];
}

export function HackathonAssignJudgeCard({
	tracks,
	judges = [],
	judgeUserId,
	setJudgeUserId,
	assignedTracksRaw,
	setAssignedTracksRaw,
	assigning,
	removingJudgeId,
	onAssign,
	onRemoveJudge,
}: {
	tracks: string[];
	judges?: AssignedJudgeItem[];
	judgeUserId: string;
	setJudgeUserId: (v: string) => void;
	assignedTracksRaw: string;
	setAssignedTracksRaw: (v: string) => void;
	assigning: boolean;
	removingJudgeId?: string | null;
	onAssign: () => void;
	onRemoveJudge?: (userId: string) => void;
}) {
	const [selectedJudge, setSelectedJudge] = useState<MemberPickerOption | null>(
		null,
	);

	useEffect(() => {
		if (!judgeUserId) {
			setSelectedJudge(null);
		}
	}, [judgeUserId]);

	const selectedTracks = assignedTracksRaw
		.split(",")
		.map((t) => t.trim())
		.filter(Boolean);

	const toggleTrack = (track: string) => {
		const next = selectedTracks.includes(track)
			? selectedTracks.filter((t) => t !== track)
			: [...selectedTracks, track];
		setAssignedTracksRaw(next.join(","));
	};

	return (
		<Card className="space-y-4">
			<div className="space-y-3">
				<div className="flex flex-col gap-3 sm:flex-row sm:items-end">
					<div className="flex-1">
						<MemberSearchPicker
							mode="single"
							source="directory"
							liveSearch
							allowedRoles={["member", "core"]}
							label="Assign Judge"
							placeholder="Search by name or email..."
							selected={selectedJudge ? [selectedJudge] : []}
							onChange={(next) => {
								const picked = next[0] ?? null;
								setSelectedJudge(picked);
								setJudgeUserId(picked?.id ?? "");
							}}
						/>
					</div>
					<Button
						disabled={!judgeUserId}
						loading={assigning}
						className="!h-10 !min-h-10 disabled:border-line disabled:bg-subtle disabled:text-ink-muted disabled:opacity-100 disabled:hover:bg-subtle"
						onClick={onAssign}
					>
						Assign Judge
					</Button>
				</div>

				<div className="space-y-1.5">
					<span className="block text-xs font-medium text-ink-secondary">
						Assigned Tracks
					</span>
					<div
						role="group"
						aria-label="Assigned tracks"
						className="flex flex-wrap gap-1.5"
					>
						<button
							type="button"
							aria-pressed={selectedTracks.length === 0}
							onClick={() => {
								setAssignedTracksRaw("");
							}}
							className={`min-h-8 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
								selectedTracks.length === 0
									? "border-accent bg-accent text-ink-inverse"
									: "border-line bg-subtle text-ink-secondary hover:text-ink-primary"
							}`}
						>
							All Tracks
						</button>
						{tracks.map((track) => {
							const active = selectedTracks.includes(track);
							return (
								<button
									key={track}
									type="button"
									aria-pressed={active}
									onClick={() => {
										toggleTrack(track);
									}}
									className={`min-h-8 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
										active
											? "border-accent bg-accent text-ink-inverse"
											: "border-line bg-subtle text-ink-secondary hover:text-ink-primary"
									}`}
								>
									{track}
								</button>
							);
						})}
					</div>
				</div>
			</div>

			{judges.length > 0 ? (
				<div className="space-y-2 pt-2">
					<p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
						Assigned Judges ({judges.length})
					</p>
					<div className="divide-y divide-line rounded-md border border-line bg-subtle">
						{judges.map((j) => (
							<div
								key={j.userId}
								className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
							>
								<div className="min-w-0">
									<p className="font-medium text-ink-primary">{j.fullName}</p>
									{j.email ? (
										<p className="text-ink-secondary">{j.email}</p>
									) : null}
								</div>
								<div className="flex flex-wrap items-center gap-1.5">
									{j.assignedTracks.length > 0 ? (
										j.assignedTracks.map((t) => (
											<StatusBadge key={t} tone="neutral">
												{t}
											</StatusBadge>
										))
									) : (
										<StatusBadge tone="neutral">All Tracks</StatusBadge>
									)}
									{onRemoveJudge ? (
										<Button
											size="sm"
											variant="secondary"
											loading={removingJudgeId === j.userId}
											onClick={() => {
												onRemoveJudge(j.userId);
											}}
										>
											Remove
										</Button>
									) : null}
								</div>
							</div>
						))}
					</div>
				</div>
			) : (
				<p className="text-xs text-ink-muted">No judges assigned yet.</p>
			)}
		</Card>
	);
}

export function HackathonEvaluateModal({
	evalTarget,
	rubric,
	evalScores,
	setEvalScores,
	evalFeedback,
	setEvalFeedback,
	evaluating,
	onClose,
	onSubmit,
}: {
	evalTarget: HackathonSubmissionDto | null;
	rubric: HackathonDto["rubric"];
	evalScores: Record<string, string>;
	setEvalScores: Dispatch<SetStateAction<Record<string, string>>>;
	evalFeedback: string;
	setEvalFeedback: (v: string) => void;
	evaluating: boolean;
	onClose: () => void;
	onSubmit: () => void;
}) {
	return (
		<Modal
			open={evalTarget !== null}
			onClose={onClose}
			confirmOnClose
			hasUnsavedChanges={Boolean(
				Object.values(evalScores).some((score) => score.trim()) ||
				evalFeedback.trim(),
			)}
			title={`Evaluate: ${evalTarget?.projectTitle ?? ""}`}
		>
			<div className="space-y-4">
				{rubric.map((crit) => (
					<Input
						key={crit.key}
						label={`${crit.label} (0–${crit.maxScore}, weight ${crit.weight})`}
						type="number"
						min={0}
						max={crit.maxScore}
						value={evalScores[crit.key] ?? ""}
						onChange={(e) => {
							setEvalScores((prev) => ({
								...prev,
								[crit.key]: e.target.value,
							}));
						}}
					/>
				))}
				<Textarea
					label="Judge Feedback"
					value={evalFeedback}
					onChange={(e) => {
						setEvalFeedback(e.target.value);
					}}
				/>
				<div className="flex justify-end gap-2">
					<Button variant="secondary" onClick={onClose}>
						Cancel
					</Button>
					<Button loading={evaluating} onClick={onSubmit}>
						Submit Final Score
					</Button>
				</div>
			</div>
		</Modal>
	);
}
