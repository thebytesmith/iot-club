import { expect, test } from "@playwright/test";
import {
  E2E_API_V1,
  loginViaUi,
  logoutViaUi,
  resetE2eDatabase,
  seedE2eUser,
} from "./helpers/e2e-harness";

function toLocalInputValue(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

test.describe("Journey 3: Events, Points & Reversals", () => {
  test.beforeEach(async () => {
    await resetE2eDatabase();
  });

  test("Core creates & publishes event -> member registers -> marked present -> points awarded -> attendance revoked -> reversal inserted", async ({
    page,
  }) => {
    await seedE2eUser({
      fullName: "Core Organizer",
      email: "core@iotclub.test",
      password: "StrongPassword123!",
      role: "core",
      enrollmentNumber: "DE2503001",
    });
    const member = await seedE2eUser({
      fullName: "Workshop Member",
      email: "workshop.member@iotclub.test",
      password: "StrongPassword123!",
      role: "member",
      enrollmentNumber: "DE2503002",
    });

    // Core logs in, creates an event, and publishes it.
    await loginViaUi(page, "core@iotclub.test", "StrongPassword123!");
    await page.goto("/dashboard/events");
    await page.getByRole("button", { name: /create event/i }).first().click();

    const now = Date.now();
    const regOpens = new Date(now - 60 * 60 * 1000);
    const startsAt = new Date(now + 15 * 60 * 1000);
    const regCloses = new Date(now + 2 * 60 * 60 * 1000);
    const endsAt = new Date(now + 3 * 60 * 60 * 1000);

    await page.getByLabel("Title").fill("ESP32 Firmware Lab");
    await page
      .getByLabel("Description")
      .fill("Hands-on ESP32 GPIO, Wi-Fi provisioning, and MQTT telemetry lab.");
    await page
      .getByLabel("Venue", { exact: true })
      .fill("IoT Hardware Lab 204");
    await page.getByLabel("Starts At").fill(toLocalInputValue(startsAt));
    await page.getByLabel("Ends At").fill(toLocalInputValue(endsAt));
    await page
      .getByLabel("Registration Opens")
      .fill(toLocalInputValue(regOpens));
    await page
      .getByLabel("Registration Closes")
      .fill(toLocalInputValue(regCloses));
    await page.getByLabel("Attendance Points").fill("25");

    await page
      .getByRole("dialog")
      .getByRole("button", { name: /create draft event/i })
      .click();

    await page.getByLabel("Status").selectOption("draft");
    await expect(page.getByText("ESP32 Firmware Lab")).toBeVisible();
    await page.getByText("ESP32 Firmware Lab").click();
    await expect(page).toHaveURL(/\/dashboard\/events\/.+/);
    const eventUrl = page.url();
    const eventId = eventUrl.split("/").pop() ?? "";

    await page.getByRole("button", { name: /publish event/i }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^confirm$/i })
      .click();
    await expect(page.getByText("published", { exact: true })).toBeVisible();

    // Core logs out; member logs in and registers for the published event.
    await logoutViaUi(page);
    await loginViaUi(page, "workshop.member@iotclub.test", "StrongPassword123!");

    await page.goto(`/dashboard/events/${eventId}`);
    await page.getByRole("button", { name: /participate now/i }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /register for session/i })
      .click();
    await expect(page.getByText(/participation confirmed/i)).toBeVisible();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^done$/i })
      .click();

    // Member logs out; core logs in and marks member present.
    await logoutViaUi(page);
    await loginViaUi(page, "core@iotclub.test", "StrongPassword123!");

    await page.goto(`/dashboard/events/${eventId}`);
    await page.getByRole("button", { name: "Mark Present", exact: true }).click();
    await expect(
      page.getByRole("table").getByText("present", { exact: true }),
    ).toBeVisible();

    // Verify points awarded (+25) in database via member token & check idempotency via API.
    const memberLoginRes = await page.request.post(`${E2E_API_V1}/auth/login`, {
      data: {
        email: "workshop.member@iotclub.test",
        password: "StrongPassword123!",
      },
    });
    const memberLoginJson = (await memberLoginRes.json()) as {
      data: { accessToken: string };
    };
    const memberToken = memberLoginJson.data.accessToken;

    const pointsAfterPresentRes = await page.request.get(
      `${E2E_API_V1}/points/me`,
      {
        headers: { Authorization: `Bearer ${memberToken}` },
      },
    );
    expect(pointsAfterPresentRes.status()).toBe(200);
    const pointsAfterPresent = (await pointsAfterPresentRes.json()) as {
      data: {
        totalPoints: number;
        transactions: Array<{ points: number; sourceType: string }>;
      };
    };
    expect(pointsAfterPresent.data.totalPoints).toBe(25);
    expect(pointsAfterPresent.data.transactions).toHaveLength(1);

    // Verify duplicate attendance marking does not double-award points.
    const coreLoginRes = await page.request.post(`${E2E_API_V1}/auth/login`, {
      data: {
        email: "core@iotclub.test",
        password: "StrongPassword123!",
      },
    });
    const coreLoginJson = (await coreLoginRes.json()) as {
      data: { accessToken: string };
    };
    const coreToken = coreLoginJson.data.accessToken;

    const dupRes = await page.request.post(
      `${E2E_API_V1}/events/${eventId}/attendance/mark`,
      {
        headers: { Authorization: `Bearer ${coreToken}` },
        data: { userId: member.id },
      },
    );
    expect(dupRes.status()).toBe(200);

    const pointsStill25Res = await page.request.get(`${E2E_API_V1}/points/me`, {
      headers: { Authorization: `Bearer ${memberToken}` },
    });
    const pointsStill25 = (await pointsStill25Res.json()) as {
      data: {
        totalPoints: number;
        transactions: Array<{ points: number }>;
      };
    };
    expect(pointsStill25.data.totalPoints).toBe(25);
    expect(pointsStill25.data.transactions).toHaveLength(1);

    // Core revokes attendance in the UI and confirms reversal transaction & 0 balance.
    await page.getByRole("button", { name: /^revoke$/i }).click();
    await page
      .getByRole("dialog")
      .getByLabel(/reason/i)
      .fill("Marked by mistake during testing");
    await page.getByRole("button", { name: /confirm revoke/i }).click();
    await expect(
      page.getByRole("table").getByText("unmarked", { exact: true }),
    ).toBeVisible();

    const pointsAfterRevokeRes = await page.request.get(
      `${E2E_API_V1}/points/me`,
      {
        headers: { Authorization: `Bearer ${memberToken}` },
      },
    );
    const pointsAfterRevoke = (await pointsAfterRevokeRes.json()) as {
      data: {
        totalPoints: number;
        transactions: Array<{
          delta: number;
          sourceType: string;
          reversesTransactionId?: string;
        }>;
      };
    };
    expect(pointsAfterRevoke.data.totalPoints).toBe(0);
    expect(pointsAfterRevoke.data.transactions).toHaveLength(2);
    expect(
      pointsAfterRevoke.data.transactions.some(
        (tx) => tx.delta === -25 && Boolean(tx.reversesTransactionId),
      ),
    ).toBe(true);
  });
});
