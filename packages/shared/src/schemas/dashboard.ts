import type {
  HackathonProjectType,
  HackathonStatus,
  HackathonTeamStatus,
  PaymentStatus,
} from "../enums.js";

export interface MemberDashboardTeamSummaryDto {
  teamId: string;
  hackathonId: string;
  hackathonTitle: string;
  hackathonSlug: string;
  hackathonStatus: HackathonStatus;
  teamName: string;
  status: HackathonTeamStatus;
  paymentStatus?: PaymentStatus;
  requiresPayment: boolean;
  track: string;
  projectType?: HackathonProjectType;
  memberCount: number;
  registrationClosesAt: string;
  submissionDeadline: string;
}

export interface MemberDashboardOpenHackathonDto {
  id: string;
  title: string;
  slug: string;
  status: HackathonStatus;
  minTeamSize: number;
  maxTeamSize: number;
  registrationClosesAt: string;
  submissionDeadline: string;
  requiresPayment: boolean;
  feeAmount?: number;
}

export interface MemberDashboardEventItemDto {
  id: string;
  title: string;
  slug: string;
  startsAt: string;
  endsAt: string;
  venueOrMode: string;
  registrationId?: string;
  registrationStatus?: "confirmed" | "waitlisted";
  paymentStatus?: PaymentStatus;
}

export interface MemberDashboardAnnouncementDto {
  id: string;
  title: string;
  preview: string;
  createdAt: string;
  isPinned: boolean;
  isRead: boolean;
}

export interface MemberDashboardLeaderboardRowDto {
  rank: number;
  userId: string;
  fullName: string;
  totalPoints: number;
  isCurrentUser: boolean;
}

export interface MemberDashboardDto {
  kpis: {
    points: number;
    rank: number | null;
    attendance: {
      attendedCount: number;
      totalSessions: number;
      percentage: number | null;
    };
    projectsCount: number;
    unreadAnnouncementsCount: number;
  };
  hackathons: {
    myTeams: MemberDashboardTeamSummaryDto[];
    openHackathons: MemberDashboardOpenHackathonDto[];
  };
  upcomingEvents: {
    registered: MemberDashboardEventItemDto[];
    openSuggestions: MemberDashboardEventItemDto[];
  };
  latestAnnouncements: MemberDashboardAnnouncementDto[];
  miniLeaderboard: {
    top3: MemberDashboardLeaderboardRowDto[];
    currentUserEntry: MemberDashboardLeaderboardRowDto | null;
  };
}
