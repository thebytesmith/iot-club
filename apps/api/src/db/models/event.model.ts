import mongoose, { Schema, type Document, type Types } from "mongoose";
import {
  EVENT_MODES,
  EVENT_STATUSES,
  EVENT_TYPES,
  REGISTRATION_FIELD_TYPES,
  type EventAgendaItemDto,
  type EventContactInfoDto,
  type EventFaqItemDto,
  type EventMentorDto,
  type EventMode,
  type EventProblemStatementDto,
  type EventRegistrationFieldDto,
  type EventSponsorDto,
  type EventStatus,
  type EventSubmissionRequirementsDto,
  type EventType,
} from "@iot-club/shared";

export interface IEvent extends Document {
  title: string;
  slug: string;
  shortSummary?: string;
  description: string;
  type: EventType;
  mode: EventMode;
  venue: string;
  meetingUrl?: string;
  startsAt: Date;
  endsAt: Date;
  registrationOpensAt: Date;
  registrationClosesAt: Date;
  cancellationDeadline?: Date;
  capacity: number | null;
  registeredCount: number;
  waitlistEnabled: boolean;
  waitlistCapacity: number | null;
  eligibility?: string;
  eligibilityLabel?: string;
  eligibilityNote?: string;
  allowedColleges: string[];
  allowedDepartments: string[];
  attendancePoints: number;
  requiresPayment: boolean;
  feeAmount?: number | null;
  upiId?: string;
  bankingName?: string;
  paymentQr?: {
    url: string;
    publicId: string;
  };
  paymentInstructions?: string;
  instructor?: {
    name: string;
    org?: string;
    bio?: string;
  };
  prerequisites?: string;
  toolsRequired?: string;
  resourcesUrl?: string;
  certificateAvailable: boolean;
  minTeamSize?: number;
  maxTeamSize?: number;
  submissionDeadline?: Date;
  tracks: string[];
  prizes?: string;
  judgingRubric?: string;
  rulesUrl?: string;
  contactInfo?: EventContactInfoDto;
  communityGroupUrl?: string;
  confirmationLink?: string;
  confirmationLinkLabel?: string;
  postRegistrationMessage?: string;
  agenda: EventAgendaItemDto[];
  faqs: EventFaqItemDto[];
  tags: string[];
  venueMapUrl?: string;
  feedbackFormUrl?: string;
  registrationFields: EventRegistrationFieldDto[];
  hardwareProvided?: string;
  certificateCriteria?: string;
  mentors: EventMentorDto[];
  sponsors: EventSponsorDto[];
  problemStatements: EventProblemStatementDto[];
  submissionRequirements?: EventSubmissionRequirementsDto;
  banner?: {
    url: string;
    publicId: string;
    alt?: string;
  };
  status: EventStatus;
  isPublic: boolean;
  createdBy: Types.ObjectId;
  coOrganizers: Types.ObjectId[];
  cancelledAt?: Date;
  cancellationReason?: string;
  cancelledBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const eventSchema = new Schema<IEvent>(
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
    shortSummary: { type: String, trim: true, maxlength: 280 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    type: { type: String, enum: EVENT_TYPES, required: true },
    mode: { type: String, enum: EVENT_MODES, required: true },
    venue: { type: String, required: true, trim: true, maxlength: 240 },
    meetingUrl: { type: String, trim: true, maxlength: 500 },
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, required: true },
    registrationOpensAt: { type: Date, required: true },
    registrationClosesAt: { type: Date, required: true },
    cancellationDeadline: { type: Date },
    capacity: { type: Number, default: null },
    registeredCount: { type: Number, default: 0, min: 0, required: true },
    waitlistEnabled: { type: Boolean, default: false, required: true },
    waitlistCapacity: { type: Number, default: null },
    eligibility: { type: String, trim: true, maxlength: 240, default: "open" },
    eligibilityLabel: { type: String, trim: true, maxlength: 60 },
    eligibilityNote: { type: String, trim: true, maxlength: 240 },
    allowedColleges: { type: [String], default: [] },
    allowedDepartments: { type: [String], default: [] },
    attendancePoints: { type: Number, default: 0, min: 0, required: true },
    requiresPayment: { type: Boolean, default: false, required: true },
    feeAmount: { type: Number, default: null },
    upiId: { type: String, trim: true, maxlength: 120 },
    bankingName: { type: String, trim: true, maxlength: 120 },
    paymentQr: {
      url: { type: String },
      publicId: { type: String },
    },
    paymentInstructions: { type: String, trim: true, maxlength: 500 },
    instructor: {
      name: { type: String, trim: true, maxlength: 120 },
      org: { type: String, trim: true, maxlength: 120 },
      bio: { type: String, trim: true, maxlength: 240 },
    },
    prerequisites: { type: String, trim: true, maxlength: 500 },
    toolsRequired: { type: String, trim: true, maxlength: 500 },
    resourcesUrl: { type: String, trim: true, maxlength: 500 },
    certificateAvailable: { type: Boolean, default: false, required: true },
    minTeamSize: { type: Number, min: 1, max: 20 },
    maxTeamSize: { type: Number, min: 1, max: 20 },
    submissionDeadline: { type: Date },
    tracks: { type: [String], default: [] },
    prizes: { type: String, trim: true, maxlength: 1000 },
    judgingRubric: { type: String, trim: true, maxlength: 1500 },
    rulesUrl: { type: String, trim: true, maxlength: 500 },
    contactInfo: {
      name: { type: String, trim: true, maxlength: 120 },
      phone: { type: String, trim: true, maxlength: 32 },
      email: { type: String, trim: true, lowercase: true, maxlength: 254 },
      socialHandle: { type: String, trim: true, maxlength: 120 },
    },
    communityGroupUrl: { type: String, trim: true, maxlength: 500 },
    confirmationLink: { type: String, trim: true, maxlength: 500 },
    confirmationLinkLabel: { type: String, trim: true, maxlength: 60 },
    postRegistrationMessage: { type: String, trim: true, maxlength: 500 },
    agenda: {
      type: [
        {
          time: { type: String, required: true, trim: true, maxlength: 60 },
          title: { type: String, required: true, trim: true, maxlength: 160 },
          speaker: { type: String, trim: true, maxlength: 120 },
        },
      ],
      default: [],
    },
    faqs: {
      type: [
        {
          question: {
            type: String,
            required: true,
            trim: true,
            maxlength: 240,
          },
          answer: {
            type: String,
            required: true,
            trim: true,
            maxlength: 1000,
          },
        },
      ],
      default: [],
    },
    tags: { type: [String], default: [], index: true },
    venueMapUrl: { type: String, trim: true, maxlength: 500 },
    feedbackFormUrl: { type: String, trim: true, maxlength: 500 },
    registrationFields: {
      type: [
        {
          key: { type: String, required: true, trim: true, maxlength: 50 },
          label: { type: String, required: true, trim: true, maxlength: 120 },
          type: {
            type: String,
            enum: REGISTRATION_FIELD_TYPES,
            required: true,
          },
          required: { type: Boolean, default: false, required: true },
          options: { type: [String], default: undefined },
        },
      ],
      default: [],
    },
    hardwareProvided: { type: String, trim: true, maxlength: 500 },
    certificateCriteria: { type: String, trim: true, maxlength: 500 },
    mentors: {
      type: [
        {
          name: { type: String, required: true, trim: true, maxlength: 120 },
          role: { type: String, trim: true, maxlength: 120 },
          org: { type: String, trim: true, maxlength: 120 },
        },
      ],
      default: [],
    },
    sponsors: {
      type: [
        {
          name: { type: String, required: true, trim: true, maxlength: 120 },
          logoUrl: { type: String, required: true, trim: true, maxlength: 500 },
          logoPublicId: { type: String, trim: true, maxlength: 240 },
          websiteUrl: { type: String, trim: true, maxlength: 500 },
        },
      ],
      default: [],
    },
    problemStatements: {
      type: [
        {
          track: { type: String, required: true, trim: true, maxlength: 80 },
          title: { type: String, required: true, trim: true, maxlength: 160 },
          description: {
            type: String,
            required: true,
            trim: true,
            maxlength: 2000,
          },
        },
      ],
      default: [],
    },
    submissionRequirements: {
      requireRepoUrl: { type: Boolean, default: false },
      requireDemoUrl: { type: Boolean, default: false },
      requirePitchDeckUrl: { type: Boolean, default: false },
    },
    banner: {
      url: { type: String },
      publicId: { type: String },
      alt: { type: String, trim: true, maxlength: 160 },
    },
    status: {
      type: String,
      enum: EVENT_STATUSES,
      default: "draft",
      required: true,
      index: true,
    },
    isPublic: { type: Boolean, default: true, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    coOrganizers: [{ type: Schema.Types.ObjectId, ref: "User" }],
    cancelledAt: { type: Date },
    cancellationReason: { type: String, maxlength: 500 },
    cancelledBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  {
    timestamps: true,
  },
);

eventSchema.index({ status: 1, startsAt: -1 });

export const EventModel = mongoose.model<IEvent>("Event", eventSchema);
