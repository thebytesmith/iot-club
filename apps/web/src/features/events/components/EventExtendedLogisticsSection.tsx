import type { Dispatch, SetStateAction } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input, Textarea } from "../../../components/ui/Primitives";
import type { EventExtendedFormState } from "./event-extended-state";

export function EventExtendedLogisticsSection({
	state,
	setState,
}: {
	state: EventExtendedFormState;
	setState: Dispatch<SetStateAction<EventExtendedFormState>>;
}) {
	return (
		<details className="rounded-md border border-line bg-subtle p-3">
			<summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-ink-secondary">
				Logistics, Contact, Agenda &amp; FAQs
			</summary>
			<div className="mt-3 space-y-3">
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<Input
						label="Contact Name"
						value={state.contactName}
						onChange={(e) => {
							setState((p) => ({ ...p, contactName: e.target.value }));
						}}
					/>
					<Input
						label="Contact Email"
						type="email"
						value={state.contactEmail}
						onChange={(e) => {
							setState((p) => ({ ...p, contactEmail: e.target.value }));
						}}
					/>
					<Input
						label="Contact Phone"
						value={state.contactPhone}
						onChange={(e) => {
							setState((p) => ({ ...p, contactPhone: e.target.value }));
						}}
					/>
					<Input
						label="Contact Social Handle"
						placeholder="@iotclub"
						value={state.contactSocialHandle}
						onChange={(e) => {
							setState((p) => ({
								...p,
								contactSocialHandle: e.target.value,
							}));
						}}
					/>
				</div>

				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<Input
						label="Community Group URL (Gated)"
						type="url"
						placeholder="https://chat.whatsapp.com/..."
						value={state.communityGroupUrl}
						onChange={(e) => {
							setState((p) => ({ ...p, communityGroupUrl: e.target.value }));
						}}
					/>
					<Input
						label="Venue Map URL"
						type="url"
						placeholder="https://maps.google.com/..."
						value={state.venueMapUrl}
						onChange={(e) => {
							setState((p) => ({ ...p, venueMapUrl: e.target.value }));
						}}
					/>
					<Input
						label="Feedback Form URL (Post-event)"
						type="url"
						placeholder="https://forms.gle/..."
						value={state.feedbackFormUrl}
						onChange={(e) => {
							setState((p) => ({ ...p, feedbackFormUrl: e.target.value }));
						}}
					/>
					<Input
						label="Tags (comma-separated)"
						placeholder="esp32, mqtt, robotics"
						value={state.tagsText}
						onChange={(e) => {
							setState((p) => ({ ...p, tagsText: e.target.value }));
						}}
					/>
				</div>

				<Textarea
					label="Post-Registration Message (max 500 chars)"
					rows={2}
					value={state.postRegistrationMessage}
					onChange={(e) => {
						setState((p) => ({
							...p,
							postRegistrationMessage: e.target.value,
						}));
					}}
				/>

				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2">
						<span className="text-xs font-medium text-ink-secondary">
							Agenda Items ({state.agenda.length})
						</span>
						<Button
							type="button"
							size="sm"
							variant="secondary"
							onClick={() => {
								setState((p) => ({
									...p,
									agenda: [...p.agenda, { time: "", title: "", speaker: "" }],
								}));
							}}
						>
							<Plus className="h-3.5 w-3.5" aria-hidden="true" />
							Add Agenda
						</Button>
					</div>
					{state.agenda.map((item, idx) => (
						<div
							key={`agenda-${idx}`}
							className="grid grid-cols-1 gap-2 rounded border border-line bg-surface p-2 sm:grid-cols-4"
						>
							<Input
								label="Time"
								placeholder="10:00 AM"
								value={item.time}
								onChange={(e) => {
									setState((p) => ({
										...p,
										agenda: p.agenda.map((a, i) =>
											i === idx ? { ...a, time: e.target.value } : a,
										),
									}));
								}}
							/>
							<Input
								label="Title"
								value={item.title}
								onChange={(e) => {
									setState((p) => ({
										...p,
										agenda: p.agenda.map((a, i) =>
											i === idx ? { ...a, title: e.target.value } : a,
										),
									}));
								}}
							/>
							<Input
								label="Speaker (opt)"
								value={item.speaker ?? ""}
								onChange={(e) => {
									setState((p) => ({
										...p,
										agenda: p.agenda.map((a, i) =>
											i === idx ? { ...a, speaker: e.target.value } : a,
										),
									}));
								}}
							/>
							<div className="flex items-end">
								<Button
									type="button"
									size="sm"
									variant="danger"
									aria-label="Remove agenda item"
									onClick={() => {
										setState((p) => ({
											...p,
											agenda: p.agenda.filter((_, i) => i !== idx),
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
							FAQs ({state.faqs.length})
						</span>
						<Button
							type="button"
							size="sm"
							variant="secondary"
							onClick={() => {
								setState((p) => ({
									...p,
									faqs: [...p.faqs, { question: "", answer: "" }],
								}));
							}}
						>
							<Plus className="h-3.5 w-3.5" aria-hidden="true" />
							Add FAQ
						</Button>
					</div>
					{state.faqs.map((faq, idx) => (
						<div
							key={`faq-${idx}`}
							className="space-y-2 rounded border border-line bg-surface p-2"
						>
							<Input
								label="Question"
								value={faq.question}
								onChange={(e) => {
									setState((p) => ({
										...p,
										faqs: p.faqs.map((f, i) =>
											i === idx ? { ...f, question: e.target.value } : f,
										),
									}));
								}}
							/>
							<Textarea
								label="Answer"
								rows={2}
								value={faq.answer}
								onChange={(e) => {
									setState((p) => ({
										...p,
										faqs: p.faqs.map((f, i) =>
											i === idx ? { ...f, answer: e.target.value } : f,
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
										faqs: p.faqs.filter((_, i) => i !== idx),
									}));
								}}
							>
								<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
								Remove FAQ
							</Button>
						</div>
					))}
				</div>
			</div>
		</details>
	);
}
