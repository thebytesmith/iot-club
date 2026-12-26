import mongoose, { Schema, type Document, type Types } from "mongoose";
import {
  PROJECT_CATEGORIES,
  PROJECT_MEMBER_ROLES,
  PROJECT_MEMBERSHIP_STATUSES,
  PROJECT_STATUSES,
  type ProjectCategory,
  type ProjectMemberRole,
  type ProjectMembershipStatus,
  type ProjectStatus,
} from "@iot-club/shared";

interface IProjectImage {
  _id: Types.ObjectId;
  url: string;
  publicId: string;
  alt?: string;
  isCover: boolean;
}

export interface IProject extends Document {
  title: string;
  slug: string;
  summary: string;
  description: string;
  status: ProjectStatus;
  category?: ProjectCategory;
  tags: string[];
  hardwareStack: string[];
  techStack: string[];
  images: IProjectImage[];
  repositoryUrl?: string;
  demoUrl?: string;
  documentationUrl?: string;
  openForContributors: boolean;
  lookingForRoles: string[];
  createdBy: Types.ObjectId;
  reviewedBy?: Types.ObjectId;
  reviewReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const projectImageSubSchema = new Schema<IProjectImage>(
  {
    url: { type: String, required: true, trim: true, maxlength: 500 },
    publicId: { type: String, required: true, trim: true, maxlength: 240 },
    alt: { type: String, trim: true, maxlength: 160 },
    isCover: { type: Boolean, default: false, required: true },
  },
  { _id: true },
);

const projectSchema = new Schema<IProject>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 140,
    },
    summary: { type: String, required: true, trim: true, maxlength: 500 },
    description: { type: String, required: true, trim: true, maxlength: 6000 },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: "draft",
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: PROJECT_CATEGORIES,
      index: true,
    },
    tags: [{ type: String, trim: true, maxlength: 40 }],
    hardwareStack: { type: [String], default: [] },
    techStack: { type: [String], default: [] },
    images: { type: [projectImageSubSchema], default: [] },
    repositoryUrl: { type: String, trim: true, maxlength: 500 },
    demoUrl: { type: String, trim: true, maxlength: 500 },
    documentationUrl: { type: String, trim: true, maxlength: 500 },
    openForContributors: { type: Boolean, default: false, required: true },
    lookingForRoles: { type: [String], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewReason: { type: String, maxlength: 500 },
  },
  { timestamps: true },
);

export const ProjectModel = mongoose.model<IProject>("Project", projectSchema);

export interface IProjectMembership extends Document {
  projectId: Types.ObjectId;
  userId: Types.ObjectId;
  role: ProjectMemberRole;
  status: ProjectMembershipStatus;
  joinedAt?: Date;
  leftAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const projectMembershipSchema = new Schema<IProjectMembership>(
  {
    projectId: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    role: { type: String, enum: PROJECT_MEMBER_ROLES, required: true },
    status: {
      type: String,
      enum: PROJECT_MEMBERSHIP_STATUSES,
      required: true,
      index: true,
    },
    joinedAt: { type: Date },
    leftAt: { type: Date },
  },
  { timestamps: true },
);

projectMembershipSchema.index(
  { projectId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["requested", "invited", "active"] },
    },
  },
);

export const ProjectMembershipModel = mongoose.model<IProjectMembership>(
  "ProjectMembership",
  projectMembershipSchema,
);

export interface IProjectUpdate extends Document {
  projectId: Types.ObjectId;
  authorId: Types.ObjectId;
  title: string;
  body: string;
  milestoneTag?: string;
  createdAt: Date;
}

const projectUpdateSchema = new Schema<IProjectUpdate>(
  {
    projectId: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    milestoneTag: { type: String, trim: true, maxlength: 60 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const ProjectUpdateModel = mongoose.model<IProjectUpdate>(
  "ProjectUpdate",
  projectUpdateSchema,
);
