import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	PROJECT_CATEGORIES,
	PROJECT_STATUSES,
	type ProjectDto,
} from "@iot-club/shared";
import { Cpu, FolderGit2, Plus } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { ProjectCoverMedia } from "../../components/media/MediaPlaceholders";
import { ProjectImagesManager } from "../../components/media/ProjectImagesManager";
import { statusTone } from "../../lib/status-tone";
import {
	Button,
	Card,
	Checkbox,
	EmptyState,
	ErrorBanner,
	Input,
	LoadingSkeleton,
	Modal,
	Select,
	StatusBadge,
	Textarea,
} from "../../components/ui/Primitives";
import { useToast } from "../../components/ui/toast-context";

export function ProjectsPage() {
	const { user } = useAuth();
	const queryClient = useQueryClient();
	const { showErrorToast } = useToast();
	const [search, setSearch] = useState("");
	const [statusFilter, setStatusFilter] = useState("");
	const [categoryFilter, setCategoryFilter] = useState("");
	const [openForContribOnly, setOpenForContribOnly] = useState(false);
	const [createOpen, setCreateOpen] = useState(false);

	const [title, setTitle] = useState("");
	const [summary, setSummary] = useState("");
	const [description, setDescription] = useState("");
	const [category, setCategory] = useState("");
	const [tagsRaw, setTagsRaw] = useState("");
	const [hardwareStackRaw, setHardwareStackRaw] = useState("");
	const [techStackRaw, setTechStackRaw] = useState("");
	const [repositoryUrl, setRepositoryUrl] = useState("");
	const [documentationUrl, setDocumentationUrl] = useState("");
	const [openForContributors, setOpenForContributors] = useState(false);
	const [lookingForRolesRaw, setLookingForRolesRaw] = useState("");
	const [submitForApproval, setSubmitForApproval] = useState(true);
	const [pendingImages, setPendingImages] = useState<File[]>([]);

	const isStaff = user?.role === "core" || user?.role === "admin";
	const canPropose = user !== null && user.role === "member";
	const visibleStatuses = isStaff
		? PROJECT_STATUSES
		: user?.role === "member"
			? PROJECT_STATUSES.filter((s) => s !== "archived")
			: (["active", "completed"] as const);

	const projectsQuery = useQuery({
		queryKey: [
			"projects",
			{ search, statusFilter, categoryFilter, openForContribOnly },
		],
		queryFn: async () => {
			const params = new URLSearchParams();
			if (search.trim()) params.set("search", search.trim());
			if (statusFilter) params.set("status", statusFilter);
			if (categoryFilter) params.set("category", categoryFilter);
			if (openForContribOnly) params.set("openForContributors", "true");
			const qs = params.toString();
			return (await apiRequest<ProjectDto[]>(`/projects${qs ? `?${qs}` : ""}`))
				.data;
		},
	});

	const createMutation = useMutation({
		mutationFn: async () => {
			const splitCsv = (raw: string) =>
				raw
					.split(",")
					.map((t) => t.trim())
					.filter(Boolean);
			const res = await apiRequest<ProjectDto>("/projects", {
				method: "POST",
				body: {
					title,
					summary,
					description,
					...(category ? { category } : {}),
					tags: splitCsv(tagsRaw),
					hardwareStack: splitCsv(hardwareStackRaw),
					techStack: splitCsv(techStackRaw),
					...(repositoryUrl.trim()
						? { repositoryUrl: repositoryUrl.trim() }
						: {}),
					...(documentationUrl.trim()
						? { documentationUrl: documentationUrl.trim() }
						: {}),
					openForContributors,
					lookingForRoles: openForContributors
						? splitCsv(lookingForRolesRaw)
						: [],
					submitForApproval,
				},
			});
			if (pendingImages.length > 0) {
				const formData = new FormData();
				pendingImages.forEach((file) => {
					formData.append("images", file);
				});
				await apiRequest<ProjectDto>(`/projects/${res.data.id}/images`, {
					method: "POST",
					body: formData,
					isFormData: true,
				});
			}
			return res;
		},
		onSuccess: () => {
			setCreateOpen(false);
			setTitle("");
			setSummary("");
			setDescription("");
			setCategory("");
			setTagsRaw("");
			setHardwareStackRaw("");
			setTechStackRaw("");
			setRepositoryUrl("");
			setDocumentationUrl("");
			setOpenForContributors(false);
			setLookingForRolesRaw("");
			setPendingImages([]);
			void queryClient.invalidateQueries({ queryKey: ["projects"] });
		},
		onError: (err) => {
			showErrorToast(err, "Failed to create project.");
		},
	});

	const hasActiveFilters = Boolean(
		search.trim() || statusFilter || categoryFilter || openForContribOnly,
	);

	const clearFilters = () => {
		setSearch("");
		setStatusFilter("");
		setCategoryFilter("");
		setOpenForContribOnly(false);
	};

	return (
		<div className="space-y-6">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
						Projects
					</h1>
					<p className="mt-1 text-sm text-ink-secondary">
						Hardware builds, firmware prototypes, and multi-semester club
						initiatives.
					</p>
				</div>
				{canPropose ? (
					<Button
						onClick={() => {
							setCreateOpen(true);
						}}
					>
						<Plus className="h-4 w-4" aria-hidden="true" />
						Propose Project
					</Button>
				) : null}
			</div>

			<Card tier="utility" className="p-4">
				<div className="flex flex-col gap-3 lg:flex-row lg:items-end">
					<div className="min-w-0 flex-1">
						<Input
							label="Search projects"
							placeholder="Title, hardware, or tech..."
							value={search}
							onChange={(e) => {
								setSearch(e.target.value);
							}}
						/>
					</div>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
						<div className="lg:w-44">
							<Select
								label="Status"
								value={statusFilter}
								onChange={(e) => {
									setStatusFilter(e.target.value);
								}}
							>
								<option value="">All visible</option>
								{visibleStatuses.map((s) => (
									<option key={s} value={s}>
										{s.replace(/_/g, " ")}
									</option>
								))}
							</Select>
						</div>
						<div className="lg:w-44">
							<Select
								label="Category"
								value={categoryFilter}
								onChange={(e) => {
									setCategoryFilter(e.target.value);
								}}
							>
								<option value="">All categories</option>
								{PROJECT_CATEGORIES.map((c) => (
									<option key={c} value={c}>
										{c}
									</option>
								))}
							</Select>
						</div>
					</div>
					<div className="flex min-h-11 shrink-0 items-center pb-0.5">
						<Checkbox
							label="Open for contributors"
							checked={openForContribOnly}
							onChange={setOpenForContribOnly}
						/>
					</div>
					{hasActiveFilters ? (
						<Button
							type="button"
							variant="secondary"
							size="sm"
							className="!h-11 shrink-0"
							onClick={clearFilters}
						>
							Reset
						</Button>
					) : null}
				</div>
			</Card>

			{projectsQuery.isLoading ? (
				<LoadingSkeleton rows={4} />
			) : projectsQuery.isError ? (
				<ErrorBanner
					message={
						projectsQuery.error instanceof ApiClientError
							? projectsQuery.error.message
							: "Failed to load projects."
					}
					onRetry={() => {
						void projectsQuery.refetch();
					}}
				/>
			) : !projectsQuery.data || projectsQuery.data.length === 0 ? (
				hasActiveFilters ? (
					<EmptyState
						variant="card"
						icon={Cpu}
						title="No projects match your filters"
						description="Try clearing or adjusting your active search and filters."
						action={
							<Button variant="secondary" size="sm" onClick={clearFilters}>
								Clear filters
							</Button>
						}
					/>
				) : (
					<EmptyState
						variant="card"
						icon={Cpu}
						title="No projects yet"
						description={
							canPropose
								? "Active and proposed club engineering projects will appear here. Use Propose Project above to submit one."
								: "Active and proposed club engineering projects will appear here."
						}
					/>
				)
			) : (
				<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
					{projectsQuery.data.map((project) => (
						<Card
							key={project.id}
							tier="interactive"
							className="flex flex-col justify-between gap-4"
						>
							<div className="space-y-3">
								<ProjectCoverMedia
									project={project}
									variant="dashboard"
									aspect="16/10"
								/>
								<div className="flex items-center justify-between gap-2">
									<div className="flex flex-wrap items-center gap-1.5">
										<StatusBadge tone={statusTone(project.status)}>
											{project.status.replace(/_/g, " ")}
										</StatusBadge>
										{project.category ? (
											<StatusBadge tone="neutral">
												{project.category}
											</StatusBadge>
										) : null}
										{project.openForContributors ? (
											<StatusBadge tone="info">
												Open for Contributors
											</StatusBadge>
										) : null}
									</div>
									<FolderGit2
										className="h-4 w-4 shrink-0 text-ink-muted"
										aria-hidden="true"
									/>
								</div>
								<h2 className="text-lg font-semibold text-ink-primary">
									<Link
										to={`/dashboard/projects/${project.id}`}
										className="hover:text-accent-text hover:underline"
									>
										{project.title}
									</Link>
								</h2>
								<p className="text-sm text-ink-secondary">{project.summary}</p>
								{project.hardwareStack.length > 0 ||
								project.techStack.length > 0 ||
								project.tags.length > 0 ? (
									<div className="flex flex-wrap gap-1.5 pt-1">
										{project.hardwareStack.map((hw) => (
											<StatusBadge key={`hw-${hw}`} tone="accent">
												{hw}
											</StatusBadge>
										))}
										{project.techStack.map((tech) => (
											<StatusBadge key={`tech-${tech}`} tone="neutral">
												{tech}
											</StatusBadge>
										))}
										{project.tags.map((t) => (
											<StatusBadge key={`tag-${t}`} tone="neutral">
												{t}
											</StatusBadge>
										))}
									</div>
								) : null}
							</div>
							<div className="border-t border-line pt-3 text-right">
								<Link
									to={`/dashboard/projects/${project.id}`}
									className="text-xs font-medium text-accent-text hover:underline"
								>
									Open Project Workspace
								</Link>
							</div>
						</Card>
					))}
				</div>
			)}

			<Modal
				open={createOpen}
				onClose={() => {
					setCreateOpen(false);
				}}
				confirmOnClose
				hasUnsavedChanges={Boolean(
					title.trim() ||
					summary.trim() ||
					description.trim() ||
					category ||
					tagsRaw.trim() ||
					hardwareStackRaw.trim() ||
					techStackRaw.trim() ||
					repositoryUrl.trim() ||
					documentationUrl.trim() ||
					openForContributors ||
					lookingForRolesRaw.trim() ||
					!submitForApproval ||
					pendingImages.length,
				)}
				title="Propose Project"
			>
				<div className="space-y-4">
					<Input
						label="Project Title"
						value={title}
						onChange={(e) => {
							setTitle(e.target.value);
						}}
					/>
					<Input
						label="Short Summary"
						value={summary}
						onChange={(e) => {
							setSummary(e.target.value);
						}}
					/>
					<Textarea
						label="Technical Description"
						value={description}
						onChange={(e) => {
							setDescription(e.target.value);
						}}
					/>
					<Select
						label="Category"
						value={category}
						onChange={(e) => {
							setCategory(e.target.value);
						}}
					>
						<option value="">Select category...</option>
						{PROJECT_CATEGORIES.map((c) => (
							<option key={c} value={c}>
								{c}
							</option>
						))}
					</Select>
					<Input
						label="Hardware Stack (comma-separated"
						placeholder="ESP32, Raspberry Pi, DHT22, LoRa"
						value={hardwareStackRaw}
						onChange={(e) => {
							setHardwareStackRaw(e.target.value);
						}}
					/>
					<Input
						label="Tech Stack (comma-separated"
						placeholder="C++, MicroPython, MQTT, React"
						value={techStackRaw}
						onChange={(e) => {
							setTechStackRaw(e.target.value);
						}}
					/>
					<Input
						label="Tags (comma-separated)"
						placeholder="esp32, mqtt, pcb"
						value={tagsRaw}
						onChange={(e) => {
							setTagsRaw(e.target.value);
						}}
					/>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<Input
							label="Repository URL (https://)"
							placeholder="https://github.com/iot-club/node"
							value={repositoryUrl}
							onChange={(e) => {
								setRepositoryUrl(e.target.value);
							}}
						/>
						<Input
							label="Documentation URL (https://"
							placeholder="https://docs.example.com"
							value={documentationUrl}
							onChange={(e) => {
								setDocumentationUrl(e.target.value);
							}}
						/>
					</div>
					<Checkbox
						label="Open for Contributors"
						checked={openForContributors}
						onChange={setOpenForContributors}
					/>
					{openForContributors ? (
						<Input
							label="Looking for Roles (comma-separated"
							placeholder="Firmware, CAD, Web"
							value={lookingForRolesRaw}
							onChange={(e) => {
								setLookingForRolesRaw(e.target.value);
							}}
						/>
					) : null}
					<ProjectImagesManager
						pendingFiles={pendingImages}
						onPendingFilesChange={setPendingImages}
						projectTitle={title || "Project"}
					/>
					<Checkbox
						label="Submit immediately for club approval"
						checked={submitForApproval}
						onChange={setSubmitForApproval}
					/>
					<div className="flex justify-end gap-2">
						<Button
							variant="secondary"
							onClick={() => {
								setCreateOpen(false);
							}}
						>
							Cancel
						</Button>
						<Button
							loading={createMutation.isPending}
							onClick={() => {
								createMutation.mutate();
							}}
						>
							Create Project
						</Button>
					</div>
				</div>
			</Modal>
		</div>
	);
}
