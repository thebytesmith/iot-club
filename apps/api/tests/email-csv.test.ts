import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";
import { EventRegistrationModel } from "../src/db/models/event-registration.model.js";
import { EventModel } from "../src/db/models/event.model.js";
import {
	HackathonModel,
	HackathonTeamMemberModel,
	HackathonTeamModel,
} from "../src/db/models/hackathon.model.js";
import { MembershipApplicationModel } from "../src/db/models/membership-application.model.js";
import { PointTransactionModel } from "../src/db/models/point-transaction.model.js";
import { escapeCsvCell } from "../src/lib/csv.js";
import {
	emailService,
	escapeHtml,
	setEmailTestTransport,
	type BrevoEmailPayload,
} from "../src/services/email.service.js";
import {
	clearTestDatabase,
	createTestContext,
	createUserAndLogin,
	destroyTestContext,
	type TestContext,
} from "./helpers/test-setup.js";

describe("Brevo EmailService & Direct-Download CSV Exports", () => {
	let ctx: TestContext;
	const capturedBrevo: Array<{
		payload: BrevoEmailPayload;
		headers: Record<string, string>;
	}> = [];

	beforeAll(async () => {
		const realSendMail = emailService.sendMail.bind(emailService);
		ctx = await createTestContext();
		emailService.sendMail = realSendMail;
		process.env["EMAIL_ENABLED"] = "true";
		process.env["BREVO_API_KEY"] = "brevo-test-api-key-001";
		process.env["EMAIL_FROM_ADDRESS"] = "club@iotclub.test";
		process.env["EMAIL_FROM_NAME"] = "IoT Club";
		loadEnv(true);
	});

	afterAll(async () => {
		setEmailTestTransport(null);
		await destroyTestContext(ctx);
	});

	beforeEach(async () => {
		await clearTestDatabase(ctx);
		capturedBrevo.length = 0;
		setEmailTestTransport((payload, headers) => {
			capturedBrevo.push({ payload, headers });
		});
	});

	it("escapes HTML special characters and builds exact Brevo payload & api-key header", async () => {
		expect(escapeHtml(`<script>alert("x" & 'y')</script>`)).toBe(
			"&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;",
		);

		await emailService.sendMail({
			to: "alice@iotclub.test",
			toName: "Alice",
			subject: "Test Subject",
			text: "Plain fallback",
			html: `<p>${escapeHtml("<Alice & Bob>")}</p>`,
		});

		expect(capturedBrevo).toHaveLength(1);
		const call = capturedBrevo[0];
		expect(call?.headers["api-key"]).toBe("brevo-test-api-key-001");
		expect(call?.headers["content-type"]).toBe("application/json");
		expect(call?.headers["accept"]).toBe("application/json");
		expect(call?.payload).toEqual({
			sender: { name: "IoT Club", email: "club@iotclub.test" },
			to: [{ email: "alice@iotclub.test", name: "Alice" }],
			subject: "Test Subject",
			htmlContent: "<p>&lt;Alice &amp; Bob&gt;</p>",
			textContent: "Plain fallback",
		});
	});

	it("sends Brevo email on membership approval (with escaped HTML) and sends NO email on rejection", async () => {
		const admin = await createUserAndLogin(ctx.app, {
			fullName: "Admin User",
			email: "admin@iotclub.test",
			role: "admin",
		});

		const approvedApp = await MembershipApplicationModel.create({
			fullName: "Eve <script>Test</script>",
			email: "eve@iotclub.test",
			enrollmentNumber: "DE2509001",
			department: "ECE",
			yearOfStudy: 2,
			yearOfStudyAcademicYear: 2026,
			interestCategory: "Tech",
			interestSubCategory: "Embedded Systems",
			statement: "I want to build embedded IoT nodes with the club.",
			agreedToGuidelines: true,
			status: "pending",
		});

		const rejectedApp = await MembershipApplicationModel.create({
			fullName: "Mallory Reject",
			email: "mallory@iotclub.test",
			enrollmentNumber: "DE2509002",
			department: "CSE",
			yearOfStudy: 2,
			yearOfStudyAcademicYear: 2026,
			interestCategory: "Tech",
			interestSubCategory: "Embedded Systems",
			statement: "I want to build embedded IoT nodes with the club.",
			agreedToGuidelines: true,
			status: "pending",
		});

		const approveRes = await request(ctx.app)
			.post(
				`/api/v1/membership/applications/${approvedApp._id.toString()}/review`,
			)
			.set("Authorization", `Bearer ${admin.accessToken}`)
			.send({ status: "approved" });
		expect(approveRes.status).toBe(200);

		expect(capturedBrevo).toHaveLength(1);
		expect(capturedBrevo[0]?.payload.to[0]?.email).toBe("eve@iotclub.test");
		expect(capturedBrevo[0]?.payload.htmlContent).toContain("/register?token=");
		expect(capturedBrevo[0]?.payload.htmlContent).toContain(
			"Eve &lt;script&gt;Test&lt;/script&gt;",
		);
		expect(capturedBrevo[0]?.payload.htmlContent).not.toContain("<script>");

		const rejectRes = await request(ctx.app)
			.post(
				`/api/v1/membership/applications/${rejectedApp._id.toString()}/review`,
			)
			.set("Authorization", `Bearer ${admin.accessToken}`)
			.send({ status: "rejected", reviewNote: "Incomplete statement" });
		expect(rejectRes.status).toBe(200);

		// Still only 1 email total - rejection must never send an email.
		expect(capturedBrevo).toHaveLength(1);
	});

	it("sends Brevo email on password reset", async () => {
		await createUserAndLogin(ctx.app, {
			fullName: "Reset User",
			email: "reset@iotclub.test",
			role: "member",
		});

		const res = await request(ctx.app)
			.post("/api/v1/auth/forgot-password")
			.send({ email: "reset@iotclub.test" });
		expect(res.status).toBe(202);

		expect(capturedBrevo).toHaveLength(1);
		expect(capturedBrevo[0]?.payload.to[0]?.email).toBe("reset@iotclub.test");
		expect(capturedBrevo[0]?.payload.htmlContent).toContain(
			"/reset-password?token=",
		);
		expect(capturedBrevo[0]?.payload.textContent).toContain(
			"/reset-password?token=",
		);
	});

	it("sends hackathon results_published email ONLY to team leads (deduplicated)", async () => {
		const admin = await createUserAndLogin(ctx.app, {
			fullName: "Hack Admin",
			email: "hackadmin@iotclub.test",
			role: "admin",
		});
		const lead = await createUserAndLogin(ctx.app, {
			fullName: "Team Lead",
			email: "lead@iotclub.test",
			role: "member",
		});
		const teammate = await createUserAndLogin(ctx.app, {
			fullName: "Team Member",
			email: "teammate@iotclub.test",
			role: "member",
		});

		const now = Date.now();
		const hackathon = await HackathonModel.create({
			title: "IoT Hack <2026>",
			slug: "iot-hack-2026",
			description: "Annual campus hardware hackathon.",
			venue: "IoT Lab",
			status: "judging",
			registrationOpensAt: new Date(now - 7200_000),
			registrationClosesAt: new Date(now - 3600_000),
			startsAt: new Date(now - 3600_000),
			endsAt: new Date(now - 1800_000),
			submissionDeadline: new Date(now - 1800_000),
			minTeamSize: 1,
			maxTeamSize: 4,
			rubric: [{ key: "impact", label: "Impact", weight: 100, maxScore: 10 }],
			createdBy: admin.userId,
		});

		const team = await HackathonTeamModel.create({
			hackathonId: hackathon._id,
			name: "Sensor Squad",
			track: "Hardware",
			createdBy: lead.userId,
		});

		await HackathonTeamMemberModel.create([
			{
				hackathonId: hackathon._id,
				teamId: team._id,
				userId: lead.userId,
				role: "leader",
				status: "active",
			},
			{
				hackathonId: hackathon._id,
				teamId: team._id,
				userId: teammate.userId,
				role: "member",
				status: "active",
			},
		]);

		const res = await request(ctx.app)
			.post(`/api/v1/hackathons/${hackathon._id.toString()}/status`)
			.set("Authorization", `Bearer ${admin.accessToken}`)
			.send({ status: "results_published" });
		expect(res.status).toBe(200);

		expect(capturedBrevo).toHaveLength(1);
		expect(capturedBrevo[0]?.payload.to[0]?.email).toBe("lead@iotclub.test");
		expect(capturedBrevo[0]?.payload.htmlContent).toContain(
			"IoT Hack &lt;2026&gt;",
		);
	});

	it("enforces CSV RBAC, RFC 4180 escaping, and formula-injection neutralization on attendance & leaderboard exports", async () => {
		expect(escapeCsvCell("=CMD()")).toBe(`"'=CMD()"`);
		expect(escapeCsvCell("+1+2")).toBe(`"'+1+2"`);
		expect(escapeCsvCell("-10")).toBe(`"'-10"`);
		expect(escapeCsvCell("@SUM(A1)")).toBe(`"'@SUM(A1)"`);
		expect(escapeCsvCell("\tfoo")).toBe(`"'\tfoo"`);
		expect(escapeCsvCell("\rbar")).toBe(`"'\rbar"`);
		expect(escapeCsvCell(`He said "hi", ok`)).toBe(`"He said ""hi"", ok"`);

		const core = await createUserAndLogin(ctx.app, {
			fullName: "Core Staff",
			email: "core.csv@iotclub.test",
			role: "core",
		});
		const member = await createUserAndLogin(ctx.app, {
			fullName: '=HYPERLINK("http://evil", "Click")',
			email: "member.csv@iotclub.test",
			role: "member",
			enrollmentNumber: "DE2509999",
		});
		const participant = await createUserAndLogin(ctx.app, {
			fullName: "Guest User",
			email: "guest.csv@iotclub.test",
			role: "participant",
		});

		const now = Date.now();
		const event = await EventModel.create({
			title: "CSV Export Event",
			slug: "csv-export-event",
			description:
				"Testing CSV export headers and formula injection protection.",
			type: "workshop",
			mode: "in_person",
			venue: "Lab 1",
			status: "published",
			startsAt: new Date(now + 15 * 60_000),
			endsAt: new Date(now + 2 * 3600_000),
			registrationOpensAt: new Date(now - 3600_000),
			registrationClosesAt: new Date(now + 3600_000),
			attendancePoints: 20,
			createdBy: core.userId,
		});

		await EventRegistrationModel.create({
			eventId: event._id,
			userId: member.userId,
			status: "confirmed",
		});

		const markRes = await request(ctx.app)
			.post(`/api/v1/events/${event._id.toString()}/attendance/mark`)
			.set("Authorization", `Bearer ${core.accessToken}`)
			.send({ userId: member.userId });
		expect(markRes.status).toBe(201);

		await PointTransactionModel.create({
			userId: member.userId,
			delta: 15,
			sourceType: "manual_adjustment",
			idempotencyKey: "e2e-csv-manual-1",
			reason: "CSV test points",
			awardedBy: core.userId,
		});

		// RBAC: member & participant must receive 403 on both export endpoints.
		for (const deniedToken of [member.accessToken, participant.accessToken]) {
			const attDenied = await request(ctx.app)
				.get(`/api/v1/events/${event._id.toString()}/attendance/export`)
				.set("Authorization", `Bearer ${deniedToken}`);
			expect(attDenied.status).toBe(403);

			const lbDenied = await request(ctx.app)
				.get("/api/v1/leaderboard/export?range=all_time")
				.set("Authorization", `Bearer ${deniedToken}`);
			expect(lbDenied.status).toBe(403);
		}

		// Core downloads attendance CSV directly.
		const attRes = await request(ctx.app)
			.get(`/api/v1/events/${event._id.toString()}/attendance/export`)
			.set("Authorization", `Bearer ${core.accessToken}`);
		expect(attRes.status).toBe(200);
		expect(attRes.headers["content-type"]).toContain("text/csv");
		expect(attRes.headers["content-disposition"]).toContain("attachment;");
		expect(attRes.text).toContain(
			`"name","email","enrollmentNo","status","checkedInAt","markedBy"`,
		);
		expect(attRes.text).toContain(`"'=HYPERLINK(""http://evil"", ""Click"")"`);

		// Core downloads leaderboard CSV directly.
		const lbRes = await request(ctx.app)
			.get("/api/v1/leaderboard/export?range=all_time")
			.set("Authorization", `Bearer ${core.accessToken}`);
		expect(lbRes.status).toBe(200);
		expect(lbRes.headers["content-type"]).toContain("text/csv");
		expect(lbRes.headers["content-disposition"]).toBe(
			`attachment; filename="leaderboard-all_time.csv"`,
		);
		expect(lbRes.text).toContain(
			`"rank","name","role","totalPoints","eventsAttended","badgesCount"`,
		);
		expect(lbRes.text).toContain(`"'=HYPERLINK(""http://evil"", ""Click"")"`);
	});

	it("sends one-time Brevo emails for payment confirmed, rejected, and flagged_hold transitions", async () => {
		const core = await createUserAndLogin(ctx.app, {
			fullName: "Core Reviewer",
			email: "core-email-pay@iotclub.test",
			role: "core",
		});
		const member = await createUserAndLogin(ctx.app, {
			fullName: "Payer <Test>",
			email: "payer-email@iotclub.test",
			role: "member",
		});

		const now = Date.now();
		const event = await EventModel.create({
			title: "Paid Email Event",
			slug: "paid-email-event",
			description: "Testing Brevo payment status triggers.",
			type: "workshop",
			mode: "in_person",
			venue: "Lab 1",
			startsAt: new Date(now + 86_400_000),
			endsAt: new Date(now + 90_000_000),
			registrationOpensAt: new Date(now - 3_600_000),
			registrationClosesAt: new Date(now + 80_000_000),
			requiresPayment: true,
			feeAmount: 150,
			upiId: "club@upi",
			bankingName: "IoT Club",
			status: "published",
			isPublic: true,
			createdBy: core.userId,
		});

		const reg = await EventRegistrationModel.create({
			eventId: event._id,
			userId: member.userId,
			status: "confirmed",
			paymentStatus: "pending_verification",
			utrNumber: "123456789012",
			paymentScreenshot: {
				url: "https://res.cloudinary.com/test-cloud/image/upload/receipt.png",
				publicId: "iot-club/payments/receipt",
			},
		});

		const holdRes = await request(ctx.app)
			.post(
				`/api/v1/events/${event._id.toString()}/registrations/${reg._id.toString()}/verify-payment`,
			)
			.set("Authorization", `Bearer ${core.accessToken}`)
			.send({ action: "flag_hold", adminNote: "Secondary check" });
		expect(holdRes.status).toBe(200);
		expect(capturedBrevo).toHaveLength(1);

		// Repeat flag_hold -> gated by statusEmailsSent (still 1 email)
		await request(ctx.app)
			.post(
				`/api/v1/events/${event._id.toString()}/registrations/${reg._id.toString()}/verify-payment`,
			)
			.set("Authorization", `Bearer ${core.accessToken}`)
			.send({ action: "flag_hold", adminNote: "Still checking" });
		expect(capturedBrevo).toHaveLength(1);

		const rejectRes = await request(ctx.app)
			.post(
				`/api/v1/events/${event._id.toString()}/registrations/${reg._id.toString()}/verify-payment`,
			)
			.set("Authorization", `Bearer ${core.accessToken}`)
			.send({ action: "reject", rejectionReason: "Blurry <screenshot>" });
		expect(rejectRes.status).toBe(200);
		expect(capturedBrevo).toHaveLength(2);
		expect(capturedBrevo[1]?.payload.htmlContent).toContain(
			"Blurry &lt;screenshot&gt;",
		);
		expect(capturedBrevo[1]?.payload.textContent).toContain(
			"/events/paid-email-event",
		);

		const confirmRes = await request(ctx.app)
			.post(
				`/api/v1/events/${event._id.toString()}/registrations/${reg._id.toString()}/verify-payment`,
			)
			.set("Authorization", `Bearer ${core.accessToken}`)
			.send({ action: "confirm" });
		expect(confirmRes.status).toBe(200);
		expect(capturedBrevo).toHaveLength(3);
		expect(capturedBrevo[2]?.payload.htmlContent).toContain(
			"/events/paid-email-event",
		);
		expect(capturedBrevo[2]?.payload.htmlContent).toContain("Lab 1 (in person)");
		expect(capturedBrevo[2]?.payload.textContent).toContain(
			"UPI Reference Number:",
		);
		expect(capturedBrevo[2]?.payload.textContent).not.toMatch(/\bUTR\b/);
		expect(capturedBrevo[2]?.payload.htmlContent).toMatch(
			/\d{2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} (AM|PM)/,
		);
		expect(capturedBrevo[2]?.payload.textContent).toMatch(
			/\d{2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} (AM|PM)/,
		);

		// Repeat confirm -> gated by statusEmailsSent (still 3 emails)
		await request(ctx.app)
			.post(
				`/api/v1/events/${event._id.toString()}/registrations/${reg._id.toString()}/verify-payment`,
			)
			.set("Authorization", `Bearer ${core.accessToken}`)
			.send({ action: "confirm" });
		expect(capturedBrevo).toHaveLength(3);

		// Manual resend confirmation -> sends 4th email
		const resendRes = await request(ctx.app)
			.post(
				`/api/v1/events/${event._id.toString()}/registrations/${reg._id.toString()}/resend-confirmation`,
			)
			.set("Authorization", `Bearer ${core.accessToken}`);
		expect(resendRes.status).toBe(200);
		expect(capturedBrevo).toHaveLength(4);
	});
});
