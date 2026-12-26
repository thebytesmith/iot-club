import { expect, test } from "@playwright/test";
import {
  attachConsoleAndNetworkGuards,
  E2E_API_V1,
  loginViaUi,
  resetE2eDatabase,
  seedE2eUser,
} from "./helpers/e2e-harness";

test.describe("Journey 1: Public & Auth", () => {
  test.beforeEach(async () => {
    await resetE2eDatabase();
  });

  test("Home page renders cleanly with zero horizontal overflow, valid images, and no console/CORS errors", async ({
    page,
  }) => {
    const guards = attachConsoleAndNetworkGuards(page);

    await page.addInitScript(() => {
      window.sessionStorage.setItem("iot_club_portal_started", "1");
    });

    await page.goto("/");
    await page.waitForSelector("h1");

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    // Wait for all visible images on the home page to finish loading and verify none are broken.
    const brokenImages = await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll("img"));
      await Promise.all(
        imgs.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise<void>((resolve) => {
            img.addEventListener(
              "load",
              () => {
                resolve();
              },
              { once: true },
            );
            img.addEventListener(
              "error",
              () => {
                resolve();
              },
              { once: true },
            );
          });
        }),
      );
      return imgs
        .filter((img) => !img.complete || img.naturalWidth === 0)
        .map((img) => img.getAttribute("src") ?? img.alt);
    });
    expect(brokenImages).toEqual([]);

    guards.assertClean();
  });

  test("/login, /register, and /forgot-password render without a sidebar", async ({
    page,
  }) => {
    for (const route of ["/login", "/register", "/forgot-password"]) {
      await page.goto(route);
      await page.waitForSelector("h1");
      await expect(page.locator("aside")).toHaveCount(0);
    }
  });

  test("/join 2-column membership application submits cleanly and persists in database", async ({
    page,
  }) => {
    await seedE2eUser({
      fullName: "E2E Admin",
      email: "admin-check@iotclub.test",
      password: "StrongPassword123!",
      role: "admin",
    });

    await page.goto("/join");
    await page.waitForSelector("h1");

    await page.locator("#apply-name").fill("Aarav Patel");
    await page.locator("#apply-email").fill("aarav.patel@iotclub.test");
    await page.locator("#apply-enrollment").fill("DE2502099");
    await page.locator("#apply-year").selectOption("2");
    await page.locator("#apply-dept").fill("School of Electronics");
    await page
      .locator("#apply-statement")
      .fill(
        "I build ESP32 sensor nodes and want to contribute to the club hardware lab.",
      );
    await page.locator("#apply-guidelines").check();

    await page.getByRole("button", { name: /submit application/i }).click();

    await expect(
      page.getByText(/application submitted|received/i).first(),
    ).toBeVisible();

    // Verify persistence in the real test database via admin API.
    const loginRes = await page.request.post(`${E2E_API_V1}/auth/login`, {
      data: {
        email: "admin-check@iotclub.test",
        password: "StrongPassword123!",
      },
    });
    expect(loginRes.status()).toBe(200);
    const loginJson = (await loginRes.json()) as {
      data: { accessToken: string };
    };

    const appsRes = await page.request.get(
      `${E2E_API_V1}/membership/applications?status=pending`,
      {
        headers: {
          Authorization: `Bearer ${loginJson.data.accessToken}`,
        },
      },
    );
    expect(appsRes.status()).toBe(200);
    const appsJson = (await appsRes.json()) as {
      data: Array<{ email: string; enrollmentNumber: string; status: string }>;
    };
    expect(
      appsJson.data.some(
        (app) =>
          app.email === "aarav.patel@iotclub.test" &&
          app.enrollmentNumber === "DE2502099" &&
          app.status === "pending",
      ),
    ).toBe(true);
  });

  test("keeps brutalist portal routes light in dark mode and dims/blurs dashboard modals", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.sessionStorage.setItem("iot_club_portal_started", "1");
    });
    await page.emulateMedia({ colorScheme: "dark" });

    for (const route of ["/", "/events", "/projects", "/hackathons"]) {
      await page.goto(route);
      await page.locator(".portal-page, .portal-public").waitFor();
      const colorScheme = await page.evaluate(() => {
        const root = document.querySelector(".portal-page, .portal-public");
        return root ? getComputedStyle(root).colorScheme : null;
      });
      expect(colorScheme).toBe("light");
    }

    await seedE2eUser({
      fullName: "Core Modal Check",
      email: "core-modal@iotclub.test",
      password: "StrongPassword123!",
      role: "core",
      enrollmentNumber: "DE2509001",
    });
    await loginViaUi(page, "core-modal@iotclub.test", "StrongPassword123!");

    await page.goto("/dashboard/events");
    await page.getByRole("button", { name: /create event/i }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const styles = await dialog.evaluate((el) => {
      const scrim = getComputedStyle(el);
      const panel = el.firstElementChild
        ? getComputedStyle(el.firstElementChild)
        : null;
      return {
        bg: scrim.backgroundColor,
        blur:
          scrim.backdropFilter ||
          scrim.getPropertyValue("-webkit-backdrop-filter"),
        panelShadow: panel?.boxShadow ?? "",
      };
    });
    expect(styles.bg).toContain("0.78");
    expect(styles.blur).toContain("blur(4px)");
    expect(styles.panelShadow).not.toBe("none");
  });
});
