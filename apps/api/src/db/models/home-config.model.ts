import mongoose, { Schema, type Document } from "mongoose";
import type {
  HomeFooterLinkDto,
  HomeInterestCategoryDto,
  HomeNavbarLogoDto,
  HomePersonDto,
  HomeSocialLinkDto,
} from "@iot-club/shared";

export interface IHomePageConfig extends Document {
  key: "primary";
  navbarLogo?: HomeNavbarLogoDto;
  hero: {
    eyebrow: string;
    titleTop: string;
    titleBottom: string;
    statement: string;
    tagline: string;
  };
  about: {
    headline: string;
    subtext: string;
    caption: string;
  };
  projectsSection: {
    label: string;
    featuredProjectIds: mongoose.Types.ObjectId[];
  };
  eventsSection: {
    title: string;
    subtitle: string;
  };
  peopleSection: {
    title: string;
    subtitle: string;
    people: HomePersonDto[];
  };
  joinSection: {
    title: string;
    subtitle: string;
    headline: string;
    description: string;
    interestCategories: HomeInterestCategoryDto[];
  };
  socialLinks: HomeSocialLinkDto[];
  footer: {
    tagline: string;
    copyrightText: string;
    links: HomeFooterLinkDto[];
  };
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const homePersonSubSchema = new Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 64 },
    group: { type: String, enum: ["faculty", "team"], required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    role: { type: String, required: true, trim: true, maxlength: 120 },
    imageUrl: { type: String, required: true, trim: true, maxlength: 500 },
    imagePublicId: { type: String, trim: true, maxlength: 240 },
    canConnect: { type: Boolean, default: false, required: true },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    linkedinUrl: { type: String, trim: true, maxlength: 500 },
    order: { type: Number, default: 0, required: true },
  },
  { _id: false },
);

const homeSocialLinkSubSchema = new Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 64 },
    platform: {
      type: String,
      enum: [
        "github",
        "instagram",
        "whatsapp",
        "linkedin",
        "youtube",
        "website",
      ],
      required: true,
    },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    url: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { _id: false },
);

const homeInterestCategorySubSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    subCategories: [{ type: String, trim: true, maxlength: 120 }],
  },
  { _id: false },
);

const homeNavbarLogoSubSchema = new Schema(
  {
    url: { type: String, required: true, trim: true, maxlength: 500 },
    publicId: { type: String, trim: true, maxlength: 240 },
    alt: { type: String, required: true, trim: true, maxlength: 120 },
  },
  { _id: false },
);

const homeFooterLinkSubSchema = new Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 64 },
    label: { type: String, required: true, trim: true, maxlength: 40 },
    url: { type: String, required: true, trim: true, maxlength: 300 },
  },
  { _id: false },
);

const homePageConfigSchema = new Schema<IHomePageConfig>(
  {
    key: {
      type: String,
      enum: ["primary"],
      default: "primary",
      unique: true,
      required: true,
    },
    navbarLogo: { type: homeNavbarLogoSubSchema, required: false },
    hero: {
      eyebrow: { type: String, required: true, trim: true, maxlength: 120 },
      titleTop: { type: String, required: true, trim: true, maxlength: 20 },
      titleBottom: { type: String, required: true, trim: true, maxlength: 30 },
      statement: { type: String, required: true, trim: true, maxlength: 120 },
      tagline: { type: String, required: true, trim: true, maxlength: 300 },
    },
    about: {
      headline: { type: String, required: true, trim: true, maxlength: 120 },
      subtext: { type: String, required: true, trim: true, maxlength: 800 },
      caption: { type: String, required: true, trim: true, maxlength: 120 },
    },
    projectsSection: {
      label: { type: String, required: true, trim: true, maxlength: 80 },
      featuredProjectIds: [{ type: Schema.Types.ObjectId, ref: "Project" }],
    },
    eventsSection: {
      title: { type: String, required: true, trim: true, maxlength: 60 },
      subtitle: { type: String, required: true, trim: true, maxlength: 200 },
    },
    peopleSection: {
      title: { type: String, required: true, trim: true, maxlength: 60 },
      subtitle: { type: String, required: true, trim: true, maxlength: 200 },
      people: { type: [homePersonSubSchema], default: [] },
    },
    joinSection: {
      title: { type: String, required: true, trim: true, maxlength: 60 },
      subtitle: { type: String, required: true, trim: true, maxlength: 160 },
      headline: { type: String, required: true, trim: true, maxlength: 120 },
      description: { type: String, required: true, trim: true, maxlength: 600 },
      interestCategories: {
        type: [homeInterestCategorySubSchema],
        default: [],
      },
    },
    socialLinks: { type: [homeSocialLinkSubSchema], default: [] },
    footer: {
      tagline: { type: String, required: true, trim: true, maxlength: 200 },
      copyrightText: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120,
      },
      links: { type: [homeFooterLinkSubSchema], default: [] },
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  {
    timestamps: true,
  },
);

export const HomePageConfigModel = mongoose.model<IHomePageConfig>(
  "HomePageConfig",
  homePageConfigSchema,
);
