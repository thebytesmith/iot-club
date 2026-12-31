import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EventModel } from "../src/db/models/event.model.js";
import {
  clearTestDatabase,
  createTestContext,
  destroyTestContext,
  type TestContext,
} from "./helpers/test-setup.js";

describe("Dynamic OG Events Endpoint", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  beforeEach(async () => {
    await clearTestDatabase(ctx);
  });

  afterAll(async () => {
    await destroyTestContext(ctx);
  });

  it("renders HTML-escaped OG tags for a published event and falls back for unknown slugs", async () => {
    const startsAt = new Date("2026-01-07T03:30:00.000Z");
    await EventModel.create({
      title: 'Hack & Build <2026>',
      slug: "hack-the-things",
      description:
        'Build "real" IoT prototypes in 48 hours at School of Instrumentation DAVV with mentors, hardware kits, and live judging sessions for everyone.',
      type: "competition",
      mode: "in_person",
      venue: "SOI Main Auditorium",
      startsAt,
      endsAt: new Date("2026-01-09T12:00:00.000Z"),
      registrationOpensAt: new Date("2026-01-01T00:00:00.000Z"),
      registrationClosesAt: new Date("2026-01-06T18:29:00.000Z"),
      isPublic: true,
      status: "published",
      eligibility: "open",
      banner: {
        url: "https://res.cloudinary.com/demo/image/upload/v1/htt-poster.webp",
        publicId: "events/htt-poster",
      },
      createdBy: new (await import("mongoose")).default.Types.ObjectId(),
    });

    const res = await request(ctx.app).get("/api/v1/og/events/hack-the-things");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html; charset=utf-8");
    expect(res.headers["cache-control"]).toBe(
      "public, s-maxage=300, stale-while-revalidate=600",
    );
    expect(res.text).toContain(
      "<title>Hack &amp; Build &lt;2026&gt; | IoT Club - SOI</title>",
    );
    expect(res.text).toContain(
      '<meta property="og:title" content="Hack &amp; Build &lt;2026&gt; | IoT Club - SOI" />',
    );
    expect(res.text).toContain(
      '<meta property="og:image" content="https://res.cloudinary.com/demo/image/upload/v1/htt-poster.webp" />',
    );
    expect(res.text).toContain(
      '<meta name="twitter:card" content="summary_large_image" />',
    );
    expect(res.text).toContain("&quot;real&quot;");

    const fallbackRes = await request(ctx.app).get(
      "/api/v1/og/events/does-not-exist",
    );
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.text).toContain("<title>IoT Club - SOI</title>");
    expect(fallbackRes.text).toContain('property="og:site_name"');
    expect(fallbackRes.text).toContain("/og-default.jpg");
    expect(fallbackRes.text).not.toContain("/favicon.svg");
    expect(fallbackRes.text).toContain(
      '<meta property="og:image:width" content="1254" />',
    );
  });

  it("renders dynamic OG tags for the home page", async () => {
    const res = await request(ctx.app).get("/api/v1/og/home");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html; charset=utf-8");
    expect(res.headers["cache-control"]).toBe(
      "public, s-maxage=300, stale-while-revalidate=600",
    );
    expect(res.text).toContain("<title>IoT Club - SOI</title>");
    expect(res.text).toContain("/og-default.jpg");
    expect(res.text).toContain(
      '<meta name="twitter:card" content="summary_large_image" />',
    );
  });
});
