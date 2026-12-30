import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type {
	AttendanceDto,
	EventDto,
	EventRegistrationDto,
	EventStatus,
} from "@iot-club/shared";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { apiRequest, toApiErrorState } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatRelativeDeadlineCue } from "../../lib/countdown";
import { CopyButton } from "../../components/ui/CopyButton";
import { OfflineBanner } from "../../components/ui/OfflineBanner";
import {
	Button,
	ErrorBanner,
	Input,
	LoadingSkeleton,
	Modal,
} from "../../components/ui/Primitives";
import { EventParticipationModal } from "./EventParticipationForm";
import {
	MemberQrTicketCard,
	type QrScanFeedback,
} from "./components/QrCheckInPanel";
import { EventDetailMetadataCard } from "./components/EventDetailMetadataCard";
import { EventDetailStaffSection } from "./components/EventDetailStaffSection";
import { EventModals } from "./components/EventModals";
import { PaymentVerificationModals } from "./components/PaymentVerificationModal";
import { useEventDetailActions } from "./hooks/useEventDetailActions";

export function EventDetailPage() {
	const { id } = useParams<{ id: string }>();
	const { user } = useAuth();
	const [revokeTarget, setRevokeTarget] = useState<{
		userId: string;
		name: string;
	} | null>(null);
	const [revokeReason, setRevokeReason] = useState("");
	const [walkInUserId, setWalkInUserId] = useState("");
	const [cancelReason, setCancelReason] = useState("");
	const [cancelModalOpen, setCancelModalOpen] = useState(false);
	const [deleteDraftModalOpen, setDeleteDraftModalOpen] = useState(false);
	const [pendingEventStatus, setPendingEventStatus] = useState<EventStatus | null>(null);
	const [participateOpen, setParticipateOpen] = useState(false);
	const [qrTicket, setQrTicket] = useState<{
		qrToken: string;
		expiresAt: string;
	} | null>(null);
	const [qrScanInput, setQrScanInput] = useState("");
	const [qrOutOfWindowToken, setQrOutOfWindowToken] = useState<string | null>(
		null,
	);
	const [scanFeedback, setScanFeedback] = useState<QrScanFeedback | null>(null);
	const [markReasonTarget, setMarkReasonTarget] = useState<{
		userId: string;
		name: string;
	} | null>(null);
	const [markReason, setMarkReason] = useState("");
	const [screenshotTarget, setScreenshotTarget] =
		useState<EventRegistrationDto | null>(null);
	const [rejectPaymentTarget, setRejectPaymentTarget] =
		useState<EventRegistrationDto | null>(null);
	const [rejectPaymentReason, setRejectPaymentReason] = useState("");
	const [holdPaymentTarget, setHoldPaymentTarget] =
		useState<EventRegistrationDto | null>(null);
	const [holdPaymentNote, setHoldPaymentNote] = useState("");
	const [editModalOpen, setEditModalOpen] = useState(false);

	const eventQuery = useQuery({
		queryKey: ["event", id],
		queryFn: async () => {
			const res = await apiRequest<EventDto>(`/events/${id ?? ""}`);
			return res.data;
		},
		enabled: Boolean(id),
	});

	const event = eventQuery.data;
	const isStaffRole = user?.role === "admin" || user?.role === "core";
	const canParticipate = user !== null && !isStaffRole;
	const isStaff =
		user !== null &&
		event !== undefined &&
		(user.role === "admin" ||
			user.role === "core" ||
			event.coOrganizers.includes(user.id));

	const myRegsQuery = useQuery({
		queryKey: ["registrations", "me"],
		queryFn: async () => {
			const res = await apiRequest<EventRegistrationDto[]>("/registrations/me");
			return res.data;
		},
		enabled: canParticipate,
	});

	const rosterQuery = useQuery({
		queryKey: ["event", id, "registrations"],
		queryFn: async () => {
			const res = await apiRequest<EventRegistrationDto[]>(
				`/events/${id ?? ""}/registrations`,
			);
			return res.data;
		},
		enabled: isStaff && Boolean(id),
	});

	const attendanceQuery = useQuery({
		queryKey: ["event", id, "attendance"],
		queryFn: async () => {
			const res = await apiRequest<AttendanceDto[]>(
				`/events/${id ?? ""}/attendance`,
			);
			return res.data;
		},
		enabled: isStaff && Boolean(id),
	});

	const canManageBanner =
		user !== null && (user.role === "admin" || user.role === "core");

	const {
		invalidateEventQueries,
		registerMutation,
		cancelRegMutation,
		transitionMutation,
		deleteMutation,
		updateEventMutation,
		markAttendanceMutation,
		walkInMutation,
		revokeAttendanceMutation,
		verifyPaymentMutation,
		resendConfirmationMutation,
		qrTicketMutation,
		qrCheckInMutation,
		handleCsvExport,
	} = useEventDetailActions({
		id,
		eventSlug: event?.slug,
		roster: rosterQuery.data,
		cancelReason,
		setCancelModalOpen,
		setCancelReason,
		setPendingEventStatus,
		setEditModalOpen,
		setMarkReasonTarget,
		setMarkReason,
		setWalkInUserId,
		setRevokeTarget,
		setRevokeReason,
		setRejectPaymentTarget,
		setRejectPaymentReason,
		setHoldPaymentTarget,
		setHoldPaymentNote,
		setQrTicket,
		setQrScanInput,
		setQrOutOfWindowToken,
		setScanFeedback,
	});

	if (eventQuery.isLoading) {
		return <LoadingSkeleton rows={4} />;
	}

	if (eventQuery.isError || !event) {
		const loadError = toApiErrorState(
			eventQuery.error,
			"Event could not be loaded.",
		);
		return (
			<ErrorBanner
				message={loadError.message}
				requestId={loadError.requestId}
				onRetry={() => {
					void eventQuery.refetch();
				}}
			/>
		);
	}

	const activeRegistration = (myRegsQuery.data ?? []).find(
		(r) =>
			r.eventId === event.id &&
			(r.status === "confirmed" || r.status === "waitlisted"),
	);

	const presentUserIds = new Set(
		(attendanceQuery.data ?? [])
			.filter((a) => a.status === "present")
			.map((a) => a.userId),
	);

	return (
		<div className="space-y-6">
			<OfflineBanner />
			<div className="flex flex-wrap items-center justify-between gap-2">
				<Link
					to="/dashboard/events"
					className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary hover:text-ink-primary"
				>
					<ArrowLeft className="h-4 w-4" aria-hidden="true" />
					Back to Events
				</Link>
				<div className="flex items-center gap-2 text-xs text-ink-muted">
					<span className="font-mono">/events/{event.slug}</span>
					<CopyButton
						value={`${window.location.origin}/events/${event.slug}`}
						label="Copy shareable event link"
					/>
					<a
						href={`/events/${event.slug}`}
						target="_blank"
						rel="noopener noreferrer"
						aria-label="Open public page"
						title="Open public page"
						className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-line bg-subtle text-ink-secondary transition-colors hover:border-line-strong hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
					>
						<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
					</a>
					<span>{formatRelativeDeadlineCue(event.registrationClosesAt, "closes")}</span>
				</div>
			</div>

			<EventDetailMetadataCard
				event={event}
				user={user}
				canParticipate={canParticipate}
				isStaffRole={isStaffRole}
				activeRegistration={activeRegistration}
				qrTicketPending={qrTicketMutation.isPending}
				registerPending={registerMutation.isPending}
				onGetQrTicket={() => {
					qrTicketMutation.mutate();
				}}
				onOpenCancel={() => {
					setCancelModalOpen(true);
				}}
				onOpenParticipate={() => {
					setParticipateOpen(true);
				}}
			/>

			{qrTicket ? (
				<MemberQrTicketCard
					qrTicket={qrTicket}
					eventTitle={event.title}
					attendeeName={user?.fullName}
					registrationStatus={activeRegistration?.status}
					checkedIn={Boolean(activeRegistration?.qrTokenUsedAt)}
				/>
			) : null}

			{isStaff ? (
				<EventDetailStaffSection
					event={event}
					userRole={user.role}
					canManageBanner={canManageBanner}
					isStaffRole={isStaffRole}
					transitionPending={transitionMutation.isPending}
					deletePending={deleteMutation.isPending}
					roster={rosterQuery.data}
					rosterLoading={rosterQuery.isLoading}
					presentUserIds={presentUserIds}
					qrScanInput={qrScanInput}
					setQrScanInput={setQrScanInput}
					qrCheckingIn={qrCheckInMutation.isPending}
					scanFeedback={scanFeedback}
					outOfWindowToken={qrOutOfWindowToken}
					onCancelOutOfWindow={() => {
						setQrOutOfWindowToken(null);
						setScanFeedback(null);
					}}
					onQrCheckIn={(token, reason) => {
						setScanFeedback(null);
						qrCheckInMutation.mutate(
							reason ? { qrToken: token, reason } : { qrToken: token },
						);
					}}
					verifyPaymentPending={verifyPaymentMutation.isPending}
					resendConfirmationPending={resendConfirmationMutation.isPending}
					onConfirmPayment={(registrationId) => {
						verifyPaymentMutation.mutate({
							registrationId,
							action: "confirm",
						});
					}}
					onOpenRejectPayment={(reg) => {
						setRejectPaymentTarget(reg);
						setRejectPaymentReason("");
					}}
					onOpenHoldPayment={(reg) => {
						setHoldPaymentTarget(reg);
						setHoldPaymentNote(reg.adminNote ?? "");
					}}
					onResendConfirmation={(registrationId) => {
						resendConfirmationMutation.mutate(registrationId);
					}}
					onPreviewScreenshot={setScreenshotTarget}
					walkInUserId={walkInUserId}
					setWalkInUserId={setWalkInUserId}
					walkInPending={walkInMutation.isPending}
					onWalkIn={(userId) => {
						walkInMutation.mutate(userId);
					}}
					onCsvExport={handleCsvExport}
					markingAttendance={markAttendanceMutation.isPending}
					onMarkPresent={(userId) => {
						markAttendanceMutation.mutate({ userId });
					}}
					onOpenRevoke={setRevokeTarget}
					onOpenEdit={() => {
						setEditModalOpen(true);
					}}
					onPendingStatus={setPendingEventStatus}
					onOpenDeleteDraft={() => {
						setDeleteDraftModalOpen(true);
					}}
				/>
			) : null}

			<EventModals
				event={event}
				canManageBanner={canManageBanner}
				cancelModalOpen={cancelModalOpen}
				setCancelModalOpen={setCancelModalOpen}
				cancelReason={cancelReason}
				setCancelReason={setCancelReason}
				cancellingReg={cancelRegMutation.isPending}
				onConfirmCancel={() => {
					cancelRegMutation.mutate();
				}}
				revokeTarget={revokeTarget}
				setRevokeTarget={setRevokeTarget}
				revokeReason={revokeReason}
				setRevokeReason={setRevokeReason}
				revokingAttendance={revokeAttendanceMutation.isPending}
				onConfirmRevoke={(payload) => {
					revokeAttendanceMutation.mutate(payload);
				}}
				editModalOpen={editModalOpen}
				setEditModalOpen={setEditModalOpen}
				updatingEvent={updateEventMutation.isPending}
				onConfirmEdit={(payload) => {
					updateEventMutation.mutate(payload);
				}}
				onBannerUpdated={() => {
					invalidateEventQueries();
				}}
			/>

			<PaymentVerificationModals
				screenshotTarget={screenshotTarget}
				onCloseScreenshot={() => {
					setScreenshotTarget(null);
				}}
				onPrevScreenshot={(() => {
					if (!screenshotTarget || !rosterQuery.data) return undefined;
					const withProof = rosterQuery.data.filter(
						(r) => Boolean(r.paymentScreenshotUrl),
					);
					const idx = withProof.findIndex((r) => r.id === screenshotTarget.id);
					if (idx <= 0) return undefined;
					return () => {
						const prev = withProof[idx - 1];
						if (prev) setScreenshotTarget(prev);
					};
				})()}
				onNextScreenshot={(() => {
					if (!screenshotTarget || !rosterQuery.data) return undefined;
					const withProof = rosterQuery.data.filter(
						(r) => Boolean(r.paymentScreenshotUrl),
					);
					const idx = withProof.findIndex((r) => r.id === screenshotTarget.id);
					if (idx < 0 || idx >= withProof.length - 1) return undefined;
					return () => {
						const next = withProof[idx + 1];
						if (next) setScreenshotTarget(next);
					};
				})()}
				rejectTarget={rejectPaymentTarget}
				rejectReason={rejectPaymentReason}
				setRejectReason={setRejectPaymentReason}
				actionPending={verifyPaymentMutation.isPending}
				onCloseReject={() => {
					setRejectPaymentTarget(null);
					setRejectPaymentReason("");
				}}
				onConfirmReject={(registrationId, rejectionReason) => {
					verifyPaymentMutation.mutate({
						registrationId,
						action: "reject",
						rejectionReason,
					});
				}}
				holdTarget={holdPaymentTarget}
				holdNote={holdPaymentNote}
				setHoldNote={setHoldPaymentNote}
				onCloseHold={() => {
					setHoldPaymentTarget(null);
					setHoldPaymentNote("");
				}}
				onConfirmHold={(registrationId, adminNote) => {
					verifyPaymentMutation.mutate({
						registrationId,
						action: "flag_hold",
						...(adminNote ? { adminNote } : {}),
					});
				}}
			/>

			<Modal
				open={markReasonTarget !== null}
				onClose={() => {
					setMarkReasonTarget(null);
					setMarkReason("");
				}}
				confirmOnClose
				hasUnsavedChanges={Boolean(markReason.trim())}
				title="Out-of-Window Mark Present"
			>
				<div className="space-y-4">
					<p className="text-sm text-ink-secondary">
						Marking{" "}
						<strong className="text-ink-primary">
							{markReasonTarget?.name}
						</strong>{" "}
						present outside the standard check-in window requires an admin
						reason.
					</p>
					<Input
						label="Reason (min 3 characters)"
						placeholder="e.g., Late arrival verified by organizer"
						value={markReason}
						onChange={(e) => {
							setMarkReason(e.target.value);
						}}
					/>
					<div className="flex justify-end gap-2">
						<Button
							variant="secondary"
							onClick={() => {
								setMarkReasonTarget(null);
								setMarkReason("");
							}}
						>
							Cancel
						</Button>
						<Button
							disabled={markReason.trim().length < 3}
							loading={markAttendanceMutation.isPending}
							onClick={() => {
								if (markReasonTarget) {
									markAttendanceMutation.mutate({
										userId: markReasonTarget.userId,
										reason: markReason.trim(),
									});
								}
							}}
						>
							Confirm Mark Present
						</Button>
					</div>
				</div>
			</Modal>

			<Modal
				open={pendingEventStatus !== null}
				onClose={() => {
					setPendingEventStatus(null);
				}}
				title={`Confirm ${pendingEventStatus?.replace(/_/g, " ") ?? "event"}`}
			>
				<div className="space-y-4">
					<p className="text-sm text-ink-secondary">
						{pendingEventStatus === "cancelled"
							? "Cancel this event? Active registrations will be marked cancelled. You can republish it later."
							: pendingEventStatus === "archived"
								? "Archive this event? It will be removed from the active event list."
								: pendingEventStatus === "published"
									? "Republish this event? Previous registrations will be restored."
									: `Change the event status to ${pendingEventStatus?.replace(/_/g, " ")}?`}
					</p>
					<div className="flex justify-end gap-2">
						<Button
							variant="secondary"
							onClick={() => {
								setPendingEventStatus(null);
							}}
						>
							Keep Event
						</Button>
						<Button
							variant={
								pendingEventStatus === "cancelled" ||
								pendingEventStatus === "archived"
									? "danger"
									: "primary"
							}
							loading={transitionMutation.isPending}
							onClick={() => {
								if (pendingEventStatus) {
									transitionMutation.mutate(pendingEventStatus);
								}
							}}
						>
							Confirm
						</Button>
					</div>
				</div>
			</Modal>

			<EventParticipationModal
				event={event}
				open={participateOpen}
				onClose={() => {
					setParticipateOpen(false);
				}}
			/>

			<Modal
				open={deleteDraftModalOpen}
				onClose={() => {
					setDeleteDraftModalOpen(false);
				}}
				title="Delete Draft Event"
			>
				<div className="space-y-4">
					<p className="text-sm text-ink-secondary">
						This permanently deletes the draft event and cannot be undone.
					</p>
					<div className="flex justify-end gap-2">
						<Button
							variant="secondary"
							onClick={() => {
								setDeleteDraftModalOpen(false);
							}}
						>
							Cancel
						</Button>
						<Button
							variant="danger"
							loading={deleteMutation.isPending}
							onClick={() => {
								deleteMutation.mutate();
							}}
						>
							Confirm Delete Draft
						</Button>
					</div>
				</div>
			</Modal>
		</div>
	);
}
