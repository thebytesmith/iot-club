import { expect, test } from "@playwright/test";
import {
  E2E_PNG_BUFFER,
  loginViaUi,
  resetE2eDatabase,
  seedE2eUser,
} from "./helpers/e2e-harness";

test.describe("Journey 4: Projects & Public Navigation", () => {
  test.beforeEach(async () => {
    await resetE2eDatabase();
  });

  test("Member submits project and uploads 5 images; 6th image is rejected cleanly", async ({
    page,
  }) => {
    await seedE2eUser({
      fullName: "Project Builder",
      email: "builder@iotclub.test",
      password: "StrongPassword123!",
      role: "member",
      enrollmentNumber: "DE2504001",
    });

    await loginViaUi(page, "builder@iotclub.test", "StrongPassword123!");
    await page.goto("/dashboard/projects");
    await page.getByRole("button", { name: /propose project/i }).click();

    await page.getByLabel("Project Title").fill("LoRaWAN Weather Station");
    await page
      .getByLabel("Short Summary")
      .fill("Solar-powered LoRaWAN environmental telemetry node for campus.");
    await page
      .getByLabel("Technical Description")
      .fill(
        "Built on SX1262 LoRa transceiver, BME280 sensor, and low-power deep sleep firmware.",
      );
    await page.getByLabel("Tags (comma-separated)").fill("lorawan, solar, pcb");

    await page.getByRole("button", { name: /^create project$/i }).click();
    await expect(page.getByText("LoRaWAN Weather Station")).toBeVisible();

    await page.getByText("LoRaWAN Weather Station").click();
    await expect(page).toHaveURL(/\/dashboard\/projects\/.+/);

    const fileInput = page.locator('input[type="file"]');
    const fourFiles = Array.from({ length: 4 }, (_, idx) => ({
      name: `board-${idx + 1}.png`,
      mimeType: "image/png",
      buffer: E2E_PNG_BUFFER,
    }));

    await fileInput.setInputFiles(fourFiles);
    await expect(page.getByText("4 / 5 images")).toBeVisible();

    // Attempting to exceed the 5-image cap (uploading 2 more when 1 slot remains) is rejected cleanly.
    await fileInput.setInputFiles([
      {
        name: "board-5.png",
        mimeType: "image/png",
        buffer: E2E_PNG_BUFFER,
      },
      {
        name: "board-6.png",
        mimeType: "image/png",
        buffer: E2E_PNG_BUFFER,
      },
    ]);
    await expect(
      page.getByText(/at most 5 images per project/i),
    ).toBeVisible();
    await expect(page.getByText("4 / 5 images")).toBeVisible();

    // Uploading the 5th image succeeds and locks the gallery at 5 / 5.
    await fileInput.setInputFiles({
      name: "board-5.png",
      mimeType: "image/png",
      buffer: E2E_PNG_BUFFER,
    });
    await expect(page.getByText("5 / 5 images")).toBeVisible();
    await expect(
      page.getByText(/maximum gallery limit reached \(5 \/ 5\)/i),
    ).toBeVisible();
  });

  test("Navigating across public routes scrolls to top and preserves /#people hash scrolling", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.sessionStorage.setItem("iot_club_portal_started", "1");
    });

    await page.goto("/");
    await page.waitForSelector("h1");

    // Scroll down on home page before navigating.
    await page.evaluate(() => {
      window.scrollTo(0, 600);
    });

    for (const route of ["/projects", "/events", "/hackathons", "/join", "/"]) {
      await page.goto(route);
      await page.waitForSelector("h1");
      const scrollY = await page.evaluate(() => window.scrollY);
      expect(scrollY).toBe(0);
      await page.evaluate(() => {
        window.scrollTo(0, 500);
      });
    }

    // Navigating to /#people scrolls to the #people section rather than staying at 0.
    await page.goto("/#people");
    await page.waitForSelector("#people");
    await expect(page.locator("#people")).toBeInViewport();
  });
});
