import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  workers: 1,
  retries: process.env["CI"] ? 1 : 0,
  use: {
    baseURL: "http://localhost:5174",
    trace: "on-first-retry",
  },
  webServer: [
    {
      command: "pnpm --filter api exec tsx tests/e2e-server.ts",
      url: "http://localhost:4100/api/v1/health",
      reuseExistingServer: false,
      timeout: 60000,
    },
    {
      command: "pnpm exec vite --host localhost --port 5174",
      url: "http://localhost:5174",
      reuseExistingServer: false,
      timeout: 30000,
      env: {
        VITE_API_BASE_URL: "http://localhost:4100/api/v1",
        PLAYWRIGHT_E2E: "1",
      },
    },
  ],
  projects: [
    {
      name: "desktop",
      testMatch: /.*\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "mobile",
      testMatch: /public-auth\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
