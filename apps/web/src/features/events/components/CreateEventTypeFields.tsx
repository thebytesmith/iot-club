import type { createEventSchema } from "@iot-club/shared";
import type { UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import { Input, Textarea } from "../../../components/ui/Primitives";
import { PaymentConfigPanel } from "./PaymentConfigPanel";
import { EventExtendedFormSections } from "./EventExtendedFormSections";
import type { EventExtendedFormState } from "./event-extended-state";

export type CreateEventFormInput = z.input<typeof createEventSchema>;
export type CreateEventFormValues = z.infer<typeof createEventSchema>;

interface CreateEventTypeFieldsProps {
	form: UseFormReturn<CreateEventFormInput, unknown, CreateEventFormValues>;
	instructorName: string;
	setInstructorName: (v: string) => void;
	instructorOrg: string;
	setInstructorOrg: (v: string) => void;
	instructorBio: string;
	setInstructorBio: (v: string) => void;
	tracksText: string;
	setTracksText: (v: string) => void;
	pendingPaymentQr: File | null;
	setPendingPaymentQr: (f: File | null) => void;
	extendedState: EventExtendedFormState;
	setExtendedState: React.Dispatch<
		React.SetStateAction<EventExtendedFormState>
	>;
}

export function CreateEventTypeFields({
	form,
	instructorName,
	setInstructorName,
	instructorOrg,
	setInstructorOrg,
	instructorBio,
	setInstructorBio,
	tracksText,
	setTracksText,
	pendingPaymentQr,
	setPendingPaymentQr,
	extendedState,
	setExtendedState,
}: CreateEventTypeFieldsProps) {
	const eventType = form.watch("type");
	const isWorkshopType =
		eventType === "workshop" ||
		eventType === "session" ||
		eventType === "seminar";

	return (
		<>
			{isWorkshopType ? (
				<div className="space-y-3 rounded-md border border-line bg-subtle p-3">
					<p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
						Workshop / Session Details
					</p>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
						<Input
							label="Instructor Name"
							value={instructorName}
							onChange={(e) => {
								setInstructorName(e.target.value);
							}}
						/>
						<Input
							label="Instructor Organization"
							value={instructorOrg}
							onChange={(e) => {
								setInstructorOrg(e.target.value);
							}}
						/>
						<Input
							label="Instructor Bio"
							value={instructorBio}
							onChange={(e) => {
								setInstructorBio(e.target.value);
							}}
						/>
					</div>
					<Input
						label="Prerequisites"
						error={form.formState.errors.prerequisites?.message}
						{...form.register("prerequisites")}
					/>
					<Input
						label="Tools / Software Required"
						error={form.formState.errors.toolsRequired?.message}
						{...form.register("toolsRequired")}
					/>
					<Input
						label="Resources URL (https://)"
						placeholder="https://github.com/..."
						error={form.formState.errors.resourcesUrl?.message}
						{...form.register("resourcesUrl", {
							setValueAs: (v: string) =>
								v.trim() === "" ? undefined : v.trim(),
						})}
					/>
					<label className="inline-flex items-center gap-2 text-sm text-ink-primary">
						<input
							type="checkbox"
							className="h-4 w-4"
							{...form.register("certificateAvailable")}
						/>
						Certificate available for attendees
					</label>
				</div>
			) : null}

			{eventType === "competition" ? (
				<div className="space-y-3 rounded-md border border-line bg-subtle p-3">
					<p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
						Competition / Hackathon Details
					</p>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
						<Input
							label="Min Team Size"
							type="number"
							min={1}
							max={20}
							error={form.formState.errors.minTeamSize?.message}
							{...form.register("minTeamSize", {
								setValueAs: (v: string) => (v === "" ? undefined : Number(v)),
							})}
						/>
						<Input
							label="Max Team Size"
							type="number"
							min={1}
							max={20}
							error={form.formState.errors.maxTeamSize?.message}
							{...form.register("maxTeamSize", {
								setValueAs: (v: string) => (v === "" ? undefined : Number(v)),
							})}
						/>
						<Input
							label="Submission Deadline"
							type="datetime-local"
							error={form.formState.errors.submissionDeadline?.message}
							{...form.register("submissionDeadline", {
								setValueAs: (v: string) =>
									v === "" ? undefined : new Date(v).toISOString(),
							})}
						/>
					</div>
					<Input
						label="Tracks (comma-separated)"
						placeholder="Embedded AI, Smart Campus, Robotics"
						value={tracksText}
						onChange={(e) => {
							setTracksText(e.target.value);
						}}
					/>
					<Textarea
						label="Prizes"
						error={form.formState.errors.prizes?.message}
						{...form.register("prizes")}
					/>
					<Textarea
						label="Judging Rubric"
						error={form.formState.errors.judgingRubric?.message}
						{...form.register("judgingRubric")}
					/>
					<Input
						label="Rules URL (https://)"
						placeholder="https://..."
						error={form.formState.errors.rulesUrl?.message}
						{...form.register("rulesUrl", {
							setValueAs: (v: string) =>
								v.trim() === "" ? undefined : v.trim(),
						})}
					/>
				</div>
			) : null}

			<PaymentConfigPanel
				value={{
					requiresPayment: Boolean(form.watch("requiresPayment")),
					feeAmount:
						form.watch("feeAmount") != null
							? String(form.watch("feeAmount"))
							: "",
					upiId: form.watch("upiId") ?? "",
					bankingName: form.watch("bankingName") ?? "",
					paymentInstructions: form.watch("paymentInstructions") ?? "",
				}}
				onChange={(next) => {
					form.setValue("requiresPayment", next.requiresPayment);
					form.setValue(
						"feeAmount",
						next.feeAmount.trim() ? Number(next.feeAmount) : null,
					);
					form.setValue("upiId", next.upiId.trim() ? next.upiId : null);
					form.setValue(
						"bankingName",
						next.bankingName.trim() ? next.bankingName : null,
					);
					form.setValue(
						"paymentInstructions",
						next.paymentInstructions.trim() ? next.paymentInstructions : null,
					);
				}}
				pendingQrFile={pendingPaymentQr}
				onPendingQrFileChange={setPendingPaymentQr}
				errors={{
					...(form.formState.errors.feeAmount?.message
						? { feeAmount: form.formState.errors.feeAmount.message }
						: {}),
					...(form.formState.errors.upiId?.message
						? { upiId: form.formState.errors.upiId.message }
						: {}),
					...(form.formState.errors.bankingName?.message
						? { bankingName: form.formState.errors.bankingName.message }
						: {}),
					...(form.formState.errors.paymentInstructions?.message
						? {
								paymentInstructions:
									form.formState.errors.paymentInstructions.message,
							}
						: {}),
				}}
			/>

			<EventExtendedFormSections
				eventType={eventType}
				certificateAvailable={Boolean(form.watch("certificateAvailable"))}
				state={extendedState}
				setState={setExtendedState}
			/>
		</>
	);
}
