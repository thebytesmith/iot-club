import { expect, test } from "@playwright/test";
import { DEFAULT_HOME_PAGE_CONFIG } from "@iot-club/shared";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
];

const ROUTES = [
  "/",
  "/events",
  "/projects",
  "/hackathons",
  "/join",
  "/login",
  "/register",
  "/register-participant",
  "/forgot-password",
  "/reset-password",
];

test.describe("Responsive & Accessibility QA", () => {
  for (const route of ROUTES) {
    test(`${route} has zero horizontal overflow across 375px-1440px`, async ({
      page,
    }) => {
      if (route === "/" || route === "/join") {
        await page.addInitScript(() => {
          window.sessionStorage.setItem("iot_club_portal_started", "1");
        });
        await page.route("**/api/v1/home-config", async (routeReq) => {
          await routeReq.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              success: true,
              data: {
                config: {
                  ...DEFAULT_HOME_PAGE_CONFIG,
                  peopleSection: {
                    title: "People",
                    subtitle: "Faculty and student leads",
                    people: [
                      {
                        id: "e2e-p1",
                        group: "faculty",
                        name: "Prof. Ratnesh Gupta",
                        role: "Head of Department",
                        imageUrl: "https://res.cloudinary.com/iot-club/image/upload/v1/faculty_3.jpg",
                        canConnect: false,
                        order: 0,
                      },
                      {
                        id: "e2e-p2",
                        group: "team",
                        name: "Rishabh Sharma",
                        role: "Tech Lead",
                        imageUrl: "https://res.cloudinary.com/iot-club/image/upload/v1/member_2.jpg",
                        canConnect: true,
                        email: "rishabh@davv.edu.in",
                        order: 1,
                      },
                    ],
                  },
                  updatedAt: null,
                },
                featuredProjects: [],
              },
              meta: { requestId: "e2e-home" },
            }),
          });
        });
        await page.route("**/api/v1/events?*", async (routeReq) => {
          await routeReq.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              success: true,
              data: [],
              meta: { requestId: "e2e-events" },
            }),
          });
        });
      }

      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        await page.goto(route);
        await page.waitForSelector("h1");
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        );
        expect(overflow).toBe(false);
      }
    });
  }

  test("splash screen fills viewport cleanly across 375px-1440px without side bars", async ({
    page,
  }) => {
    const splashViewports = [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ];

    await page.route("**/api/v1/home-config", async (routeReq) => {
      await routeReq.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            config: { ...DEFAULT_HOME_PAGE_CONFIG, updatedAt: null },
            featuredProjects: [],
          },
          meta: { requestId: "e2e-splash" },
        }),
      });
    });

    await page.goto("/");

    for (const viewport of splashViewports) {
      await page.setViewportSize(viewport);
      const splash = page.locator(".portal-splash");
      const bg = page.locator(".portal-splash__bg");
      const btn = page.locator(".press-start-btn");

      await expect(splash).toBeVisible();
      await expect(bg).toBeVisible();
      await expect(btn).toBeVisible();

      const metrics = await page.evaluate(() => {
        const splashEl = document.querySelector(".portal-splash");
        const bgEl = document.querySelector(".portal-splash__bg");
        const btnEl = document.querySelector(".press-start-btn");
        if (!splashEl || !bgEl || !btnEl) return null;

        const splashRect = splashEl.getBoundingClientRect();
        const bgRect = bgEl.getBoundingClientRect();
        const btnRect = btnEl.getBoundingClientRect();
        const bgStyles = window.getComputedStyle(bgEl);

        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          scrollW: document.documentElement.scrollWidth,
          splashRect: {
            width: splashRect.width,
            height: splashRect.height,
          },
          bgRect: {
            left: bgRect.left,
            top: bgRect.top,
            width: bgRect.width,
            height: bgRect.height,
          },
          bgStyles: {
            objectFit: bgStyles.objectFit,
            objectPosition: bgStyles.objectPosition,
            imageRendering: bgStyles.imageRendering,
          },
          btnRect: {
            left: btnRect.left,
            right: btnRect.right,
            top: btnRect.top,
            bottom: btnRect.bottom,
            width: btnRect.width,
            height: btnRect.height,
          },
        };
      });

      expect(metrics).not.toBeNull();
      if (!metrics) continue;

      expect(metrics.scrollW).toBeLessThanOrEqual(metrics.vw);
      expect(metrics.splashRect.width).toBeCloseTo(metrics.vw, 1);
      expect(metrics.splashRect.height).toBeCloseTo(metrics.vh, 1);
      expect(metrics.bgRect.left).toBe(0);
      expect(metrics.bgRect.top).toBe(0);
      expect(metrics.bgRect.width).toBeCloseTo(metrics.vw, 1);
      expect(metrics.bgRect.height).toBeCloseTo(metrics.vh, 1);
      expect(metrics.bgStyles.objectFit).toBe("cover");
      expect(metrics.bgStyles.objectPosition).toBe("50% 50%");
      expect(metrics.bgStyles.imageRendering).toBe("pixelated");

      const btnCenter = (metrics.btnRect.left + metrics.btnRect.right) / 2;
      expect(Math.abs(btnCenter - metrics.vw / 2)).toBeLessThanOrEqual(2);
      expect(Math.round(metrics.btnRect.height)).toBeGreaterThanOrEqual(44);
      expect(metrics.btnRect.bottom).toBeLessThanOrEqual(metrics.vh);
    }
  });

  test("adapts semantic tokens and dark scrim under prefers-color-scheme dark and light", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.sessionStorage.setItem("iot_club_portal_started", "1");
    });

    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/login");
    await page.waitForSelector("h1");

    const darkMetrics = await page.evaluate(() => {
      const meta = document.querySelector('meta[name="color-scheme"]');
      const rootStyles = window.getComputedStyle(document.documentElement);
      const bodyStyles = window.getComputedStyle(document.body);
      return {
        metaContent: meta?.getAttribute("content") ?? null,
        colorScheme: rootStyles.colorScheme,
        bgCanvas: bodyStyles.backgroundColor,
        scrim: rootStyles.getPropertyValue("--bg-scrim").trim(),
        textPrimary: rootStyles.getPropertyValue("--text-primary").trim(),
      };
    });

    expect(darkMetrics.metaContent).toBe("light dark");
    expect(darkMetrics.colorScheme).toContain("dark");
    expect(darkMetrics.bgCanvas).not.toBe("rgb(255, 255, 255)");
    expect(darkMetrics.scrim).toContain("0.78");

    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/events");
    await page.waitForSelector("h1");

    const lightMetrics = await page.evaluate(() => {
      const rootStyles = window.getComputedStyle(document.documentElement);
      return {
        colorScheme: rootStyles.colorScheme,
        scrim: rootStyles.getPropertyValue("--bg-scrim").trim(),
      };
    });

    expect(lightMetrics.colorScheme).toContain("light");
    expect(lightMetrics.scrim).toContain("0.58");
  });

  test("unauthenticated visits to protected dashboard routes redirect to /login", async ({
    page,
  }) => {
    const protectedRoutes = [
      "/dashboard/profile",
      "/dashboard/points",
      "/dashboard/admin/audit-logs",
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await page.waitForURL(/\/login/);
      expect(page.url()).toContain("/login");
    }
  });
});
