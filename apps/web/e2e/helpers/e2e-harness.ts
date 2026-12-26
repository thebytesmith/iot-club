import { expect, type Page } from "@playwright/test";
import type { UserRole } from "@iot-club/shared";

const E2E_API_ORIGIN = "http://localhost:4100";
export const E2E_API_V1 = `${E2E_API_ORIGIN}/api/v1`;

// 1x1 PNG buffer for file upload E2E tests.
export const E2E_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

export async function resetE2eDatabase(): Promise<void> {
  const res = await fetch(`${E2E_API_ORIGIN}/__e2e__/reset`, {
    method: "POST",
  });
  if (!res.ok) {
    throw new Error(`Failed to reset E2E database: ${res.status}`);
  }
}

export async function seedE2eUser(params: {
  fullName: string;
  email: string;
  password: string;
  role: UserRole;
  enrollmentNumber?: string;
  department?: string;
}): Promise<{ id: string; email: string; role: UserRole; fullName: string }> {
  const res = await fetch(`${E2E_API_ORIGIN}/__e2e__/seed-user`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(`Failed to seed E2E user: ${res.status} ${await res.text()}`);
  }
  const json = (await res.json()) as {
    data: { id: string; email: string; role: UserRole; fullName: string };
  };
  return json.data;
}

export async function loginViaUi(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  await page.goto("/login");
  const signInPanel = page.getByRole("tabpanel", { name: /sign in/i });
  await signInPanel.getByLabel(/email address/i).fill(email);
  await signInPanel.getByLabel(/^password$/i).fill(password);
  await signInPanel.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

export async function logoutViaUi(page: Page): Promise<void> {
  await page.getByRole("button", { name: /account menu for/i }).click();
  await page.getByRole("menuitem", { name: /log out/i }).click();
  await expect(page).toHaveURL(/\/login/);
}

export function attachConsoleAndNetworkGuards(page: Page): {
  assertClean: () => void;
} {
  const consoleErrors: string[] = [];
  const corsOrServerErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      // Ignore expected 4xx API errors during negative tests when handled in UI,
      // but always capture CORS errors and uncaught runtime errors.
      if (text.toLowerCase().includes("cors")) {
        corsOrServerErrors.push(text);
      } else if (!text.includes("status of 4")) {
        consoleErrors.push(text);
      }
    }
  });

  page.on("pageerror", (err) => {
    consoleErrors.push(err.message);
  });

  page.on("requestfailed", (req) => {
    const failure = req.failure()?.errorText ?? "";
    if (failure.toLowerCase().includes("cors") || failure === "net::ERR_FAILED") {
      corsOrServerErrors.push(`${req.method()} ${req.url()} -> ${failure}`);
    }
  });

  return {
    assertClean: () => {
      expect(corsOrServerErrors, "CORS/network errors").toEqual([]);
      expect(consoleErrors, "Console/page errors").toEqual([]);
    },
  };
}
