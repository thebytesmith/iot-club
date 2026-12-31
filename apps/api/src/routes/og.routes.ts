import { Router } from "express";
import { asyncHandler } from "../lib/response.js";
import { renderEventOgHtml } from "../services/og.service.js";

export const ogRouter = Router();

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
