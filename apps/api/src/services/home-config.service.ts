import mongoose from "mongoose";
import {
  DEFAULT_FOOTER_LINKS,
  DEFAULT_HOME_PAGE_CONFIG,
  type HomePageConfigDto,
  type HomePageResponseDto,
  type ProjectDto,
  type UpdateHomePageConfigInput,
  type UserRole,
} from "@iot-club/shared";
import { getLogger } from "../config/logger.js";
import { withTransaction } from "../db/connection.js";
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

export async function getHomePage(): Promise<HomePageResponseDto> {
  const doc = await HomePageConfigModel.findOne({ key: "primary" });
  const config = toHomeConfigDto(doc);
  const featuredProjects = await resolveFeaturedProjects(
    config.projectsSection.featuredProjectIds,
  );
  return { config, featuredProjects };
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
  const featuredProjects = await resolveFeaturedProjects(
    config.projectsSection.featuredProjectIds,
  );
  return { config, featuredProjects };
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
