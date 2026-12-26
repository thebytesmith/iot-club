import mongoose, { Schema, type Document, type Types } from "mongoose";
import {
  HACKATHON_MEMBER_ROLES,
  HACKATHON_MEMBER_STATUSES,
  HACKATHON_PROJECT_TYPES,
  HACKATHON_STATUSES,
  HACKATHON_TEAM_STATUSES,
  PAYMENT_STATUSES,
  type EventContactInfoDto,
  type EventProblemStatementDto,
  type EventSubmissionRequirementsDto,
  type HackathonMemberRole,
  type HackathonMemberStatus,
  type HackathonPrizeItemDto,
  type HackathonProjectType,
  type HackathonScheduleSlotDto,
  type HackathonStatus,
  type HackathonTeamStatus,
  type PaymentStatus,
} from "@iot-club/shared";

interface IRubricCriterion {
  key: string;
  label: string;
  maxScore: number;
  weight: number;
}

export interface IHackathon extends Document {
  title: string;
  slug: string;
  description: string;
  venue: string;
  status: HackathonStatus;
  startsAt: Date;
  endsAt: Date;
  registrationOpensAt: Date;
  registrationClosesAt: Date;
  submissionDeadline: Date;
  minTeamSize: number;
  maxTeamSize: number;
  rubric: IRubricCriterion[];
  requiresPayment: boolean;
  feeAmount?: number | null;
  upiId?: string | null;
  bankingName?: string | null;
  paymentQr?: {
    url: string;
    publicId: string;
  };
  paymentInstructions?: string | null;
  tracks: string[];
  trackDescriptions?: Map<string, string>;
  schedule: HackathonScheduleSlotDto[];
  problemStatements: EventProblemStatementDto[];
  prizes?: string | HackathonPrizeItemDto[];
  rulesUrl?: string;
  contactInfo?: EventContactInfoDto;
  postRegistrationMessage?: string;
  submissionRequirements?: EventSubmissionRequirementsDto;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const hackathonSchema = new Schema<IHackathon>(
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
    description: { type: String, required: true, trim: true, maxlength: 6000 },
    venue: { type: String, required: true, trim: true, maxlength: 240 },
    status: {
      type: String,
      enum: HACKATHON_STATUSES,
      default: "draft",
      required: true,
      index: true,
    },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    registrationOpensAt: { type: Date, required: true },
    registrationClosesAt: { type: Date, required: true },
    submissionDeadline: { type: Date, required: true },
    minTeamSize: { type: Number, default: 1, min: 1, required: true },
    maxTeamSize: { type: Number, default: 4, min: 1, required: true },
    rubric: [
      {
        key: { type: String, required: true },
        label: { type: String, required: true },
        maxScore: { type: Number, required: true },
        weight: { type: Number, required: true },
      },
    ],
    requiresPayment: { type: Boolean, default: false, required: true },
    feeAmount: { type: Number, default: null },
    upiId: { type: String, trim: true, maxlength: 120 },
    bankingName: { type: String, trim: true, maxlength: 120 },
    paymentQr: {
      url: { type: String },
      publicId: { type: String },
    },
    paymentInstructions: { type: String, trim: true, maxlength: 500 },
    tracks: { type: [String], default: [] },
    trackDescriptions: { type: Map, of: String, default: undefined },
    schedule: {
      type: [
        new Schema(
          {
            time: { type: String, required: true, trim: true, maxlength: 60 },
            title: { type: String, required: true, trim: true, maxlength: 160 },
            detail: { type: String, required: true, trim: true, maxlength: 500 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    problemStatements: {
      type: [
        new Schema(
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
          { _id: false },
        ),
      ],
      default: [],
    },
    prizes: { type: Schema.Types.Mixed },
    rulesUrl: { type: String, trim: true, maxlength: 500 },
    contactInfo: {
      name: { type: String, trim: true, maxlength: 120 },
      phone: { type: String, trim: true, maxlength: 32 },
      email: { type: String, trim: true, lowercase: true, maxlength: 254 },
      socialHandle: { type: String, trim: true, maxlength: 120 },
    },
    postRegistrationMessage: { type: String, trim: true, maxlength: 500 },
    submissionRequirements: {
      type: new Schema(
        {
          requireRepoUrl: { type: Boolean, default: false },
          requireDemoUrl: { type: Boolean, default: false },
          requirePitchDeckUrl: { type: Boolean, default: false },
        },
        { _id: false },
      ),
      default: undefined,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export const HackathonModel = mongoose.model<IHackathon>(
  "Hackathon",
  hackathonSchema,
);

export interface IHackathonTeam extends Document {
  hackathonId: Types.ObjectId;
  name: string;
  track: string;
  projectType?: HackathonProjectType;
  needsPowerSocket: boolean;
  status: HackathonTeamStatus;
  createdBy: Types.ObjectId;
  memberCount: number;
  utrNumber?: string;
  paymentScreenshot?: {
    url: string;
    publicId: string;
  };
  paymentStatus: PaymentStatus;
  rejectionReason?: string;
  adminNote?: string;
  verifiedAt?: Date;
  verifiedBy?: Types.ObjectId;
  statusEmailsSent: PaymentStatus[];
  confirmationEmailSentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const hackathonTeamSchema = new Schema<IHackathonTeam>(
  {
    hackathonId: {
      type: Schema.Types.ObjectId,
      ref: "Hackathon",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    track: { type: String, required: true, trim: true, maxlength: 80 },
    projectType: { type: String, enum: HACKATHON_PROJECT_TYPES },
    needsPowerSocket: { type: Boolean, default: false, required: true },
    status: {
      type: String,
      enum: HACKATHON_TEAM_STATUSES,
      default: "forming",
      required: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    memberCount: { type: Number, default: 1, min: 0, required: true },
    utrNumber: { type: String, trim: true, maxlength: 64 },
    paymentScreenshot: {
      url: { type: String },
      publicId: { type: String },
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "not_required",
      required: true,
    },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    adminNote: { type: String, trim: true, maxlength: 500 },
    verifiedAt: { type: Date },
    verifiedBy: { type: Schema.Types.ObjectId, ref: "User" },
    statusEmailsSent: {
      type: [String],
      enum: PAYMENT_STATUSES,
      default: [],
      required: true,
    },
    confirmationEmailSentAt: { type: Date },
  },
  { timestamps: true },
);

hackathonTeamSchema.index({ hackathonId: 1, name: 1 }, { unique: true });

export const HackathonTeamModel = mongoose.model<IHackathonTeam>(
  "HackathonTeam",
  hackathonTeamSchema,
);

export interface IHackathonTeamMember extends Document {
  hackathonId: Types.ObjectId;
  teamId: Types.ObjectId;
  userId: Types.ObjectId;
  role: HackathonMemberRole;
  status: HackathonMemberStatus;
  checkedIn: boolean;
  checkedInAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const hackathonTeamMemberSchema = new Schema<IHackathonTeamMember>(
  {
    hackathonId: {
      type: Schema.Types.ObjectId,
      ref: "Hackathon",
      required: true,
      index: true,
    },
    teamId: {
      type: Schema.Types.ObjectId,
      ref: "HackathonTeam",
      required: true,
      index: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: HACKATHON_MEMBER_ROLES, required: true },
    status: {
      type: String,
      enum: HACKATHON_MEMBER_STATUSES,
      required: true,
    },
    checkedIn: { type: Boolean, default: false, required: true },
    checkedInAt: { type: Date },
  },
  { timestamps: true },
);

hackathonTeamMemberSchema.index(
  { hackathonId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "active" },
  },
);

export const HackathonTeamMemberModel = mongoose.model<IHackathonTeamMember>(
  "HackathonTeamMember",
  hackathonTeamMemberSchema,
);

export interface IHackathonSubmission extends Document {
  hackathonId: Types.ObjectId;
  teamId: Types.ObjectId;
  projectTitle: string;
  summary: string;
  repositoryUrl?: string;
  demoUrl?: string;
  pitchDeckUrl?: string;
  videoUrl?: string;
  submittedAt?: Date;
  isDraft: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const hackathonSubmissionSchema = new Schema<IHackathonSubmission>(
  {
    hackathonId: {
      type: Schema.Types.ObjectId,
      ref: "Hackathon",
      required: true,
    },
    teamId: {
      type: Schema.Types.ObjectId,
      ref: "HackathonTeam",
      required: true,
    },
    projectTitle: { type: String, required: true, trim: true, maxlength: 160 },
    summary: { type: String, required: true, trim: true, maxlength: 3000 },
    repositoryUrl: { type: String, trim: true, maxlength: 500 },
    demoUrl: { type: String, trim: true, maxlength: 500 },
    pitchDeckUrl: { type: String, trim: true, maxlength: 500 },
    videoUrl: { type: String, trim: true, maxlength: 500 },
    submittedAt: { type: Date },
    isDraft: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

hackathonSubmissionSchema.index(
  { hackathonId: 1, teamId: 1 },
  { unique: true },
);

export const HackathonSubmissionModel = mongoose.model<IHackathonSubmission>(
  "HackathonSubmission",
  hackathonSubmissionSchema,
);

export interface IHackathonJudge extends Document {
  hackathonId: Types.ObjectId;
  userId: Types.ObjectId;
  assignedBy: Types.ObjectId;
  assignedTracks: string[];
  createdAt: Date;
}

const hackathonJudgeSchema = new Schema<IHackathonJudge>(
  {
    hackathonId: {
      type: Schema.Types.ObjectId,
      ref: "Hackathon",
      required: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    assignedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    assignedTracks: { type: [String], default: [] },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

hackathonJudgeSchema.index({ hackathonId: 1, userId: 1 }, { unique: true });

export const HackathonJudgeModel = mongoose.model<IHackathonJudge>(
  "HackathonJudge",
  hackathonJudgeSchema,
);

export interface IHackathonEvaluation extends Document {
  hackathonId: Types.ObjectId;
  submissionId: Types.ObjectId;
  judgeId: Types.ObjectId;
  scores: Record<string, number>;
  weightedTotal: number;
  feedback?: string;
  isFinal: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const hackathonEvaluationSchema = new Schema<IHackathonEvaluation>(
  {
    hackathonId: {
      type: Schema.Types.ObjectId,
      ref: "Hackathon",
      required: true,
      index: true,
    },
    submissionId: {
      type: Schema.Types.ObjectId,
      ref: "HackathonSubmission",
      required: true,
    },
    judgeId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    scores: { type: Schema.Types.Mixed, required: true },
    weightedTotal: { type: Number, required: true },
    feedback: { type: String, maxlength: 2000 },
    isFinal: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

hackathonEvaluationSchema.index(
  { submissionId: 1, judgeId: 1 },
  { unique: true },
);

export const HackathonEvaluationModel = mongoose.model<IHackathonEvaluation>(
  "HackathonEvaluation",
  hackathonEvaluationSchema,
);
