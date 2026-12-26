import { expect, test } from "@playwright/test";
import {
  E2E_API_V1,
  loginViaUi,
  logoutViaUi,
  resetE2eDatabase,
  seedE2eUser,
} from "./helpers/e2e-harness";

test.describe("Journey 2: RBAC & Member Lifecycle", () => {
  test.beforeEach(async () => {
    await resetE2eDatabase();
  });

  test("Admin approves membership -> applicant registers -> logs in -> refresh persists -> logs out", async ({
    page,
  }) => {
    await seedE2eUser({
      fullName: "Club Admin",
      email: "admin@iotclub.test",
      password: "StrongPassword123!",
      role: "admin",
    });

    // Submit a real membership application via the public API.
    const applyRes = await page.request.post(
      `${E2E_API_V1}/membership/applications`,
      {
        data: {
          fullName: "Meera Nair",
          email: "meera.nair@iotclub.test",
          enrollmentNumber: "DE2502101",
          department: "Computer Science",
          yearOfStudy: 2,
          interestCategory: "Tech",
          interestSubCategory: "Embedded Systems & Microcontrollers",
          statement:
            "Looking forward to building firmware and IoT dashboards with the club.",
          agreedToGuidelines: true,
        },
      },
    );
    expect(applyRes.status()).toBe(201);

    // Admin logs in and approves the application in the UI.
    await loginViaUi(page, "admin@iotclub.test", "StrongPassword123!");
    await page.goto("/dashboard/admin/applications");
    await expect(page.getByText("Meera Nair")).toBeVisible();

    await page.getByRole("button", { name: /^accept$/i }).click();
    await page.getByRole("button", { name: /confirm approval/i }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText("Meera Nair")).toHaveCount(0);

    // Admin logs out cleanly.
    await logoutViaUi(page);

    // Applicant registers on /register using the approved email & enrollment number.
    await page.goto("/register");
    const registerPanel = page.getByRole("tabpanel", { name: /club member/i });
    await registerPanel.getByLabel(/full name/i).fill("Meera Nair");
    await registerPanel
      .getByLabel(/email address/i)
      .fill("meera.nair@iotclub.test");
    await registerPanel.getByLabel(/enrollment number/i).fill("DE2502101");
    await registerPanel.getByLabel(/year of study/i).selectOption("2");
    await registerPanel.getByLabel(/department/i).fill("Computer Science");
    await registerPanel.getByLabel(/^password$/i).fill("MeeraStrongPass123!");
    await registerPanel.getByRole("button", { name: /create account/i }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText("Meera Nair")).toBeVisible();

    // Refreshing the browser persists the authenticated session via the HttpOnly refresh cookie.
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText("Meera Nair")).toBeVisible();

    // Log out cleanly and confirm protected route redirects to /login.
    await logoutViaUi(page);

    await page.goto("/dashboard/events");
    await expect(page).toHaveURL(/\/login/);
  });

  test("RBAC guards: member cannot access admin controls; admin does not see personal leaderboard widget", async ({
    page,
  }) => {
    await seedE2eUser({
      fullName: "Regular Member",
      email: "member@iotclub.test",
      password: "StrongPassword123!",
      role: "member",
      enrollmentNumber: "DE2502201",
    });
    await seedE2eUser({
      fullName: "Club Admin",
      email: "admin@iotclub.test",
      password: "StrongPassword123!",
      role: "admin",
    });

    // Member checks: no admin links and direct admin routes redirect away.
    await loginViaUi(page, "member@iotclub.test", "StrongPassword123!");
    await expect(
      page.getByRole("link", { name: /applications/i }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: /home config/i }),
    ).toHaveCount(0);

    await page.goto("/dashboard/admin/applications");
    await expect(page).toHaveURL(/\/dashboard\/events/);

    await logoutViaUi(page);

    // Admin checks: no personal leaderboard standing card.
    await loginViaUi(page, "admin@iotclub.test", "StrongPassword123!");

    await page.goto("/dashboard/points");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/my current standing/i)).toHaveCount(0);
  });
});
