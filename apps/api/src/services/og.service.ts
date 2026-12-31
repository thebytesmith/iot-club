import { getEnv } from "../config/env.js";
import { EventModel } from "../db/models/event.model.js";
import { HackathonModel } from "../db/models/hackathon.model.js";
import { HomePageConfigModel } from "../db/models/home-config.model.js";

const DEFAULT_TITLE = "IoT Club - SOI";
const DEFAULT_DESCRIPTION =
  "Student-led hardware and IoT community at School of Instrumentation, DAVV. Workshops, hackathons, and embedded builds.";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function truncateText(value: string, maxLen = 155): string {
  const collapsed = value.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLen) {
    return collapsed;
  }
  const cut = collapsed.slice(0, maxLen - 3);
  const lastSpace = cut.lastIndexOf(" ");
  const boundary = lastSpace > 0 ? cut.slice(0, lastSpace) : cut;
  return `${boundary.trimEnd()}...`;
}

function formatIstDate(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function resolveFrontendOrigin(): string {
  const env = getEnv();
  const base = env.APP_BASE_URL || env.allowedCorsOrigins[0] || "";
  return base.replace(/\/+$/, "");
}

function isRasterImageUrl(url: string): boolean {
  const clean = url.split("?")[0]?.toLowerCase() ?? "";
  return !clean.endsWith(".svg");
}

function toAbsoluteUrl(url: string, origin: string): string {
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }
  const normalizedPath = url.startsWith("/") ? url : `/${url}`;
  return `${origin}${normalizedPath}`;
}

function buildOgHtml(params: {
  title: string;
  description: string;
  image: string;
  url: string;
  isDefaultFallbackImage: boolean;
}): string {
  const safeTitle = escapeHtml(params.title);
  const safeDesc = escapeHtml(params.description);
  const safeImage = escapeHtml(params.image);
  const safeUrl = escapeHtml(params.url);

  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8" />',
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDesc}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${escapeHtml(DEFAULT_TITLE)}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:image" content="${safeImage}" />`,
    ...(params.isDefaultFallbackImage
      ? [
          '<meta property="og:image:width" content="1254" />',
          '<meta property="og:image:height" content="1254" />',
        ]
      : []),
    `<meta property="og:url" content="${safeUrl}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImage}" />`,
    "</head>",
    "<body>",
    `<h1>${safeTitle}</h1>`,
    `<p>${safeDesc}</p>`,
    "</body>",
    "</html>",
  ].join("\n");
}

export async function renderHomeOgHtml(): Promise<string> {
  const origin = resolveFrontendOrigin();
  const homeConfig = await HomePageConfigModel.findOne({ key: "primary" })
    .select("hero.statement hero.tagline navbarLogo.url")
    .lean();

  const defaultOgImage = `${origin}/og-default.jpg`;
  const logoUrl = homeConfig?.navbarLogo?.url;
  const image =
    logoUrl && isRasterImageUrl(logoUrl)
      ? toAbsoluteUrl(logoUrl, origin)
      : defaultOgImage;

  const statement = homeConfig?.hero.statement.trim();
  const title = statement ? `${DEFAULT_TITLE} | ${statement}` : DEFAULT_TITLE;
  const description = truncateText(
    homeConfig?.hero.tagline || DEFAULT_DESCRIPTION,
    155,
  );

  return buildOgHtml({
    title,
    description,
    image,
    url: `${origin}/`,
    isDefaultFallbackImage: image === defaultOgImage,
  });
}

export async function renderEventOgHtml(rawSlug: string): Promise<string> {
  const slug = rawSlug.trim().toLowerCase();
  const origin = resolveFrontendOrigin();

  const [eventDoc, hackathonDoc, homeConfig] = await Promise.all([
    slug
      ? EventModel.findOne({
          slug,
          isPublic: true,
          status: { $in: ["published", "completed"] },
        })
          .select("title slug description startsAt venue banner")
          .lean()
      : Promise.resolve(null),
    slug
      ? HackathonModel.findOne({
          slug,
          status: { $nin: ["draft", "cancelled", "archived"] },
        })
          .select("title slug description startsAt venue banner")
          .lean()
      : Promise.resolve(null),
    HomePageConfigModel.findOne({ key: "primary" })
      .select("navbarLogo.url")
      .lean(),
  ]);

  const target = eventDoc ?? hackathonDoc;
  const defaultOgImage = `${origin}/og-default.jpg`;
  const logoUrl = homeConfig?.navbarLogo?.url;
  const fallbackImage =
    logoUrl && isRasterImageUrl(logoUrl)
      ? toAbsoluteUrl(logoUrl, origin)
      : defaultOgImage;

  const title = target
    ? `${target.title} | ${DEFAULT_TITLE}`
    : DEFAULT_TITLE;

  let description = DEFAULT_DESCRIPTION;
  if (target) {
    const metaParts: string[] = [formatIstDate(new Date(target.startsAt))];
    if (target.venue) {
      metaParts.push(target.venue);
    }
    const prefix = metaParts.length > 0 ? `${metaParts.join(" · ")} - ` : "";
    const summary = target.description || DEFAULT_DESCRIPTION;
    description = truncateText(`${prefix}${summary}`, 155);
  }

  const rawBannerUrl = target?.banner?.url;
  const image =
    rawBannerUrl && isRasterImageUrl(rawBannerUrl)
      ? toAbsoluteUrl(rawBannerUrl, origin)
      : fallbackImage;
  const canonicalUrl = target
    ? `${origin}/events/${encodeURIComponent(target.slug)}`
    : origin;

  return buildOgHtml({
    title,
    description,
    image,
    url: canonicalUrl,
    isDefaultFallbackImage: image === defaultOgImage,
  });
}
