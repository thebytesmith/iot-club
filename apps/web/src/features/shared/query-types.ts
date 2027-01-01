import type {
  HackathonDto,
  HackathonSubmissionDto,
  HackathonTeamDto,
  ProjectDto,
  ProjectMembershipDto,
  ProjectUpdateDto,
} from "@iot-club/shared";

/** Response shape for GET /projects/:id. */
export interface ProjectDetailResponse {
  project: ProjectDto;
  memberships: ProjectMembershipDto[];
  updates: ProjectUpdateDto[];
}

/** Response shape for GET /hackathons/:id. */
export interface HackathonDetailResponse {
  hackathon: HackathonDto;
  teams: HackathonTeamDto[];
  submissions: HackathonSubmissionDto[];
  isJudge?: boolean;
  judgeAssignedTracks?: string[];
  judges?: Array<{
    userId: string;
    fullName: string;
    email: string;
    assignedTracks: string[];
  }>;
}
