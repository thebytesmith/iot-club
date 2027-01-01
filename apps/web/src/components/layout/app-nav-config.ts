import {
  Award,
  Calendar,
  CheckSquare,
  FileText,
  FolderGit2,
  Home,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Megaphone,
  Terminal,
  UserCheck,
  Users,
} from "lucide-react";
import type { UserRole } from "@iot-club/shared";

interface NavItem {
  to: string;
  label: string;
  icon: typeof Calendar;
  roles?: readonly UserRole[];
}

export interface NavSection {
  id: string;
  title?: string;
  items: readonly NavItem[];
}

const PARTICIPANT_SECTIONS: readonly NavSection[] = [
  {
    id: "participant-main",
    items: [
      {
        to: "/dashboard/participant",
        label: "Dashboard",
        icon: LayoutDashboard,
      },
      { to: "/dashboard/events", label: "Events", icon: Calendar },
      { to: "/dashboard/hackathons", label: "Hackathons", icon: Terminal },
      {
        to: "/dashboard/registrations",
        label: "My Registrations",
        icon: Layers,
      },
    ],
  },
];

const MEMBER_CORE_SECTIONS: readonly NavSection[] = [
  {
    id: "member-main",
    items: [
      {
        to: "/dashboard/member",
        label: "Dashboard",
        icon: LayoutDashboard,
        roles: ["member"],
      },
    ],
  },
  {
    id: "activities",
    title: "Activities",
    items: [
      { to: "/dashboard/events", label: "Events", icon: Calendar },
      { to: "/dashboard/hackathons", label: "Hackathons", icon: Terminal },
      {
        to: "/dashboard/registrations",
        label: "My Registrations",
        icon: Layers,
        roles: ["member"],
      },
      {
        to: "/dashboard/attendance",
        label: "My Attendance",
        icon: CheckSquare,
        roles: ["member"],
      },
      {
        to: "/dashboard/projects",
        label: "Projects",
        icon: FolderGit2,
        roles: ["core"],
      },
    ],
  },
  {
    id: "club-growth",
    title: "Club & Growth",
    items: [
      {
        to: "/dashboard/projects",
        label: "Projects",
        icon: FolderGit2,
        roles: ["member"],
      },
      { to: "/dashboard/points", label: "Points & Leaderboard", icon: Award },
      {
        to: "/dashboard/announcements",
        label: "Announcements",
        icon: Megaphone,
      },
    ],
  },
  {
    id: "administration",
    title: "Administration",
    items: [
      {
        to: "/dashboard/admin/members",
        label: "Member Directory",
        icon: Users,
        roles: ["core"],
      },
    ],
  },
];

const ADMIN_SECTIONS: readonly NavSection[] = [
  {
    id: "operations",
    title: "Operations",
    items: [
      { to: "/dashboard/events", label: "Events", icon: Calendar },
      { to: "/dashboard/hackathons", label: "Hackathons", icon: Terminal },
      { to: "/dashboard/projects", label: "Projects", icon: FolderGit2 },
    ],
  },
  {
    id: "club-growth",
    title: "Club & Growth",
    items: [
      { to: "/dashboard/points", label: "Points & Leaderboard", icon: Award },
      {
        to: "/dashboard/announcements",
        label: "Announcements",
        icon: Megaphone,
      },
    ],
  },
  {
    id: "administration",
    title: "Administration",
    items: [
      {
        to: "/dashboard/admin/applications",
        label: "Applications & Approvals",
        icon: UserCheck,
      },
      {
        to: "/dashboard/admin/members",
        label: "Member Directory",
        icon: Users,
      },
      {
        to: "/dashboard/admin/home",
        label: "Home Page Editor",
        icon: LayoutTemplate,
      },
      {
        to: "/dashboard/admin/audit-logs",
        label: "Audit Logs",
        icon: FileText,
      },
    ],
  },
];

const PUBLIC_AUTH_SECTIONS: readonly NavSection[] = [
  {
    id: "public-links",
    items: [
      { to: "/", label: "Club Home", icon: Home },
      { to: "/events", label: "Events Calendar", icon: Calendar },
      { to: "/hackathons", label: "Hackathons", icon: Terminal },
      { to: "/projects", label: "Projects", icon: FolderGit2 },
    ],
  },
];

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return (parts[0] ?? "?").slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

export function getDefaultDashboardPath(role?: UserRole): string {
  if (role === "participant") return "/dashboard/participant";
  if (role === "member") return "/dashboard/member";
  return "/dashboard/events";
}

export function getVisibleSidebarSections(
  role: UserRole | null,
): NavSection[] {
  if (!role) {
    return [...PUBLIC_AUTH_SECTIONS];
  }
  if (role === "participant") {
    return [...PARTICIPANT_SECTIONS];
  }
  if (role === "admin") {
    return [...ADMIN_SECTIONS];
  }

  return MEMBER_CORE_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(
      (item) => !item.roles || item.roles.includes(role),
    ),
  })).filter((section) => section.items.length > 0);
}
