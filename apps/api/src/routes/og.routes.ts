import { Router } from "express";
import { asyncHandler } from "../lib/response.js";
import { renderEventOgHtml, renderHomeOgHtml } from "../services/og.service.js";

export const ogRouter = Router();

ogRouter.get(
  "/home",
  asyncHandler(async (_req, res) => {
    const html = await renderHomeOgHtml();
    res
      .status(200)
      .set("Content-Type", "text/html; charset=utf-8")
      .set(
        "Cache-Control",
        "public, s-maxage=300, stale-while-revalidate=600",
      )
      .send(html);
  }),
);

ogRouter.get(
  "/events/:slug",
  asyncHandler(async (req, res) => {
    const slug =
      typeof req.params.slug === "string" ? req.params.slug : "";
    const html = await renderEventOgHtml(slug);
    res
      .status(200)
      .set("Content-Type", "text/html; charset=utf-8")
      .set(
        "Cache-Control",
        "public, s-maxage=300, stale-while-revalidate=600",
      )
      .send(html);
  }),
);
