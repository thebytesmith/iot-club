import {
	useState,
	type ChangeEvent,
	type Dispatch,
	type SetStateAction,
} from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import { apiRequest } from "../../../lib/api-client";
import { validateClientImageFile } from "../../../components/media/media-utils";
import { Button, Input, Textarea } from "../../../components/ui/Primitives";
import { useToast } from "../../../components/ui/toast-context";
import type { EventExtendedFormState } from "./event-extended-state";

export function EventExtendedCompetitionSection({
	eventId,
	state,
	setState,
}: {
	eventId: string | undefined;
	state: EventExtendedFormState;
	setState: Dispatch<SetStateAction<EventExtendedFormState>>;
}) {
	const { showErrorToast } = useToast();
	const [uploadingSponsorIdx, setUploadingSponsorIdx] = useState<number | null>(
		null,
	);

	const handleSponsorLogoSelect = async (
		idx: number,
		e: ChangeEvent<HTMLInputElement>,
	) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		const err = validateClientImageFile(file);
		if (err) {
			showErrorToast(new Error(err), err);
			return;
		}

		if (!eventId) {
			const previewUrl = URL.createObjectURL(file);
			setState((prev) => ({
				...prev,
				sponsors: prev.sponsors.map((s, i) =>
					i === idx ? { ...s, logoUrl: previewUrl, pendingLogoFile: file } : s,
				),
			}));
			return;
		}

		setUploadingSponsorIdx(idx);
		try {
			const formData = new FormData();
			formData.append("logo", file);
			const res = await apiRequest<{ url: string; publicId: string }>(
				`/events/${eventId}/sponsor-logo`,
				{
					method: "POST",
					body: formData,
					isFormData: true,
				},
			);
			setState((prev) => ({
				...prev,
				sponsors: prev.sponsors.map((s, i) =>
					i === idx
						? {
								...s,
								logoUrl: res.data.url,
								logoPublicId: res.data.publicId,
							}
						: s,
				),
			}));
		} catch (uploadErr) {
			showErrorToast(uploadErr, "Failed to upload sponsor logo.");
		} finally {
			setUploadingSponsorIdx(null);
		}
	};

	return (
		<details className="rounded-md border border-line bg-subtle p-3">
			<summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-ink-secondary">
				Hackathon &amp; Competition Extras
			</summary>
			<div className="mt-3 space-y-4">
				<div className="space-y-2 rounded border border-line bg-surface p-2">
					<p className="text-xs font-medium text-ink-secondary">
						Submission Requirements
					</p>
					<div className="flex flex-wrap gap-4">
						<label className="flex min-h-11 items-center gap-2 text-xs text-ink-primary">
							<input
								type="checkbox"
								checked={state.submissionRequirements.requireRepoUrl}
								onChange={(e) => {
									setState((p) => ({
										...p,
										submissionRequirements: {
											...p.submissionRequirements,
											requireRepoUrl: e.target.checked,
										},
									}));
								}}
							/>
							Require Repository URL
						</label>
						<label className="flex min-h-11 items-center gap-2 text-xs text-ink-primary">
							<input
								type="checkbox"
								checked={state.submissionRequirements.requireDemoUrl}
								onChange={(e) => {
									setState((p) => ({
										...p,
										submissionRequirements: {
											...p.submissionRequirements,
											requireDemoUrl: e.target.checked,
										},
									}));
								}}
							/>
							Require Demo URL
						</label>
						<label className="flex min-h-11 items-center gap-2 text-xs text-ink-primary">
							<input
								type="checkbox"
								checked={state.submissionRequirements.requirePitchDeckUrl}
								onChange={(e) => {
									setState((p) => ({
										...p,
										submissionRequirements: {
											...p.submissionRequirements,
											requirePitchDeckUrl: e.target.checked,
										},
									}));
								}}
							/>
							Require Pitch Deck URL
						</label>
					</div>
				</div>

				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2">
						<span className="text-xs font-medium text-ink-secondary">
							Mentors ({state.mentors.length})
						</span>
						<Button
							type="button"
							size="sm"
							variant="secondary"
							onClick={() => {
								setState((p) => ({
									...p,
									mentors: [...p.mentors, { name: "", role: "", org: "" }],
								}));
							}}
						>
							<Plus className="h-3.5 w-3.5" aria-hidden="true" />
							Add Mentor
						</Button>
					</div>
					{state.mentors.map((mentor, idx) => (
						<div
							key={`mentor-${idx}`}
							className="grid grid-cols-1 gap-2 rounded border border-line bg-surface p-2 sm:grid-cols-4"
						>
							<Input
								label="Name"
								value={mentor.name}
								onChange={(e) => {
									setState((p) => ({
										...p,
										mentors: p.mentors.map((m, i) =>
											i === idx ? { ...m, name: e.target.value } : m,
										),
									}));
								}}
							/>
							<Input
								label="Role"
								value={mentor.role ?? ""}
								onChange={(e) => {
									setState((p) => ({
										...p,
										mentors: p.mentors.map((m, i) =>
											i === idx ? { ...m, role: e.target.value } : m,
										),
									}));
								}}
							/>
							<Input
								label="Organization"
								value={mentor.org ?? ""}
								onChange={(e) => {
									setState((p) => ({
										...p,
										mentors: p.mentors.map((m, i) =>
											i === idx ? { ...m, org: e.target.value } : m,
										),
									}));
								}}
							/>
							<div className="flex items-end">
								<Button
									type="button"
									size="sm"
									variant="danger"
									aria-label="Remove mentor"
									onClick={() => {
										setState((p) => ({
											...p,
											mentors: p.mentors.filter((_, i) => i !== idx),
										}));
									}}
								>
									<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
								</Button>
							</div>
						</div>
					))}
				</div>

				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2">
						<span className="text-xs font-medium text-ink-secondary">
							Sponsors ({state.sponsors.length})
						</span>
						<Button
							type="button"
							size="sm"
							variant="secondary"
							onClick={() => {
								setState((p) => ({
									...p,
									sponsors: [
										...p.sponsors,
										{ name: "", logoUrl: "", websiteUrl: "" },
									],
								}));
							}}
						>
							<Plus className="h-3.5 w-3.5" aria-hidden="true" />
							Add Sponsor
						</Button>
					</div>
					{state.sponsors.map((sponsor, idx) => (
						<div
							key={`sponsor-${idx}`}
							className="space-y-2 rounded border border-line bg-surface p-2"
						>
							<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
								<Input
									label="Sponsor Name"
									value={sponsor.name}
									onChange={(e) => {
										setState((p) => ({
											...p,
											sponsors: p.sponsors.map((s, i) =>
												i === idx ? { ...s, name: e.target.value } : s,
											),
										}));
									}}
								/>
								<Input
									label="Website URL (opt)"
									type="url"
									value={sponsor.websiteUrl ?? ""}
									onChange={(e) => {
										setState((p) => ({
											...p,
											sponsors: p.sponsors.map((s, i) =>
												i === idx ? { ...s, websiteUrl: e.target.value } : s,
											),
										}));
									}}
								/>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-subtle px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-hover">
									<Upload className="h-3.5 w-3.5" aria-hidden="true" />
									<span>
										{uploadingSponsorIdx === idx
											? "Uploading..."
											: sponsor.logoUrl
												? "Replace Logo"
												: "Upload Logo"}
									</span>
									<input
										type="file"
										accept="image/jpeg,image/png,image/webp"
										className="sr-only"
										disabled={uploadingSponsorIdx === idx}
										onChange={(e) => {
											void handleSponsorLogoSelect(idx, e);
										}}
									/>
								</label>
								{sponsor.logoUrl ? (
									<img
										src={sponsor.logoUrl}
										alt={sponsor.name || "Sponsor logo"}
										className="h-10 w-auto rounded border border-line bg-surface object-contain p-1"
									/>
								) : null}
								<Button
									type="button"
									size="sm"
									variant="danger"
									onClick={() => {
										setState((p) => ({
											...p,
											sponsors: p.sponsors.filter((_, i) => i !== idx),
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

				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2">
						<span className="text-xs font-medium text-ink-secondary">
							Problem Statements ({state.problemStatements.length})
						</span>
						<Button
							type="button"
							size="sm"
							variant="secondary"
							onClick={() => {
								setState((p) => ({
									...p,
									problemStatements: [
										...p.problemStatements,
										{ track: "", title: "", description: "" },
									],
								}));
							}}
						>
							<Plus className="h-3.5 w-3.5" aria-hidden="true" />
							Add Statement
						</Button>
					</div>
					{state.problemStatements.map((stmt, idx) => (
						<div
							key={`stmt-${idx}`}
							className="space-y-2 rounded border border-line bg-surface p-2"
						>
							<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
								<Input
									label="Track"
									value={stmt.track}
									onChange={(e) => {
										setState((p) => ({
											...p,
											problemStatements: p.problemStatements.map((ps, i) =>
												i === idx ? { ...ps, track: e.target.value } : ps,
											),
										}));
									}}
								/>
								<Input
									label="Title"
									value={stmt.title}
									onChange={(e) => {
										setState((p) => ({
											...p,
											problemStatements: p.problemStatements.map((ps, i) =>
												i === idx ? { ...ps, title: e.target.value } : ps,
											),
										}));
									}}
								/>
							</div>
							<Textarea
								label="Description"
								rows={2}
								value={stmt.description}
								onChange={(e) => {
									setState((p) => ({
										...p,
										problemStatements: p.problemStatements.map((ps, i) =>
											i === idx ? { ...ps, description: e.target.value } : ps,
										),
									}));
								}}
							/>
							<Button
								type="button"
								size="sm"
								variant="danger"
								onClick={() => {
									setState((p) => ({
										...p,
										problemStatements: p.problemStatements.filter(
											(_, i) => i !== idx,
										),
									}));
								}}
							>
								<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
								Remove Statement
							</Button>
						</div>
					))}
				</div>
			</div>
		</details>
	);
}
