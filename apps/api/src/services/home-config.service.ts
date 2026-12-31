import mongoose from "mongoose";
import {
  DEFAULT_FOOTER_LINKS,
  DEFAULT_HOME_PAGE_CONFIG,
  getMaintenancePhase,
  type EventType,
  type HeroMode,
  type HeroSelectableItemDto,
  type HeroSlideConfigDto,
  type HeroSlideDto,
  type HomePageConfigDto,
  type HomePageResponseDto,
  type MaintenanceDto,
  type ProjectDto,
  type SiteStatusDto,
  type UpdateHomePageConfigInput,
  type UserRole,
} from "@iot-club/shared";
import { getLogger } from "../config/logger.js";
import { withTransaction } from "../db/connection.js";
import { EventModel } from "../db/models/event.model.js";
import { HackathonModel } from "../db/models/hackathon.model.js";
import {
  HomePageConfigModel,
  type IHomePageConfig,
} from "../db/models/home-config.model.js";
import { ProjectModel } from "../db/models/project.model.js";
import { mediaStorage, type UploadedMediaAsset } from "../lib/cloudinary.js";
import { assertValidRasterImage } from "../lib/image-validation.js";
import { badRequest, forbidden } from "../lib/errors.js";
import { recordAuditLog } from "./audit.service.js";
import type { RequestMeta } from "./auth.service.js";
import { toProjectDto } from "./projects.service.js";

const LEGACY_HERO_DEFAULTS = {
  eyebrow: "SCHOOL OF INSTRUMENTATION · DAVV",
  statement: "Embedded Systems & Robotics",
  tagline:
    "Student-led engineering lab for circuit design, microcontroller firmware, and connected hardware builds.",
} as const;

const LEGACY_ABOUT_DEFAULTS = {
  headline: "Built on the workbench.",
  subtext:
    "Members design PCBs, write firmware for ESP32 and STM32 boards, wire sensors and actuators, and ship working hardware prototypes across odd and even semesters.",
  caption: "DESIGN · SOLDER · DEPLOY",
} as const;

function resolveDefaultText(
  value: string | undefined,
  legacyDefault: string,
  currentDefault: string,
): string {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === legacyDefault) {
    return currentDefault;
  }
  return trimmed;
}

function toHomeConfigDto(doc: IHomePageConfig | null): HomePageConfigDto {
  if (!doc) {
    return {
      ...DEFAULT_HOME_PAGE_CONFIG,
      updatedAt: null,
    };
  }

  return {
    navbarLogo: doc.navbarLogo?.url
      ? {
          url: doc.navbarLogo.url,
          ...(doc.navbarLogo.publicId
            ? { publicId: doc.navbarLogo.publicId }
            : {}),
          alt: doc.navbarLogo.alt,
        }
      : null,
    maintenance: {
      enabled: Boolean(doc.maintenance?.enabled),
      title:
        (doc.maintenance?.title ?? "").trim() ||
        DEFAULT_HOME_PAGE_CONFIG.maintenance.title,
      message:
        (doc.maintenance?.message ?? "").trim() ||
        DEFAULT_HOME_PAGE_CONFIG.maintenance.message,
      startsAt: doc.maintenance?.startsAt
        ? new Date(doc.maintenance.startsAt).toISOString()
        : null,
      expectedReturnAt: doc.maintenance?.expectedReturnAt
        ? new Date(doc.maintenance.expectedReturnAt).toISOString()
        : null,
    },
    heroMode: doc.heroMode === "featured" ? "featured" : "default",
    heroSlides: (doc.heroSlides ?? []).map((slide) => ({
      targetType: slide.targetType,
      targetId: slide.targetId.toString(),
      ...(slide.ctaLabel ? { ctaLabel: slide.ctaLabel } : {}),
      ...(slide.stageLabel ? { stageLabel: slide.stageLabel } : {}),
      ...(slide.stageEndsAt
        ? { stageEndsAt: new Date(slide.stageEndsAt).toISOString() }
        : {}),
    })),
    hero: {
      eyebrow: resolveDefaultText(
        doc.hero.eyebrow,
        LEGACY_HERO_DEFAULTS.eyebrow,
        DEFAULT_HOME_PAGE_CONFIG.hero.eyebrow,
      ),
      titleTop: doc.hero.titleTop || DEFAULT_HOME_PAGE_CONFIG.hero.titleTop,
      titleBottom:
        doc.hero.titleBottom || DEFAULT_HOME_PAGE_CONFIG.hero.titleBottom,
      statement: resolveDefaultText(
        doc.hero.statement,
        LEGACY_HERO_DEFAULTS.statement,
        DEFAULT_HOME_PAGE_CONFIG.hero.statement,
      ),
      tagline: resolveDefaultText(
        doc.hero.tagline,
        LEGACY_HERO_DEFAULTS.tagline,
        DEFAULT_HOME_PAGE_CONFIG.hero.tagline,
      ),
    },
    about: {
      headline: resolveDefaultText(
        doc.about.headline,
        LEGACY_ABOUT_DEFAULTS.headline,
        DEFAULT_HOME_PAGE_CONFIG.about.headline,
      ),
      subtext: resolveDefaultText(
        doc.about.subtext,
        LEGACY_ABOUT_DEFAULTS.subtext,
        DEFAULT_HOME_PAGE_CONFIG.about.subtext,
      ),
      caption: resolveDefaultText(
        doc.about.caption,
        LEGACY_ABOUT_DEFAULTS.caption,
        DEFAULT_HOME_PAGE_CONFIG.about.caption,
      ),
    },
    projectsSection: {
      label: doc.projectsSection.label,
      featuredProjectIds: doc.projectsSection.featuredProjectIds.map((id) =>
        id.toString(),
      ),
    },
    eventsSection: {
      title: doc.eventsSection.title,
      subtitle: doc.eventsSection.subtitle,
    },
    peopleSection: {
      title: doc.peopleSection.title,
      subtitle: doc.peopleSection.subtitle,
      people: [...doc.peopleSection.people]
        .sort((a, b) => a.order - b.order)
        .map((p) => ({
          id: p.id,
          group: p.group,
          name: p.name,
          role: p.role,
          imageUrl: p.imageUrl,
          ...(p.imagePublicId ? { imagePublicId: p.imagePublicId } : {}),
          canConnect: p.canConnect,
          ...(p.email ? { email: p.email } : {}),
          ...(p.linkedinUrl ? { linkedinUrl: p.linkedinUrl } : {}),
          order: p.order,
        })),
    },
    joinSection: {
      title: doc.joinSection.title,
      subtitle: doc.joinSection.subtitle,
      headline: doc.joinSection.headline,
      description: doc.joinSection.description,
      interestCategories: doc.joinSection.interestCategories.map((c) => ({
        name: c.name,
        subCategories: [...c.subCategories],
      })),
    },
    socialLinks: doc.socialLinks.map((s) => ({
      id: s.id,
      platform: s.platform,
      label: s.label,
      url: s.url,
    })),
    footer: {
      tagline: doc.footer.tagline,
      copyrightText: doc.footer.copyrightText,
      links:
        doc.footer.links.length > 0
          ? doc.footer.links.map((l) => ({
              id: l.id,
              label: l.label,
              url: l.url,
            }))
          : DEFAULT_FOOTER_LINKS,
    },
    updatedAt: doc.updatedAt.toISOString(),
    ...(doc.updatedBy ? { updatedBy: doc.updatedBy.toString() } : {}),
  };
}

async function resolveFeaturedProjects(
  featuredProjectIds: string[],
): Promise<ProjectDto[]> {
  if (featuredProjectIds.length === 0) {
    return [];
  }

  const objectIds = featuredProjectIds.map(
    (id) => new mongoose.Types.ObjectId(id),
  );
  const docs = await ProjectModel.find({
    _id: { $in: objectIds },
    status: { $in: ["active", "completed"] },
  });

  const byId = new Map<string, ProjectDto>();
  for (const doc of docs) {
    byId.set(doc._id.toString(), toProjectDto(doc));
  }

  const ordered: ProjectDto[] = [];
  for (const id of featuredProjectIds) {
    const project = byId.get(id);
    if (project) {
      ordered.push(project);
    }
  }
  return ordered;
}

const EVENT_BADGE_LABELS: Record<EventType, string> = {
  workshop: "Workshop",
  session: "Session",
  competition: "Competition",
  seminar: "Seminar",
  meetup: "Meetup",
};

function formatEventBadge(type: EventType | undefined): string {
  if (!type) return "Event";
  return EVENT_BADGE_LABELS[type];
}

function deduplicateHeroSlides(
  slides: HeroSlideConfigDto[],
): HeroSlideConfigDto[] {
  const seen = new Set<string>();
  const unique: HeroSlideConfigDto[] = [];
  for (const slide of slides) {
    const key = `${slide.targetType}:${slide.targetId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const trimmedCta = slide.ctaLabel?.trim();
    const trimmedStageLabel = slide.stageLabel?.trim();
    const stageEndsAtIso = slide.stageEndsAt
      ? new Date(slide.stageEndsAt).toISOString()
      : null;
    unique.push({
      targetType: slide.targetType,
      targetId: slide.targetId,
      ...(trimmedCta ? { ctaLabel: trimmedCta } : {}),
      ...(trimmedStageLabel ? { stageLabel: trimmedStageLabel } : {}),
      ...(stageEndsAtIso ? { stageEndsAt: stageEndsAtIso } : { stageEndsAt: null }),
    });
  }
  return unique;
}

async function resolveHeroSlides(
  slides: HeroSlideConfigDto[],
): Promise<HeroSlideDto[]> {
  if (slides.length === 0) {
    return [];
  }

  const eventIds = slides
    .filter((s) => s.targetType === "event")
    .map((s) => new mongoose.Types.ObjectId(s.targetId));
  const hackathonIds = slides
    .filter((s) => s.targetType === "hackathon")
    .map((s) => new mongoose.Types.ObjectId(s.targetId));

  const [eventDocs, hackathonDocs] = await Promise.all([
    eventIds.length > 0
      ? EventModel.find({
          _id: { $in: eventIds },
          isPublic: true,
          status: { $in: ["published", "completed"] },
        })
        .select(
          "title slug type startsAt endsAt registrationOpensAt registrationClosesAt venue banner status",
        )
        .lean()
      : Promise.resolve([]),
    hackathonIds.length > 0
      ? HackathonModel.find({
          _id: { $in: hackathonIds },
          status: { $nin: ["draft", "cancelled", "archived"] },
        })
          .select(
            "title slug startsAt endsAt registrationOpensAt registrationClosesAt venue banner status",
          )
          .lean()
      : Promise.resolve([]),
  ]);

  const now = Date.now();
  const eventsById = new Map(
    eventDocs.map((doc) => [doc._id.toString(), doc]),
  );
  const hackathonsById = new Map(
    hackathonDocs.map((doc) => [doc._id.toString(), doc]),
  );

  const hydrated: HeroSlideDto[] = [];
  for (const slide of slides) {
    if (slide.targetType === "event") {
      const ev = eventsById.get(slide.targetId);
      if (!ev) continue;
      const opensMs = new Date(ev.registrationOpensAt).getTime();
      const closesMs = new Date(ev.registrationClosesAt).getTime();
      const isOpen =
        ev.status === "published" && now >= opensMs && now <= closesMs;
      const defaultCta = isOpen ? "Register Now" : "Explore Event";
      hydrated.push({
        id: ev._id.toString(),
        targetType: "event",
        badge: formatEventBadge(ev.type),
        title: ev.title,
        startsAt: new Date(ev.startsAt).toISOString(),
        endsAt: new Date(ev.endsAt).toISOString(),
        registrationOpensAt: new Date(ev.registrationOpensAt).toISOString(),
        registrationClosesAt: new Date(ev.registrationClosesAt).toISOString(),
        status: ev.status,
        stageLabel: slide.stageLabel?.trim() || null,
        stageEndsAt: slide.stageEndsAt
          ? new Date(slide.stageEndsAt).toISOString()
          : null,
        venue: ev.venue,
        coverImageUrl: ev.banner?.url ?? null,
        ctaLabel: slide.ctaLabel?.trim() || defaultCta,
        ctaPath: ev.slug
          ? `/events/${ev.slug}`
          : `/events/${ev._id.toString()}`,
      });
    } else {
      const hack = hackathonsById.get(slide.targetId);
      if (!hack) continue;
      const closesMs = new Date(hack.registrationClosesAt).getTime();
      const isOpen = hack.status === "registration_open" && now <= closesMs;
      const defaultCta = isOpen ? "Register Now" : "View Details";
      hydrated.push({
        id: hack._id.toString(),
        targetType: "hackathon",
        badge: "Hackathon",
        title: hack.title,
        startsAt: new Date(hack.startsAt).toISOString(),
        endsAt: new Date(hack.endsAt).toISOString(),
        registrationOpensAt: new Date(hack.registrationOpensAt).toISOString(),
        registrationClosesAt: new Date(hack.registrationClosesAt).toISOString(),
        status: hack.status,
        stageLabel: slide.stageLabel?.trim() || null,
        stageEndsAt: slide.stageEndsAt
          ? new Date(slide.stageEndsAt).toISOString()
          : null,
        venue: hack.venue,
        coverImageUrl: hack.banner?.url ?? null,
        ctaLabel: slide.ctaLabel?.trim() || defaultCta,
        ctaPath: hack.slug
          ? `/events/${hack.slug}`
          : `/hackathons/${hack._id.toString()}`,
      });
    }
  }

  return hydrated;
}

export async function getHeroSelectableItems(): Promise<
  HeroSelectableItemDto[]
> {
  const [events, hackathons] = await Promise.all([
    EventModel.find({
      isPublic: true,
      status: { $in: ["published", "completed"] },
    })
      .select("title slug type startsAt venue banner status")
      .sort({ startsAt: -1 })
      .lean(),
    HackathonModel.find({
      status: { $nin: ["draft", "cancelled", "archived"] },
    })
      .select("title slug startsAt venue banner status")
      .sort({ startsAt: -1 })
      .lean(),
  ]);

  const items: HeroSelectableItemDto[] = [
    ...events.map((ev) => ({
      id: ev._id.toString(),
      title: ev.title,
      targetType: "event" as const,
      badge: formatEventBadge(ev.type),
      status: ev.status,
      slug: ev.slug || null,
      coverImageUrl: ev.banner?.url ?? null,
      startsAt: new Date(ev.startsAt).toISOString(),
      venue: ev.venue,
    })),
    ...hackathons.map((hack) => ({
      id: hack._id.toString(),
      title: hack.title,
      targetType: "hackathon" as const,
      badge: "Hackathon",
      status: hack.status,
      slug: hack.slug || null,
      coverImageUrl: hack.banner?.url ?? null,
      startsAt: new Date(hack.startsAt).toISOString(),
      venue: hack.venue,
    })),
  ];

  items.sort(
    (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
  );
  return items;
}

export async function getHomePage(): Promise<HomePageResponseDto> {
  const doc = await HomePageConfigModel.findOne({ key: "primary" });
  const config = toHomeConfigDto(doc);
  const [featuredProjects, heroSlides] = await Promise.all([
    resolveFeaturedProjects(config.projectsSection.featuredProjectIds),
    config.heroMode === "featured"
      ? resolveHeroSlides(config.heroSlides)
      : Promise.resolve([]),
  ]);
  const effectiveHeroMode: HeroMode =
    config.heroMode === "featured" && heroSlides.length > 0
      ? "featured"
      : "default";
  return { config, featuredProjects, effectiveHeroMode, heroSlides };
}

export async function updateHomePageConfig(
  actorId: string,
  actorRole: UserRole,
  input: UpdateHomePageConfigInput,
  meta: RequestMeta,
): Promise<HomePageResponseDto> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can update the club home page configuration");
  }

  const uniqueProjectIds = Array.from(
    new Set(input.projectsSection.featuredProjectIds),
  );
  if (uniqueProjectIds.length > 0) {
    const validCount = await ProjectModel.countDocuments({
      _id: {
        $in: uniqueProjectIds.map((id) => new mongoose.Types.ObjectId(id)),
      },
      status: { $in: ["active", "completed"] },
    });
    if (validCount !== uniqueProjectIds.length) {
      throw badRequest(
        "One or more selected featured projects do not exist or are not publicly visible (active/completed)",
      );
    }
  }

  const uniqueSlides = deduplicateHeroSlides(input.heroSlides);
  const eventSlideIds = uniqueSlides
    .filter((s) => s.targetType === "event")
    .map((s) => new mongoose.Types.ObjectId(s.targetId));
  const hackathonSlideIds = uniqueSlides
    .filter((s) => s.targetType === "hackathon")
    .map((s) => new mongoose.Types.ObjectId(s.targetId));

  if (eventSlideIds.length > 0) {
    const validEventsCount = await EventModel.countDocuments({
      _id: { $in: eventSlideIds },
      isPublic: true,
      status: { $in: ["published", "completed"] },
    });
    if (validEventsCount !== eventSlideIds.length) {
      throw badRequest(
        "One or more selected hero events do not exist or are not publicly visible",
      );
    }
  }

  if (hackathonSlideIds.length > 0) {
    const validHackathonsCount = await HackathonModel.countDocuments({
      _id: { $in: hackathonSlideIds },
      status: { $nin: ["draft", "cancelled", "archived"] },
    });
    if (validHackathonsCount !== hackathonSlideIds.length) {
      throw badRequest(
        "One or more selected hero hackathons do not exist or are not publicly visible",
      );
    }
  }

  const normalizedPeople = input.peopleSection.people.map((person, index) => ({
    id: person.id,
    group: person.group,
    name: person.name,
    role: person.role,
    imageUrl: person.imageUrl,
    ...(person.imagePublicId ? { imagePublicId: person.imagePublicId } : {}),
    canConnect: person.canConnect,
    ...(person.email ? { email: person.email.trim().toLowerCase() } : {}),
    ...(person.linkedinUrl ? { linkedinUrl: person.linkedinUrl.trim() } : {}),
    order: index,
  }));

  const normalizedLogo = input.navbarLogo?.url
    ? {
        url: input.navbarLogo.url.trim(),
        ...(input.navbarLogo.publicId
          ? { publicId: input.navbarLogo.publicId.trim() }
          : {}),
        alt: input.navbarLogo.alt.trim(),
      }
    : null;

  const normalizedPayload: UpdateHomePageConfigInput = {
    ...input,
    navbarLogo: normalizedLogo,
    heroMode: input.heroMode,
    heroSlides: uniqueSlides,
    projectsSection: {
      ...input.projectsSection,
      featuredProjectIds: uniqueProjectIds,
    },
    peopleSection: {
      ...input.peopleSection,
      people: normalizedPeople,
    },
  };

  let removedPublicIds: string[] = [];

  const updatedDoc = await withTransaction(async (session) => {
    const existing = await HomePageConfigModel.findOne({
      key: "primary",
    }).session(session);

    if (existing) {
      const nextPublicIds = new Set(
        normalizedPeople
          .map((p) => p.imagePublicId)
          .filter((id): id is string => Boolean(id)),
      );
      removedPublicIds = existing.peopleSection.people
        .map((p) => p.imagePublicId)
        .filter(
          (id): id is string =>
            typeof id === "string" && id.length > 0 && !nextPublicIds.has(id),
        );

      const prevLogoPublicId = existing.navbarLogo?.publicId;
      const nextLogoPublicId = normalizedLogo?.publicId;
      if (prevLogoPublicId && prevLogoPublicId !== nextLogoPublicId) {
        removedPublicIds.push(prevLogoPublicId);
      }
    }

    const saved = await HomePageConfigModel.findOneAndUpdate(
      { key: "primary" },
      {
        $set: {
          key: "primary",
          maintenance: {
            enabled: normalizedPayload.maintenance.enabled,
            title:
              (normalizedPayload.maintenance.title ?? "").trim() ||
              DEFAULT_HOME_PAGE_CONFIG.maintenance.title,
            message:
              (normalizedPayload.maintenance.message ?? "").trim() ||
              DEFAULT_HOME_PAGE_CONFIG.maintenance.message,
            expectedReturnAt: normalizedPayload.maintenance.expectedReturnAt
              ? new Date(normalizedPayload.maintenance.expectedReturnAt)
              : null,
            startsAt: normalizedPayload.maintenance.startsAt
              ? new Date(normalizedPayload.maintenance.startsAt)
              : null,
            updatedAt: new Date(),
            updatedBy: new mongoose.Types.ObjectId(actorId),
          },
          heroMode: normalizedPayload.heroMode,
          heroSlides: uniqueSlides.map((s) => ({
            targetType: s.targetType,
            targetId: new mongoose.Types.ObjectId(s.targetId),
            ...(s.ctaLabel ? { ctaLabel: s.ctaLabel } : {}),
          })),
          hero: normalizedPayload.hero,
          about: normalizedPayload.about,
          projectsSection: {
            label: normalizedPayload.projectsSection.label,
            featuredProjectIds: uniqueProjectIds.map(
              (id) => new mongoose.Types.ObjectId(id),
            ),
          },
          eventsSection: normalizedPayload.eventsSection,
          peopleSection: normalizedPayload.peopleSection,
          joinSection: normalizedPayload.joinSection,
          socialLinks: normalizedPayload.socialLinks,
          footer: normalizedPayload.footer,
          updatedBy: new mongoose.Types.ObjectId(actorId),
          ...(normalizedLogo ? { navbarLogo: normalizedLogo } : {}),
        },
        ...(!normalizedLogo ? { $unset: { navbarLogo: "" } } : {}),
      },
      { upsert: true, returnDocument: "after", session },
    );

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "HOME_CONFIG_UPDATED",
        targetType: "HomePageConfig",
        targetId: saved._id.toString(),
        after: {
          maintenanceEnabled: normalizedPayload.maintenance.enabled,
          heroMode: normalizedPayload.heroMode,
          heroSlidesCount: uniqueSlides.length,
          peopleCount: normalizedPeople.length,
          featuredProjectIds: uniqueProjectIds,
          socialLinksCount: normalizedPayload.socialLinks.length,
        },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return saved;
  });

  if (removedPublicIds.length > 0) {
    const logger = getLogger();
    await Promise.allSettled(
      removedPublicIds.map(async (publicId) => {
        try {
          await mediaStorage.deleteImage(publicId);
        } catch (err) {
          logger.warn(
            { err, publicId },
            "Failed to delete unused Cloudinary home person image",
          );
        }
      }),
    );
  }

  const config = toHomeConfigDto(updatedDoc);
  maintenanceCache = {
    enabled: config.maintenance.enabled,
    startsAt: config.maintenance.startsAt
      ? new Date(config.maintenance.startsAt)
      : null,
    expiresAt: Date.now() + MAINTENANCE_CACHE_TTL_MS,
  };
  const [featuredProjects, heroSlides] = await Promise.all([
    resolveFeaturedProjects(config.projectsSection.featuredProjectIds),
    config.heroMode === "featured"
      ? resolveHeroSlides(config.heroSlides)
      : Promise.resolve([]),
  ]);
  const effectiveHeroMode: HeroMode =
    config.heroMode === "featured" && heroSlides.length > 0
      ? "featured"
      : "default";
  return { config, featuredProjects, effectiveHeroMode, heroSlides };
}

export async function uploadHomePersonMedia(
  actorRole: UserRole,
  buffer: Buffer,
): Promise<UploadedMediaAsset> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can upload home page portraits");
  }
  assertValidRasterImage(buffer);
  return mediaStorage.uploadImage(buffer, "home-people");
}

export async function uploadHomeLogoMedia(
  actorRole: UserRole,
  buffer: Buffer,
): Promise<UploadedMediaAsset> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can upload navbar logos");
  }
  assertValidRasterImage(buffer);
  return mediaStorage.uploadImage(buffer, "home-branding");
}

const MAINTENANCE_CACHE_TTL_MS = 5_000;
let maintenanceCache: {
  enabled: boolean;
  startsAt: Date | null;
  expiresAt: number;
} | null = null;

export async function isMaintenanceEnabled(): Promise<boolean> {
  const now = Date.now();
  if (maintenanceCache && maintenanceCache.expiresAt > now) {
    return getMaintenancePhase(maintenanceCache, now) === "active";
  }

  const doc = await HomePageConfigModel.findOne({ key: "primary" })
    .select("maintenance.enabled maintenance.startsAt")
    .lean();
  const enabled = Boolean(doc?.maintenance?.enabled);
  const startsAt = doc?.maintenance?.startsAt
    ? new Date(doc.maintenance.startsAt)
    : null;
  maintenanceCache = {
    enabled,
    startsAt,
    expiresAt: now + MAINTENANCE_CACHE_TTL_MS,
  };
  return getMaintenancePhase(maintenanceCache, now) === "active";
}

export async function getPublicSiteStatus(): Promise<SiteStatusDto> {
  const doc = await HomePageConfigModel.findOne({ key: "primary" })
    .select(
      "maintenance.enabled maintenance.title maintenance.message maintenance.startsAt maintenance.expectedReturnAt",
    )
    .lean();
  const m = doc?.maintenance;
  const enabled = Boolean(m?.enabled);
  const startsAtDate = m?.startsAt ? new Date(m.startsAt) : null;
  maintenanceCache = {
    enabled,
    startsAt: startsAtDate,
    expiresAt: Date.now() + MAINTENANCE_CACHE_TTL_MS,
  };
  const maintenance: MaintenanceDto = {
    enabled,
    title:
      (m?.title ?? "").trim() || DEFAULT_HOME_PAGE_CONFIG.maintenance.title,
    message:
      (m?.message ?? "").trim() ||
      DEFAULT_HOME_PAGE_CONFIG.maintenance.message,
    startsAt: startsAtDate ? startsAtDate.toISOString() : null,
    expectedReturnAt: m?.expectedReturnAt
      ? new Date(m.expectedReturnAt).toISOString()
      : null,
  };
  return {
    maintenance,
    phase: getMaintenancePhase(maintenance),
  };
}

export async function updateMaintenanceConfig(
  actorId: string,
  actorRole: UserRole,
  input: MaintenanceDto,
  meta: RequestMeta,
): Promise<SiteStatusDto> {
  if (actorRole !== "admin") {
    throw forbidden("Only admins can update site maintenance settings");
  }

  const nextMaintenance = {
    enabled: input.enabled,
    title:
      (input.title ?? "").trim() ||
      DEFAULT_HOME_PAGE_CONFIG.maintenance.title ||
      "We're tuning a few things",
    message:
      (input.message ?? "").trim() ||
      DEFAULT_HOME_PAGE_CONFIG.maintenance.message ||
      "The IoT Club portal is taking a quick pit stop for updates. Check back in a bit.",
    startsAt: input.startsAt ? new Date(input.startsAt) : null,
    expectedReturnAt: input.expectedReturnAt
      ? new Date(input.expectedReturnAt)
      : null,
    updatedAt: new Date(),
    updatedBy: new mongoose.Types.ObjectId(actorId),
  };

  const saved = await withTransaction(async (session) => {
    const existing = await HomePageConfigModel.findOne({
      key: "primary",
    }).session(session);

    let updated: IHomePageConfig | null;
    if (existing) {
      updated = await HomePageConfigModel.findOneAndUpdate(
        { key: "primary" },
        {
          $set: {
            maintenance: nextMaintenance,
            updatedBy: new mongoose.Types.ObjectId(actorId),
          },
        },
        { returnDocument: "after", session },
      );
    } else {
      const created = new HomePageConfigModel({
        key: "primary",
        hero: DEFAULT_HOME_PAGE_CONFIG.hero,
        about: DEFAULT_HOME_PAGE_CONFIG.about,
        projectsSection: {
          label: DEFAULT_HOME_PAGE_CONFIG.projectsSection.label,
          featuredProjectIds: [],
        },
        eventsSection: DEFAULT_HOME_PAGE_CONFIG.eventsSection,
        peopleSection: DEFAULT_HOME_PAGE_CONFIG.peopleSection,
        joinSection: DEFAULT_HOME_PAGE_CONFIG.joinSection,
        socialLinks: DEFAULT_HOME_PAGE_CONFIG.socialLinks,
        footer: DEFAULT_HOME_PAGE_CONFIG.footer,
        heroMode: DEFAULT_HOME_PAGE_CONFIG.heroMode,
        heroSlides: [],
        maintenance: nextMaintenance,
        updatedBy: new mongoose.Types.ObjectId(actorId),
      });
      updated = await created.save({ session });
    }

    if (!updated) {
      throw badRequest("Failed to update maintenance settings");
    }

    await recordAuditLog(
      {
        actorId,
        actorRole,
        action: "MAINTENANCE_MODE_UPDATED",
        targetType: "HomePageConfig",
        targetId: updated._id.toString(),
        after: {
          enabled: nextMaintenance.enabled,
          expectedReturnAt: nextMaintenance.expectedReturnAt
            ? nextMaintenance.expectedReturnAt.toISOString()
            : null,
        },
        requestId: meta.requestId,
        ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}),
        ...(meta.userAgent ? { userAgent: meta.userAgent } : {}),
      },
      session,
    );

    return updated;
  });

  const savedStartsAt = saved.maintenance?.startsAt
    ? new Date(saved.maintenance.startsAt)
    : null;
  maintenanceCache = {
    enabled: Boolean(saved.maintenance?.enabled),
    startsAt: savedStartsAt,
    expiresAt: Date.now() + MAINTENANCE_CACHE_TTL_MS,
  };

  const maintenance: MaintenanceDto = {
    enabled: Boolean(saved.maintenance?.enabled),
    title:
      (saved.maintenance?.title ?? "").trim() ||
      DEFAULT_HOME_PAGE_CONFIG.maintenance.title,
    message:
      (saved.maintenance?.message ?? "").trim() ||
      DEFAULT_HOME_PAGE_CONFIG.maintenance.message,
    startsAt: savedStartsAt ? savedStartsAt.toISOString() : null,
    expectedReturnAt: saved.maintenance?.expectedReturnAt
      ? new Date(saved.maintenance.expectedReturnAt).toISOString()
      : null,
  };

  return {
    maintenance,
    phase: getMaintenancePhase(maintenance),
  };
}
