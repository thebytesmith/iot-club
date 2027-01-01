import { z } from "zod";
import type { UserRole, UserStatus } from "../enums.js";
import { httpsUrlSchema, objectIdSchema } from "./common.js";
import type { ProjectDto } from "./projects.js";

export const HOME_PERSON_GROUPS = ["faculty", "team"] as const;
export type HomePersonGroup = (typeof HOME_PERSON_GROUPS)[number];

export const HOME_SOCIAL_PLATFORMS = [
  "github",
  "instagram",
  "whatsapp",
  "linkedin",
  "youtube",
  "website",
] as const;
export type HomeSocialPlatform = (typeof HOME_SOCIAL_PLATFORMS)[number];

export const HERO_MODES = ["default", "featured"] as const;
export type HeroMode = (typeof HERO_MODES)[number];

export const HERO_SLIDE_TARGET_TYPES = ["event", "hackathon"] as const;
export type HeroSlideTargetType = (typeof HERO_SLIDE_TARGET_TYPES)[number];

export const heroSlideConfigSchema = z
  .object({
    targetType: z.enum(HERO_SLIDE_TARGET_TYPES),
    targetId: objectIdSchema,
    ctaLabel: z.string().trim().max(32).optional(),
    stageLabel: z.string().trim().max(40).optional(),
    stageEndsAt: z.iso.datetime().nullable().optional(),
  })
  .strict();

export const personImageUrlSchema = z
  .string()
  .trim()
  .min(1, "Image URL is required")
  .max(500)
  .refine((val) => val.startsWith("https://"), {
    error: "Image must be an https:// URL",
  });

export const homeNavbarLogoSchema = z
  .object({
    url: personImageUrlSchema,
    publicId: z.string().trim().max(240).optional(),
    alt: z.string().trim().min(2).max(120).default("IoT Club"),
  })
  .strict();

export const footerLinkUrlSchema = z
  .string()
  .trim()
  .min(1, "Link URL is required")
  .max(300)
  .refine(
    (val) => {
      if (val.startsWith("/")) {
        return !val.startsWith("//") && !val.includes("..");
      }
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    {
      error:
        "Footer link must be a safe relative path starting with / or an https:// URL",
    },
  );

export const homeFooterLinkSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    label: z.string().trim().min(1).max(40),
    url: footerLinkUrlSchema,
  })
  .strict();

export const linkedinUrlSchema = z
  .url("Must be a valid LinkedIn URL")
  .trim()
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return (
          parsed.protocol === "https:" &&
          (parsed.hostname === "linkedin.com" ||
            parsed.hostname.endsWith(".linkedin.com"))
        );
      } catch {
        return false;
      }
    },
    { error: "LinkedIn URL must be an https://linkedin.com link" },
  );

export const homePersonSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    group: z.enum(HOME_PERSON_GROUPS),
    name: z.string().trim().min(2).max(100),
    role: z.string().trim().min(2).max(120),
    imageUrl: personImageUrlSchema,
    imagePublicId: z.string().trim().max(240).optional(),
    canConnect: z.boolean().default(false),
    email: z
      .email("Invalid contact email")
      .trim()
      .toLowerCase()
      .max(254)
      .optional()
      .or(z.literal("")),
    linkedinUrl: linkedinUrlSchema.optional().or(z.literal("")),
    order: z.coerce.number().int().min(0).max(500).default(0),
  })
  .strict()
  .superRefine((person, ctx) => {
    const hasEmail = Boolean(person.email && person.email.trim().length > 0);
    const hasLinkedin = Boolean(
      person.linkedinUrl && person.linkedinUrl.trim().length > 0,
    );
    if (person.canConnect && !hasEmail && !hasLinkedin) {
      ctx.addIssue({
        code: "custom",
        message:
          "Provide an email or LinkedIn URL when Connect popup is enabled",
        path: ["email"],
      });
    }
  });

export const homeSocialLinkSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    platform: z.enum(HOME_SOCIAL_PLATFORMS),
    label: z.string().trim().min(2).max(80),
    url: httpsUrlSchema,
  })
  .strict();

export const homeInterestCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    subCategories: z.array(z.string().trim().min(2).max(120)).min(1).max(15),
  })
  .strict();

export const DEFAULT_FOOTER_LINKS: Array<z.infer<typeof homeFooterLinkSchema>> =
  [
    { id: "footer-home", label: "Home", url: "/" },
    { id: "footer-projects", label: "Projects", url: "/projects" },
    { id: "footer-events", label: "Events", url: "/events" },
    { id: "footer-hackathons", label: "Hackathons", url: "/hackathons" },
    { id: "footer-people", label: "People", url: "/people" },
    { id: "footer-join", label: "Join", url: "/join" },
  ];

export const maintenanceSchema = z
  .object({
    enabled: z.boolean().default(false),
    title: z.string().trim().max(80).optional(),
    message: z.string().trim().max(280).optional(),
    startsAt: z.iso.datetime({ offset: true }).nullable().optional(),
    expectedReturnAt: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.startsAt && val.expectedReturnAt) {
      if (new Date(val.expectedReturnAt) <= new Date(val.startsAt)) {
        ctx.addIssue({
          code: "custom",
          path: ["expectedReturnAt"],
          message: "Expected return time must be after scheduled start time",
        });
      }
    }
  });

export type MaintenancePhase = "off" | "scheduled" | "active";

const MAINTENANCE_BYPASS_ROLES = new Set<UserRole>(["core", "admin"]);

/** Returns true only for active privileged staff roles (`core`, `admin`). */
export function canBypassMaintenance(
  user:
    | {
        role?: UserRole | null | undefined;
        status?: UserStatus | null | undefined;
      }
    | null
    | undefined,
): boolean {
  if (!user || !user.role) return false;
  if (
    user.status !== undefined &&
    user.status !== null &&
    user.status !== "active"
  ) {
    return false;
  }
  return MAINTENANCE_BYPASS_ROLES.has(user.role);
}

export function getMaintenancePhase(
  maintenance:
    | {
        enabled?: boolean | undefined;
        startsAt?: string | Date | null | undefined;
      }
    | null
    | undefined,
  now: Date | number = Date.now(),
): MaintenancePhase {
  if (!maintenance) return "off";
  if (maintenance.enabled) return "active";
  if (maintenance.startsAt) {
    const startsAtMs = new Date(maintenance.startsAt).getTime();
    const nowMs = typeof now === "number" ? now : now.getTime();
    if (Number.isFinite(startsAtMs) && Number.isFinite(nowMs)) {
      return nowMs >= startsAtMs ? "active" : "scheduled";
    }
  }
  return "off";
}

export const updateHomePageConfigSchema = z
  .object({
    navbarLogo: homeNavbarLogoSchema.nullable().optional(),
    maintenance: maintenanceSchema.default({
      enabled: false,
      title: "We're tuning a few things",
      message:
        "The IoT Club portal is taking a quick pit stop for updates. Check back in a bit.",
      startsAt: null,
      expectedReturnAt: null,
    }),
    heroMode: z.enum(HERO_MODES).default("default"),
    heroSlides: z.array(heroSlideConfigSchema).max(5).default([]),
    hero: z
      .object({
        eyebrow: z.string().trim().min(2).max(120),
        titleTop: z.string().trim().min(1).max(20),
        titleBottom: z.string().trim().min(1).max(30),
        statement: z.string().trim().min(2).max(120),
        tagline: z.string().trim().min(5).max(300),
      })
      .strict(),
    about: z
      .object({
        headline: z.string().trim().min(2).max(120),
        subtext: z.string().trim().min(10).max(800),
        caption: z.string().trim().min(2).max(120),
      })
      .strict(),
    projectsSection: z
      .object({
        label: z.string().trim().min(2).max(80),
        featuredProjectIds: z.array(objectIdSchema).max(6),
      })
      .strict(),
    eventsSection: z
      .object({
        title: z.string().trim().min(2).max(60),
        subtitle: z.string().trim().min(2).max(200),
      })
      .strict(),
    peopleSection: z
      .object({
        title: z.string().trim().min(2).max(60),
        subtitle: z.string().trim().min(2).max(200),
        people: z.array(homePersonSchema).max(30),
      })
      .strict(),
    joinSection: z
      .object({
        title: z.string().trim().min(2).max(60),
        subtitle: z.string().trim().min(2).max(160),
        headline: z.string().trim().min(2).max(120),
        description: z.string().trim().min(10).max(600),
        interestCategories: z.array(homeInterestCategorySchema).min(1).max(10),
      })
      .strict(),
    socialLinks: z.array(homeSocialLinkSchema).max(8),
    footer: z
      .object({
        tagline: z.string().trim().min(2).max(200),
        copyrightText: z.string().trim().min(2).max(120),
        links: z
          .array(homeFooterLinkSchema)
          .min(1)
          .max(10)
          .default(DEFAULT_FOOTER_LINKS),
      })
      .strict(),
  })
  .strict();

export type HomeNavbarLogoDto = z.infer<typeof homeNavbarLogoSchema>;
export type HomeFooterLinkDto = z.infer<typeof homeFooterLinkSchema>;
export type HomePersonDto = z.infer<typeof homePersonSchema>;
export type HomeSocialLinkDto = z.infer<typeof homeSocialLinkSchema>;
export type HomeInterestCategoryDto = z.infer<
  typeof homeInterestCategorySchema
>;
export type HeroSlideConfigDto = z.infer<typeof heroSlideConfigSchema>;
export type MaintenanceDto = z.infer<typeof maintenanceSchema>;
export interface SiteStatusDto {
  maintenance: MaintenanceDto;
  phase: MaintenancePhase;
}
export type UpdateHomePageConfigInput = z.infer<
  typeof updateHomePageConfigSchema
>;

export interface HeroSlideDto {
  id: string;
  targetType: HeroSlideTargetType;
  badge: string;
  title: string;
  startsAt: string;
  endsAt?: string | null;
  registrationOpensAt?: string | null;
  registrationClosesAt?: string | null;
  status?: string;
  stageLabel?: string | null;
  stageEndsAt?: string | null;
  venue: string;
  coverImageUrl: string | null;
  ctaLabel: string;
  ctaPath: string;
}

export interface HeroSelectableItemDto {
  id: string;
  title: string;
  targetType: HeroSlideTargetType;
  badge: string;
  status: string;
  slug: string | null;
  coverImageUrl: string | null;
  startsAt: string;
  venue: string;
}

export interface HomePageConfigDto extends UpdateHomePageConfigInput {
  navbarLogo?: HomeNavbarLogoDto | null;
  updatedAt: string | null;
  updatedBy?: string;
}

export interface HomePageResponseDto {
  config: HomePageConfigDto;
  featuredProjects: ProjectDto[];
  effectiveHeroMode?: HeroMode;
  heroSlides?: HeroSlideDto[];
}

export const DEFAULT_HOME_PAGE_CONFIG: Omit<HomePageConfigDto, "updatedAt"> = {
  navbarLogo: null,
  maintenance: {
    enabled: false,
    title: "We're tuning a few things",
    message:
      "The IoT Club portal is taking a quick pit stop for updates. Check back in a bit.",
    startsAt: null,
    expectedReturnAt: null,
  },
  heroMode: "default",
  heroSlides: [],
  hero: {
    eyebrow: "THE COLLEGE COMMUNITY FOR HARDWARE MINDS",
    titleTop: "IOT",
    titleBottom: "Club",
    statement: "Where code meets the physical world",
    tagline:
      "A space to explore embedded systems, tinker with electronics, and turn curious ideas into connected things.",
  },
  about: {
    headline: "A place for hardware minds.",
    subtext:
      "We're a college community of curious makers, coders, and tinkerers. We learn by trying, share what we discover, and turn ideas into things you can actually touch.",
    caption: "IDEA → EXPERIMENT → SOMETHING REAL",
  },
  projectsSection: {
    label: "FEATURED PROJECTS",
    featuredProjectIds: [],
  },
  eventsSection: {
    title: "Events",
    subtitle: "Workshops, hardware sprints, and technical sessions",
  },
  peopleSection: {
    title: "People",
    subtitle: "Faculty advisors and student leads",
    people: [],
  },
  joinSection: {
    title: "Join",
    subtitle: "Membership Application",
    headline: "Apply to Join",
    description:
      "Fill out the form below to apply. Once our team approves your application, you can create your member account using the same email.",
    interestCategories: [
      {
        name: "Creative & Design",
        subCategories: [
          "UI/UX & Product Design",
          "Graphic Design & Branding",
          "Video Editing & Motion Graphics",
          "Photography & Social Media Content",
        ],
      },
      {
        name: "Event Management",
        subCategories: [
          "Workshops & Technical Sessions",
          "Hackathons & Competitions",
          "Logistics & Operations",
          "Hospitality & Stage Management",
        ],
      },
      {
        name: "Outreach",
        subCategories: [
          "Sponsorships & Partnerships",
          "Community & Campus PR",
          "Content & Copywriting",
          "External Relations",
        ],
      },
      {
        name: "Tech",
        subCategories: [
          "Embedded Systems & Microcontrollers",
          "PCB Design & Hardware Prototyping",
          "Robotics & Sensors",
          "Full-Stack & IoT Dashboards",
          "Cloud, MQTT & Edge AI",
        ],
      },
    ],
  },
  socialLinks: [],
  footer: {
    tagline: "IoT Club - School of Instrumentation",
    copyrightText: "IoT Club - School of Instrumentation",
    links: DEFAULT_FOOTER_LINKS,
  },
};
