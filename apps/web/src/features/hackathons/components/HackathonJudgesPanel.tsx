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
	Textarea,
} from "../../../components/ui/Primitives";

export function HackathonAssignJudgeCard({
	tracks,
	judgeUserId,
	setJudgeUserId,
	assignedTracksRaw,
	setAssignedTracksRaw,
	assigning,
	onAssign,
}: {
	tracks: string[];
	judgeUserId: string;
	setJudgeUserId: (v: string) => void;
	assignedTracksRaw: string;
	setAssignedTracksRaw: (v: string) => void;
	assigning: boolean;
	onAssign: () => void;
}) {
	const [selectedJudge, setSelectedJudge] = useState<MemberPickerOption | null>(
		null,
	);

	useEffect(() => {
		if (!judgeUserId) {
			setSelectedJudge(null);
		}
	}, [judgeUserId]);

	return (
		<Card className="flex flex-col gap-3 sm:flex-row sm:items-end">
			<div className="flex-1">
				<MemberSearchPicker
					mode="single"
					source="directory"
					allowedRoles={["member", "core"]}
					label="Assign Judge"
					selected={selectedJudge ? [selectedJudge] : []}
					onChange={(next) => {
						const picked = next[0] ?? null;
						setSelectedJudge(picked);
						setJudgeUserId(picked?.id ?? "");
					}}
				/>
			</div>
			<div className="flex-1">
				<Input
					label="Assigned Tracks (comma-separated"
					placeholder={
						tracks.length > 0 ? tracks.join(", ") : "Leave blank for all tracks"
					}
					value={assignedTracksRaw}
					onChange={(e) => {
						setAssignedTracksRaw(e.target.value);
					}}
				/>
			</div>
			<Button disabled={!judgeUserId} loading={assigning} onClick={onAssign}>
				Assign Judge
			</Button>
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
