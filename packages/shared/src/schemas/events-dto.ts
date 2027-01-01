import type {
  ELIGIBILITY_TIERS,
  EVENT_MODES,
  EVENT_STATUSES,
  EVENT_TYPES,
} from "../enums.js";
import type { MediaAssetDto } from "./common.js";
import type {
  EventAgendaItemDto,
  EventContactInfoDto,
  EventFaqItemDto,
  EventInstructorDto,
  EventMentorDto,
  EventProblemStatementDto,
  EventRegistrationFieldDto,
  EventSponsorDto,
  EventSubmissionRequirementsDto,
} from "./events-subschemas.js";

export interface EventDto {
  id: string;
  title: string;
  slug: string;
  shortSummary?: string;
  description: string;
  type: (typeof EVENT_TYPES)[number];
  mode: (typeof EVENT_MODES)[number];
  venue: string;
  meetingUrl?: string;
  startsAt: string;
  endsAt: string;
  registrationOpensAt: string;
  registrationClosesAt: string;
  cancellationDeadline?: string;
  capacity: number | null;
  registeredCount: number;
  spotsLeft?: number | null;
  waitlistEnabled: boolean;
  waitlistCapacity: number | null;
  eligibility?: (typeof ELIGIBILITY_TIERS)[number];
  eligibilityLabel?: string;
  eligibilityNote?: string;
  allowedColleges?: string[];
  allowedDepartments?: string[];
  attendancePoints: number;
  requiresPayment: boolean;
  feeAmount?: number;
  upiId?: string;
  bankingName?: string;
  paymentQrUrl?: string;
  paymentInstructions?: string;
  instructor?: EventInstructorDto;
  prerequisites?: string;
  toolsRequired?: string;
  resourcesUrl?: string;
  certificateAvailable?: boolean;
  minTeamSize?: number;
  maxTeamSize?: number;
  submissionDeadline?: string;
  tracks?: string[];
  prizes?: string;
  judgingRubric?: string;
  rulesUrl?: string;
  contactInfo?: EventContactInfoDto;
  communityGroupUrl?: string;
  confirmationLink?: string;
  confirmationLinkLabel?: string;
  postRegistrationMessage?: string;
  agenda?: EventAgendaItemDto[];
  faqs?: EventFaqItemDto[];
  tags?: string[];
  venueMapUrl?: string;
  feedbackFormUrl?: string;
  registrationFields?: EventRegistrationFieldDto[];
  hardwareProvided?: string;
  certificateCriteria?: string;
  mentors?: EventMentorDto[];
  sponsors?: EventSponsorDto[];
  problemStatements?: EventProblemStatementDto[];
  submissionRequirements?: EventSubmissionRequirementsDto;
  banner?: MediaAssetDto | null;
  status: (typeof EVENT_STATUSES)[number];
  isPublic: boolean;
  createdBy: string;
  coOrganizers: string[];
  cancelledAt?: string;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
}
