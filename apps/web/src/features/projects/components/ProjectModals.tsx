import { PROJECT_CATEGORIES, type ProjectDto } from "@iot-club/shared";
import {
	Button,
	Input,
	Modal,
	Select,
	Textarea,
} from "../../../components/ui/Primitives";
import { ProjectImagesManager } from "../../../components/media/ProjectImagesManager";
import type { PendingProjectAction } from "../hooks/useProjectDetailActions";

interface ProjectModalsProps {
	project: ProjectDto;
	editModalOpen: boolean;
	onCloseEdit: () => void;
	editTitle: string;
	setEditTitle: (v: string) => void;
	editSummary: string;
	setEditSummary: (v: string) => void;
	editDescription: string;
	setEditDescription: (v: string) => void;
	editCategory: string;
	setEditCategory: (v: string) => void;
	editTagsRaw: string;
	setEditTagsRaw: (v: string) => void;
	editHardwareStackRaw: string;
	setEditHardwareStackRaw: (v: string) => void;
	editTechStackRaw: string;
	setEditTechStackRaw: (v: string) => void;
	editRepositoryUrl: string;
	setEditRepositoryUrl: (v: string) => void;
	editDemoUrl: string;
	setEditDemoUrl: (v: string) => void;
	editDocumentationUrl: string;
	setEditDocumentationUrl: (v: string) => void;
	editOpenForContributors: boolean;
	setEditOpenForContributors: (v: boolean) => void;
	editLookingForRolesRaw: string;
	setEditLookingForRolesRaw: (v: string) => void;
	updatePending: boolean;
	onSaveEdit: () => void;
	onRefresh: () => void;
	deleteDraftModalOpen: boolean;
	onCloseDeleteDraft: () => void;
	deletePending: boolean;
	onConfirmDeleteDraft: () => void;
	pendingProjectAction: PendingProjectAction;
	pendingRequestId: string | null;
	actionPending: boolean;
	onClosePendingAction: () => void;
	onConfirmPendingAction: () => void;
}

export function ProjectModals({
	project,
	editModalOpen,
	onCloseEdit,
	editTitle,
	setEditTitle,
	editSummary,
	setEditSummary,
	editDescription,
	setEditDescription,
	editCategory,
	setEditCategory,
	editTagsRaw,
	setEditTagsRaw,
	editHardwareStackRaw,
	setEditHardwareStackRaw,
	editTechStackRaw,
	setEditTechStackRaw,
	editRepositoryUrl,
	setEditRepositoryUrl,
	editDemoUrl,
	setEditDemoUrl,
	editDocumentationUrl,
	setEditDocumentationUrl,
	editOpenForContributors,
	setEditOpenForContributors,
	editLookingForRolesRaw,
	setEditLookingForRolesRaw,
	updatePending,
	onSaveEdit,
	onRefresh,
	deleteDraftModalOpen,
	onCloseDeleteDraft,
	deletePending,
	onConfirmDeleteDraft,
	pendingProjectAction,
	actionPending,
	onClosePendingAction,
	onConfirmPendingAction,
}: ProjectModalsProps) {
	const hasEditUnsavedChanges =
		editTitle !== project.title ||
		editSummary !== project.summary ||
		editDescription !== project.description ||
		editCategory !== (project.category ?? "") ||
		editTagsRaw !== project.tags.join(", ") ||
		editHardwareStackRaw !== project.hardwareStack.join(", ") ||
		editTechStackRaw !== project.techStack.join(", ") ||
		editRepositoryUrl !== (project.repositoryUrl ?? "") ||
		editDemoUrl !== (project.demoUrl ?? "") ||
		editDocumentationUrl !== (project.documentationUrl ?? "") ||
		editOpenForContributors !== project.openForContributors ||
		editLookingForRolesRaw !== project.lookingForRoles.join(", ");

	return (
		<>
			<Modal
				open={editModalOpen}
				onClose={onCloseEdit}
				confirmOnClose
				hasUnsavedChanges={hasEditUnsavedChanges}
				title="Edit Project"
			>
				<div className="space-y-4">
					<Input
						label="Project Title"
						value={editTitle}
						onChange={(e) => {
							setEditTitle(e.target.value);
						}}
					/>
					<Input
						label="Short Summary"
						value={editSummary}
						onChange={(e) => {
							setEditSummary(e.target.value);
						}}
					/>
					<Textarea
						label="Technical Description"
						value={editDescription}
						onChange={(e) => {
							setEditDescription(e.target.value);
						}}
					/>
					<Select
						label="Category"
						value={editCategory}
						onChange={(e) => {
							setEditCategory(e.target.value);
						}}
					>
						<option value="">None</option>
						{PROJECT_CATEGORIES.map((c) => (
							<option key={c} value={c}>
								{c}
							</option>
						))}
					</Select>
					<Input
						label="Hardware Stack (comma-separated)"
						placeholder="ESP32, Raspberry Pi, DHT22"
						value={editHardwareStackRaw}
						onChange={(e) => {
							setEditHardwareStackRaw(e.target.value);
						}}
					/>
					<Input
						label="Tech Stack (comma-separated)"
						placeholder="C++, MicroPython, MQTT"
						value={editTechStackRaw}
						onChange={(e) => {
							setEditTechStackRaw(e.target.value);
						}}
					/>
					<Input
						label="Tags (comma-separated)"
						placeholder="esp32, mqtt, pcb"
						value={editTagsRaw}
						onChange={(e) => {
							setEditTagsRaw(e.target.value);
						}}
					/>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
						<Input
							label="Repository URL (https://)"
							placeholder="https://github.com/..."
							value={editRepositoryUrl}
							onChange={(e) => {
								setEditRepositoryUrl(e.target.value);
							}}
						/>
						<Input
							label="Live Demo URL (https://)"
							placeholder="https://demo.example.com"
							value={editDemoUrl}
							onChange={(e) => {
								setEditDemoUrl(e.target.value);
							}}
						/>
						<Input
							label="Documentation URL (https://)"
							placeholder="https://docs.example.com"
							value={editDocumentationUrl}
							onChange={(e) => {
								setEditDocumentationUrl(e.target.value);
							}}
						/>
					</div>
					<label className="flex items-center gap-2 text-sm text-ink-primary">
						<input
							type="checkbox"
							className="h-4 w-4"
							checked={editOpenForContributors}
							onChange={(e) => {
								setEditOpenForContributors(e.target.checked);
							}}
						/>
						Open for Contributors
					</label>
					{editOpenForContributors ? (
						<Input
							label="Looking for Roles (comma-separated)"
							placeholder="Firmware, CAD, Web"
							value={editLookingForRolesRaw}
							onChange={(e) => {
								setEditLookingForRolesRaw(e.target.value);
							}}
						/>
					) : null}
					<ProjectImagesManager
						projectId={project.id}
						images={project.images}
						projectTitle={editTitle || project.title}
						onUpdated={onRefresh}
					/>
					<div className="flex justify-end gap-2">
						<Button variant="secondary" onClick={onCloseEdit}>
							Cancel
						</Button>
						<Button loading={updatePending} onClick={onSaveEdit}>
							Save Changes
						</Button>
					</div>
				</div>
			</Modal>

			<Modal
				open={deleteDraftModalOpen}
				onClose={onCloseDeleteDraft}
				title="Delete Draft Project"
			>
				<div className="space-y-4">
					<p className="text-sm text-ink-secondary">
						This permanently deletes the draft project and cannot be undone.
					</p>
					<div className="flex justify-end gap-2">
						<Button variant="secondary" onClick={onCloseDeleteDraft}>
							Cancel
						</Button>
						<Button
							variant="danger"
							loading={deletePending}
							onClick={onConfirmDeleteDraft}
						>
							Confirm Delete Draft
						</Button>
					</div>
				</div>
			</Modal>

			<Modal
				open={pendingProjectAction !== null}
				onClose={onClosePendingAction}
				title={
					pendingProjectAction === "archive"
						? "Archive Project?"
						: pendingProjectAction === "reject"
							? "Reject Project?"
							: pendingProjectAction === "reject-request"
								? "Reject Join Request?"
								: pendingProjectAction === "complete"
									? "Mark Project Completed?"
									: pendingProjectAction === "leave"
										? "Leave Project?"
										: "Decline Team Invite?"
				}
			>
				<div className="space-y-4">
					<p className="text-sm text-ink-secondary">
						{pendingProjectAction === "archive"
							? "Archived projects are hidden from active project lists and members can no longer join."
							: pendingProjectAction === "reject"
								? "Reject this project submission? The project will not be active."
								: pendingProjectAction === "reject-request"
									? "Reject this member’s request to join the project?"
									: pendingProjectAction === "complete"
										? "Mark this project as completed?"
										: pendingProjectAction === "leave"
											? "Leave this project? You will lose access to its member tools."
											: "Decline this invitation to join the project?"}
					</p>
					<div className="flex justify-end gap-2">
						<Button variant="secondary" onClick={onClosePendingAction}>
							Go Back
						</Button>
						<Button
							variant={
								pendingProjectAction === "archive" ||
								pendingProjectAction === "reject" ||
								pendingProjectAction === "reject-request" ||
								pendingProjectAction === "leave" ||
								pendingProjectAction === "decline"
									? "danger"
									: "primary"
							}
							loading={actionPending}
							onClick={onConfirmPendingAction}
						>
							Confirm
						</Button>
					</div>
				</div>
			</Modal>
		</>
	);
}
