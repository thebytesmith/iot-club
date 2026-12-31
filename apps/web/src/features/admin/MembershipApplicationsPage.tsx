import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, Trash2, X } from "lucide-react";
import type {
	MembershipApplicationDto,
	MembershipApplicationStatus,
	WhitelistedEmailDto,
} from "@iot-club/shared";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { formatDateTime } from "../../lib/format-date";
import { statusTone } from "../../lib/status-tone";
import {
	Button,
	Card,
	EmptyState,
	ErrorBanner,
	Input,
	LoadingSkeleton,
	Modal,
	ModalCancelButton,
	Select,
	StatusBadge,
} from "../../components/ui/Primitives";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";

export function MembershipApplicationsPage() {
	const queryClient = useQueryClient();
	const [tab, setTab] = useState<"applications" | "whitelist">("applications");
	const [statusFilter, setStatusFilter] = useState<
		MembershipApplicationStatus | ""
	>("pending");
	const [search, setSearch] = useState("");
	const [reviewTarget, setReviewTarget] =
		useState<MembershipApplicationDto | null>(null);
	const [reviewAction, setReviewAction] = useState<"approved" | "rejected">(
		"approved",
	);
	const [reviewNote, setReviewNote] = useState("");
	const [removeWhitelistTarget, setRemoveWhitelistTarget] =
		useState<WhitelistedEmailDto | null>(null);
	const [whitelistEmailInput, setWhitelistEmailInput] = useState("");
	const [whitelistNoteInput, setWhitelistNoteInput] = useState("");
	const [actionError, setActionError] = useState<{
		message: string;
		requestId?: string;
	} | null>(null);

	const applicationsQuery = useQuery({
		queryKey: ["membership-applications", statusFilter, search],
		queryFn: async () => {
			const params = new URLSearchParams();
			if (statusFilter) params.set("status", statusFilter);
			if (search.trim()) params.set("search", search.trim());
			params.set("limit", "50");
			const res = await apiRequest<MembershipApplicationDto[]>(
				`/membership/applications?${params.toString()}`,
			);
			return res.data;
		},
	});

	const whitelistQuery = useQuery({
		queryKey: ["membership-whitelist", search],
		queryFn: async () => {
			const params = new URLSearchParams();
			if (search.trim()) params.set("search", search.trim());
			params.set("limit", "100");
			const res = await apiRequest<WhitelistedEmailDto[]>(
				`/membership/whitelist?${params.toString()}`,
			);
			return res.data;
		},
	});

	const reviewMutation = useMutation({
		mutationFn: (payload: {
			id: string;
			status: "approved" | "rejected";
			reviewNote?: string;
		}) =>
			apiRequest<MembershipApplicationDto>(
				`/membership/applications/${payload.id}/review`,
				{
					method: "POST",
					body: {
						status: payload.status,
						...(payload.reviewNote ? { reviewNote: payload.reviewNote } : {}),
					},
				},
			),
		onSuccess: () => {
			setReviewTarget(null);
			setReviewNote("");
			setActionError(null);
			void queryClient.invalidateQueries({
				queryKey: ["membership-applications"],
			});
			void queryClient.invalidateQueries({
				queryKey: ["membership-whitelist"],
			});
		},
		onError: (err) => {
			if (err instanceof ApiClientError) {
				setActionError({ message: err.message, requestId: err.requestId });
			} else {
				setActionError({ message: "Failed to review application." });
			}
		},
	});

	const addWhitelistMutation = useMutation({
		mutationFn: (payload: { email: string; note?: string }) =>
			apiRequest<WhitelistedEmailDto>("/membership/whitelist", {
				method: "POST",
				body: payload,
			}),
		onSuccess: () => {
			setWhitelistEmailInput("");
			setWhitelistNoteInput("");
			setActionError(null);
			void queryClient.invalidateQueries({
				queryKey: ["membership-whitelist"],
			});
		},
		onError: (err) => {
			if (err instanceof ApiClientError) {
				setActionError({ message: err.message, requestId: err.requestId });
			} else {
				setActionError({
					message: "Couldn't add this approved email. Please try again.",
				});
			}
		},
	});

	const removeWhitelistMutation = useMutation({
		mutationFn: (id: string) =>
			apiRequest<{ deleted: boolean }>(`/membership/whitelist/${id}`, {
				method: "DELETE",
			}),
		onSuccess: () => {
			setActionError(null);
			setRemoveWhitelistTarget(null);
			void queryClient.invalidateQueries({
				queryKey: ["membership-whitelist"],
			});
		},
		onError: (err) => {
			if (err instanceof ApiClientError) {
				setActionError({ message: err.message, requestId: err.requestId });
			} else {
				setActionError({
					message: "Couldn't remove this approved email. Please try again.",
				});
			}
		},
	});

	return (
		<div className="space-y-6">
			<div>
				<h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
					Membership Applications &amp; Approved Emails
				</h1>
				<p className="mt-1 text-sm text-ink-secondary">
					Review incoming club membership applications. Approving an application
					approves the applicant&rsquo;s email so they can create an account.
				</p>
			</div>

			{actionError ? (
				<ErrorBanner
					message={actionError.message}
					requestId={actionError.requestId}
				/>
			) : null}

			<div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
				<div className="flex gap-2">
					<Button
						size="sm"
						variant={tab === "applications" ? "primary" : "secondary"}
						onClick={() => {
							setTab("applications");
						}}
					>
						Applications
					</Button>
					<Button
						size="sm"
						variant={tab === "whitelist" ? "primary" : "secondary"}
						onClick={() => {
							setTab("whitelist");
						}}
					>
						Approved Emails
					</Button>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<input
						type="search"
						aria-label="Search by name or email"
						placeholder="Search name or email..."
						value={search}
						onChange={(e) => {
							setSearch(e.target.value);
						}}
						className="min-h-10 rounded-md border border-line bg-surface px-3 py-1.5 text-sm text-ink-primary"
					/>
					{tab === "applications" ? (
						<Select
							label=""
							aria-label="Filter by status"
							value={statusFilter}
							onChange={(e) => {
								setStatusFilter(
									e.target.value as MembershipApplicationStatus | "",
								);
							}}
						>
							<option value="pending">Pending</option>
							<option value="approved">Approved</option>
							<option value="rejected">Rejected</option>
							<option value="">All statuses</option>
						</Select>
					) : null}
				</div>
			</div>

			{tab === "applications" ? (
				applicationsQuery.isLoading ? (
					<LoadingSkeleton rows={4} />
				) : applicationsQuery.isError ? (
					<ErrorBanner
						message={
							applicationsQuery.error instanceof ApiClientError
								? applicationsQuery.error.message
								: "Failed to load applications."
						}
						onRetry={() => {
							void applicationsQuery.refetch();
						}}
					/>
				) : !applicationsQuery.data || applicationsQuery.data.length === 0 ? (
					<EmptyState
						title="No membership applications found"
						description="Applications submitted from the public home page will appear here."
					/>
				) : (
					<div className="space-y-3">
						{applicationsQuery.data.map((app) => (
							<Card
								key={app.id}
								className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"
							>
								<div className="space-y-1.5">
									<div className="flex flex-wrap items-center gap-2">
										<span className="font-semibold text-ink-primary">
											{app.fullName}
										</span>
										<span className="font-mono text-xs text-ink-secondary">
											{app.email}
										</span>
										<StatusBadge tone={statusTone(app.status)}>
											{app.status}
										</StatusBadge>
									</div>
									<p className="text-xs text-ink-secondary">
										Track: <strong>{app.interestCategory}</strong> -{" "}
										{app.interestSubCategory}
										{app.enrollmentNumber
											? ` · Enrollment: ${app.enrollmentNumber}`
											: ""}
										{app.department ? ` · ${app.department}` : ""}
										{app.yearOfStudy ? ` (Year ${app.yearOfStudy})` : ""}
									</p>
									{app.statement ? (
										<p className="text-sm text-ink-primary">{app.statement}</p>
									) : null}
									{app.reviewNote ? (
										<p className="text-xs text-ink-muted">
											Review note: {app.reviewNote}
										</p>
									) : null}
									<p className="text-xs text-ink-muted tabular-nums">
										Submitted {formatDateTime(app.createdAt)}
									</p>
								</div>

								{app.status === "pending" ? (
									<div className="flex shrink-0 items-center gap-2">
										<Button
											size="sm"
											onClick={() => {
												setReviewTarget(app);
												setReviewAction("approved");
												setReviewNote("");
											}}
										>
											<Check className="h-4 w-4" aria-hidden="true" />
											Accept
										</Button>
										<Button
											size="sm"
											variant="danger"
											onClick={() => {
												setReviewTarget(app);
												setReviewAction("rejected");
												setReviewNote("");
											}}
										>
											<X className="h-4 w-4" aria-hidden="true" />
											Reject
										</Button>
									</div>
								) : null}
							</Card>
						))}
					</div>
				)
			) : (
				<div className="space-y-4">
					<Card>
						<h2 className="mb-3 text-base font-semibold text-ink-primary">
							Add Approved Email
						</h2>
						<form
							className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end"
							onSubmit={(e) => {
								e.preventDefault();
								addWhitelistMutation.mutate({
									email: whitelistEmailInput,
									...(whitelistNoteInput.trim()
										? { note: whitelistNoteInput.trim() }
										: {}),
								});
							}}
						>
							<Input
								label="Email Address"
								type="email"
								placeholder="you@example.com"
								value={whitelistEmailInput}
								onChange={(e) => {
									setWhitelistEmailInput(e.target.value);
								}}
								required
							/>
							<Input
								label="Note"
								placeholder="Batch / core onboarding"
								value={whitelistNoteInput}
								onChange={(e) => {
									setWhitelistNoteInput(e.target.value);
								}}
							/>
							<Button type="submit" loading={addWhitelistMutation.isPending}>
								<Plus className="h-4 w-4" aria-hidden="true" />
								Add Approved Email
							</Button>
						</form>
					</Card>

					{whitelistQuery.isLoading ? (
						<LoadingSkeleton rows={3} />
					) : whitelistQuery.isError ? (
						<ErrorBanner
							message={
								whitelistQuery.error instanceof ApiClientError
									? whitelistQuery.error.message
									: "Couldn't load approved emails. Please try again."
							}
							onRetry={() => {
								void whitelistQuery.refetch();
							}}
						/>
					) : !whitelistQuery.data || whitelistQuery.data.length === 0 ? (
						<EmptyState
							title="No approved emails yet"
							description="Approve a membership application or add an email manually above."
						/>
					) : (
						<div className="space-y-2">
							{whitelistQuery.data.map((entry) => (
								<Card
									key={entry.id}
									className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
								>
									<div>
										<div className="flex flex-wrap items-center gap-2">
											<span className="font-mono text-sm font-medium text-ink-primary">
												{entry.email}
											</span>
											<StatusBadge
												tone={
													entry.source === "application" ? "info" : "neutral"
												}
											>
												{entry.source}
											</StatusBadge>
											<StatusBadge tone={entry.usedAt ? "success" : "warning"}>
												{entry.usedAt ? "Registered" : "Pending Signup"}
											</StatusBadge>
										</div>
										{entry.note ? (
											<p className="mt-1 text-xs text-ink-secondary">
												{entry.note}
											</p>
										) : null}
									</div>
									{!entry.usedAt ? (
										<Button
											size="sm"
											variant="danger"
											loading={removeWhitelistMutation.isPending}
											onClick={() => {
												setRemoveWhitelistTarget(entry);
											}}
										>
											<Trash2 className="h-4 w-4" aria-hidden="true" />
											Remove
										</Button>
									) : null}
								</Card>
							))}
						</div>
					)}
				</div>
			)}

			<Modal
				open={reviewTarget !== null}
				onClose={() => {
					setReviewTarget(null);
				}}
				confirmOnClose
				hasUnsavedChanges={Boolean(reviewNote.trim())}
				title={
					reviewAction === "approved"
						? "Approve Applicant"
						: "Reject Membership Application"
				}
			>
				{reviewTarget ? (
					<div className="space-y-4">
						<p className="text-sm text-ink-secondary">
							{reviewAction === "approved" ? (
								<>
									Approving <strong>{reviewTarget.fullName}</strong> will add{" "}
									<code className="font-mono">{reviewTarget.email}</code> to the
									approved emails list and send them an invite link.
								</>
							) : (
								<>
									Rejecting <strong>{reviewTarget.fullName}</strong> (
									<code className="font-mono">{reviewTarget.email}</code>) will
									mark this application as rejected.
								</>
							)}
						</p>
						<Input
							label="Review Note"
							placeholder="Optional feedback or internal note"
							value={reviewNote}
							onChange={(e) => {
								setReviewNote(e.target.value);
							}}
						/>
						<div className="flex justify-end gap-2">
							<ModalCancelButton
								fallbackClose={() => {
									setReviewTarget(null);
								}}
							/>
							<Button
								variant={reviewAction === "rejected" ? "danger" : "primary"}
								loading={reviewMutation.isPending}
								onClick={() => {
									reviewMutation.mutate({
										id: reviewTarget.id,
										status: reviewAction,
										...(reviewNote.trim()
											? { reviewNote: reviewNote.trim() }
											: {}),
									});
								}}
							>
								{reviewAction === "approved"
									? "Confirm Approval"
									: "Confirm Rejection"}
							</Button>
						</div>
					</div>
				) : null}
			</Modal>

			<ConfirmDialog
				open={removeWhitelistTarget !== null}
				title={
					removeWhitelistTarget
						? `Remove "${removeWhitelistTarget.email}"?`
						: "Remove approved email?"
				}
				description="Removing this email from the approved list prevents them from signing up with this invite."
				confirmLabel="Remove Email"
				loadingLabel="Removing..."
				loading={removeWhitelistMutation.isPending}
				onCancel={() => {
					setRemoveWhitelistTarget(null);
				}}
				onConfirm={() => {
					if (removeWhitelistTarget) {
						removeWhitelistMutation.mutate(removeWhitelistTarget.id);
					}
				}}
			/>
		</div>
	);
}
