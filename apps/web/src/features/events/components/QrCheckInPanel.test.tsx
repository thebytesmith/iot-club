import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { HackathonTeamsPanel } from "../../hackathons/components/HackathonTeamsPanel";
import { MemberQrTicketCard, QrCheckInPanel } from "./QrCheckInPanel";

describe("QR Ticket Display, Camera Scanner & Admin UI Guards", () => {
	it("renders a real SVG QR code on a white background and hides the raw token behind a fallback toggle", async () => {
		const user = userEvent.setup();
		const token = "signed-qr-token-payload-1234567890abcdef";

		render(
			<MemberQrTicketCard
				qrTicket={{
					qrToken: token,
					expiresAt: new Date(Date.now() + 3600_000).toISOString(),
				}}
				eventTitle="Embedded Systems Lab"
				attendeeName="Aarav Mehta"
				registrationStatus="confirmed"
				checkedIn={false}
			/>,
		);

		const qrContainer = screen.getByTestId("qr-code-container");
		expect(qrContainer.style.backgroundColor).toBe("var(--bg-qr-canvas)");
		expect(qrContainer.querySelector("svg")).not.toBeNull();
		expect(screen.getByText("Ready to scan")).toBeInTheDocument();
		expect(screen.getByText("Aarav Mehta")).toBeInTheDocument();

		// Raw token is hidden by default
		expect(screen.queryByText(token)).not.toBeInTheDocument();

		// Clicking manual fallback reveals it
		await user.click(
			screen.getByRole("button", { name: /view code/i }),
		);
		expect(screen.getByText(token)).toBeInTheDocument();
	});

	it("renders camera scan control, manual fallback, and inline scan feedback in QrCheckInPanel", () => {
		render(
			<QrCheckInPanel
				qrScanInput=""
				setQrScanInput={vi.fn()}
				checkingIn={false}
				onCheckIn={vi.fn()}
				scanFeedback={{
					type: "success",
					message: "Aarav Mehta - Marked present",
					timestamp: new Date().toISOString(),
				}}
			/>,
		);

		expect(
			screen.getByRole("button", { name: /scan qr with camera/i }),
		).toBeInTheDocument();
		expect(
			screen.getByLabelText(/event check-in code/i),
		).toBeInTheDocument();
		expect(
			screen.getByText("Aarav Mehta - Marked present"),
		).toBeInTheDocument();
	});

	it("hides hackathon team creation for admin users while showing it to eligible members", () => {
		const baseProps = {
			hackathonStatus: "registration_open" as const,
			tracks: ["Embedded"],
			requiresPayment: false,
			teams: [],
			myTeam: undefined,
			isMyTeamLeader: false,
			isJudge: false,
			currentUserId: "u-1",
			users: [],
			teamName: "",
			setTeamName: vi.fn(),
			teamTrack: "",
			setTeamTrack: vi.fn(),
			projectType: "" as const,
			setProjectType: vi.fn(),
			needsPowerSocket: false,
			setNeedsPowerSocket: vi.fn(),
			leaderForm: {
				fullName: "Test Leader",
				enrollmentNumber: "23BT001",
				email: "leader@iot.edu",
				phone: "9876543210",
				college: "",
				department: "",
				branch: "",
				year: "",
			},
			setLeaderForm: vi.fn(),
			rosterRows: [],
			setRosterRows: vi.fn(),
			utrNumber: "",
			setUtrNumber: vi.fn(),
			nonRefundableAccepted: false,
			setNonRefundableAccepted: vi.fn(),
			screenshotFile: null,
			compressingScreenshot: false,
			onSelectScreenshot: vi.fn(),
			resubmitUtr: "",
			setResubmitUtr: vi.fn(),
			resubmitScreenshotFile: null,
			compressingResubmit: false,
			onSelectResubmitScreenshot: vi.fn(),
			resubmittingPayment: false,
			onResubmitPayment: vi.fn(),
			creatingTeam: false,
			registeringTeam: false,
			checkingInMemberId: null,
			onCreateTeam: vi.fn(),
			onRegisterTeam: vi.fn(),
			onCheckInMember: vi.fn(),
		};

		const { rerender } = render(
			<HackathonTeamsPanel {...baseProps} isAdmin={true} />,
		);
		expect(screen.queryByLabelText(/team name/i)).not.toBeInTheDocument();

		rerender(<HackathonTeamsPanel {...baseProps} isAdmin={false} />);
		expect(screen.getByLabelText(/team name/i)).toBeInTheDocument();
	});

	it("shows conditional out-of-window reason input only when outOfWindowToken is set", async () => {
		const { fireEvent } = await import("@testing-library/react");
		const onCheckIn = vi.fn();
		const onCancelOutOfWindow = vi.fn();

		const { rerender } = render(
			<QrCheckInPanel
				qrScanInput="tok_1234567890abcdef"
				setQrScanInput={vi.fn()}
				checkingIn={false}
				onCheckIn={onCheckIn}
				outOfWindowToken={null}
				onCancelOutOfWindow={onCancelOutOfWindow}
			/>,
		);

		expect(
			screen.queryByLabelText(/out-of-window check-in reason/i),
		).not.toBeInTheDocument();

		rerender(
			<QrCheckInPanel
				qrScanInput="tok_1234567890abcdef"
				setQrScanInput={vi.fn()}
				checkingIn={false}
				onCheckIn={onCheckIn}
				outOfWindowToken="tok_1234567890abcdef"
				onCancelOutOfWindow={onCancelOutOfWindow}
			/>,
		);

		const reasonInput = screen.getByLabelText(/out-of-window check-in reason/i);
		expect(reasonInput).toBeInTheDocument();
		fireEvent.change(reasonInput, {
			target: { value: "Late arrival verified" },
		});
		fireEvent.click(
			screen.getByRole("button", { name: /submit with reason/i }),
		);
		expect(onCheckIn).toHaveBeenCalledWith(
			"tok_1234567890abcdef",
			"Late arrival verified",
		);

		fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
		expect(onCancelOutOfWindow).toHaveBeenCalled();
	});
});
