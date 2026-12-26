import { z } from "zod";
import {
  PROJECT_CATEGORIES,
  PROJECT_MEMBER_ROLES,
  PROJECT_STATUSES,
  type PROJECT_MEMBERSHIP_STATUSES,
  type ProjectCategory,
} from "../enums.js";
import { httpsUrlSchema, objectIdSchema } from "./common.js";

const stackListSchema = z
  .array(z.string().trim().min(1).max(60))
  .max(20)
  .transform((items) =>
    Array.from(new Set(items.map((item) => item.trim()).filter(Boolean))),
  );

export const createProjectSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    summary: z.string().trim().min(10).max(500),
    description: z.string().trim().min(20).max(6000),
    category: z.enum(PROJECT_CATEGORIES).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
    hardwareStack: stackListSchema.default([]),
    techStack: stackListSchema.default([]),
    repositoryUrl: httpsUrlSchema.optional(),
    demoUrl: httpsUrlSchema.optional(),
    documentationUrl: httpsUrlSchema.optional(),
    openForContributors: z.boolean().default(false),
    lookingForRoles: stackListSchema.default([]),
    submitForApproval: z.boolean().default(false),
  })
  .strict();

export const updateProjectSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    summary: z.string().trim().min(10).max(500).optional(),
    description: z.string().trim().min(20).max(6000).optional(),
    category: z.enum(PROJECT_CATEGORIES).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    hardwareStack: stackListSchema.optional(),
    techStack: stackListSchema.optional(),
    repositoryUrl: httpsUrlSchema.nullable().optional(),
    demoUrl: httpsUrlSchema.nullable().optional(),
    documentationUrl: httpsUrlSchema.nullable().optional(),
    openForContributors: z.boolean().optional(),
    lookingForRoles: stackListSchema.optional(),
  })
  .strict();

export const reviewProjectSchema = z
  .object({
    status: z.enum([
      "active",
      "rejected",
      "completed",
      "archived",
      "pending_approval",
    ]),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const inviteProjectMemberSchema = z
  .object({
    userId: objectIdSchema,
    role: z.enum(PROJECT_MEMBER_ROLES).default("contributor"),
  })
  .strict();

export const transferProjectLeadershipSchema = z
  .object({
    newLeaderUserId: objectIdSchema,
  })
  .strict();

export const reviewProjectJoinRequestSchema = z
  .object({
    action: z.enum(["approve", "reject"]),
  })
  .strict();

export const createProjectUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    body: z.string().trim().min(10).max(4000),
    milestoneTag: z.string().trim().max(60).optional(),
  })
  .strict();

export const projectListQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(PROJECT_STATUSES).optional(),
    category: z.enum(PROJECT_CATEGORIES).optional(),
    openForContributors: z.enum(["true", "false"]).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export interface ProjectImageDto {
  id: string;
  url: string;
  publicId: string;
  alt?: string;
  isCover: boolean;
}

export interface ProjectDto {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  status: (typeof PROJECT_STATUSES)[number];
  category?: ProjectCategory;
  tags: string[];
  hardwareStack: string[];
  techStack: string[];
  images: ProjectImageDto[];
  repositoryUrl?: string;
  demoUrl?: string;
  documentationUrl?: string;
  openForContributors: boolean;
  lookingForRoles: string[];
  createdBy: string;
  reviewedBy?: string;
  reviewReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMembershipDto {
  id: string;
  projectId: string;
  userId: string;
  role: (typeof PROJECT_MEMBER_ROLES)[number];
  status: (typeof PROJECT_MEMBERSHIP_STATUSES)[number];
  joinedAt?: string;
  leftAt?: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    department?: string;
  };
}

export interface ProjectInviteDto {
  id: string;
  projectId: string;
  role: (typeof PROJECT_MEMBER_ROLES)[number];
  status: (typeof PROJECT_MEMBERSHIP_STATUSES)[number];
  createdAt: string;
  project: {
    id: string;
    title: string;
    summary: string;
    status: (typeof PROJECT_STATUSES)[number];
  };
}

export interface ProjectUpdateDto {
  id: string;
  projectId: string;
  authorId: string;
  title: string;
  body: string;
  milestoneTag?: string;
  createdAt: string;
  author?: {
    id: string;
    fullName: string;
  };
}
