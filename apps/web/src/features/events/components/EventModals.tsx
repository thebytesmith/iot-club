import type { EventDto } from "@iot-club/shared";
import { Button, Input, Modal } from "../../../components/ui/Primitives";
import { EventEditModal } from "./EventEditModal";

export function EventModals({
	event,
	canManageBanner,
	cancelModalOpen,
	setCancelModalOpen,
	cancelReason,
	setCancelReason,
	cancellingReg,
	onConfirmCancel,
	revokeTarget,
	setRevokeTarget,
	revokeReason,
	setRevokeReason,
	revokingAttendance,
	onConfirmRevoke,
	editModalOpen,
	setEditModalOpen,
	updatingEvent,
	onConfirmEdit,
	onBannerUpdated,
}: {
	event: EventDto;
	canManageBanner: boolean;
	cancelModalOpen: boolean;
	setCancelModalOpen: (v: boolean) => void;
	cancelReason: string;
	setCancelReason: (v: string) => void;
	cancellingReg: boolean;
	onConfirmCancel: () => void;
	revokeTarget: { userId: string; name: string } | null;
	setRevokeTarget: (v: { userId: string; name: string } | null) => void;
	revokeReason: string;
	setRevokeReason: (v: string) => void;
	revokingAttendance: boolean;
	onConfirmRevoke: (payload: { userId: string; reason: string }) => void;
	editModalOpen: boolean;
	setEditModalOpen: (v: boolean) => void;
	updatingEvent: boolean;
	onConfirmEdit: (payload: Record<string, unknown>) => void;
	onBannerUpdated: () => void;
}) {
	return (
		<>
			<Modal
				open={cancelModalOpen}
				onClose={() => {
					setCancelModalOpen(false);
				}}
				confirmOnClose
				hasUnsavedChanges={Boolean(cancelReason.trim())}
				title="Cancel Registration"
			>
				<div className="space-y-4">
					<p className="text-sm text-ink-secondary">
						Cancelling your seat may promote a waitlisted member immediately.
					</p>
					<Input
						label="Reason"
						value={cancelReason}
						onChange={(e) => {
							setCancelReason(e.target.value);
						}}
					/>
					<div className="flex justify-end gap-2">
						<Button
							variant="secondary"
							onClick={() => {
								setCancelModalOpen(false);
							}}
						>
							Keep Seat
						</Button>
						<Button
							variant="danger"
							loading={cancellingReg}
							onClick={onConfirmCancel}
						>
							Confirm Cancellation
						</Button>
					</div>
				</div>
			</Modal>

			<Modal
				open={revokeTarget !== null}
				onClose={() => {
					setRevokeTarget(null);
				}}
				confirmOnClose
				hasUnsavedChanges={Boolean(revokeReason.trim())}
				title="Revoke Attendance"
			>
				<div className="space-y-4">
					<p className="text-sm text-ink-secondary">
						Provide a reason for revoking attendance for{" "}
						<strong className="text-ink-primary">{revokeTarget?.name}</strong>.
					</p>
					<Input
						label="Revoke reason"
						value={revokeReason}
						onChange={(e) => {
							setRevokeReason(e.target.value);
						}}
						placeholder="e.g., Marked wrong participant"
					/>
					<div className="flex justify-end gap-2">
						<Button
							variant="secondary"
							onClick={() => {
								setRevokeTarget(null);
							}}
						>
							Cancel
						</Button>
						<Button
							variant="danger"
							disabled={revokeReason.trim().length < 3}
							loading={revokingAttendance}
							onClick={() => {
								if (revokeTarget) {
									onConfirmRevoke({
										userId: revokeTarget.userId,
										reason: revokeReason.trim(),
									});
								}
							}}
						>
							Confirm Revoke
						</Button>
					</div>
				</div>
			</Modal>

			<EventEditModal
				event={event}
				canManageBanner={canManageBanner}
				open={editModalOpen}
				onClose={() => {
					setEditModalOpen(false);
				}}
				updatingEvent={updatingEvent}
				onConfirmEdit={onConfirmEdit}
				onBannerUpdated={onBannerUpdated}
			/>
		</>
	);
}
