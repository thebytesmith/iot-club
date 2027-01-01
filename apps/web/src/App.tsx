import { lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import {
  PERSONAL_EVENT_ACTIVITY_ROLES,
  type UserRole,
} from "@iot-club/shared";
import { getDefaultDashboardPath } from "./components/layout/app-nav-config";
import { ScrollToTop } from "./components/layout/ScrollToTop";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { LoadingSkeleton } from "./components/ui/Primitives";
import { ToastProvider } from "./components/ui/Toast";
import {
  ProgressFallback,
  TopProgressBar,
} from "./components/ui/TopProgressBar";
import { topProgress } from "./lib/topProgress";
import { AuthLayout } from "./features/auth/AuthLayout";
import { MaintenanceGate } from "./features/portal/MaintenanceGate";
import { AuthProvider } from "./lib/auth-context";
import { useAuth } from "./lib/auth-store";
import { buildLoginRedirectUrl } from "./lib/safe-next";
import { ThemeProvider } from "./lib/theme-context";

const AuditLogsPage = lazy(() =>
  import("./features/admin/AuditLogsPage").then((m) => ({
    default: m.AuditLogsPage,
  })),
);
const HomeConfigAdminPage = lazy(() =>
  import("./features/admin/HomeConfigAdminPage").then((m) => ({
    default: m.HomeConfigAdminPage,
  })),
);
const MembersDirectoryPage = lazy(() =>
  import("./features/admin/MembersDirectoryPage").then((m) => ({
    default: m.MembersDirectoryPage,
  })),
);
const MembershipApplicationsPage = lazy(() =>
  import("./features/admin/MembershipApplicationsPage").then((m) => ({
    default: m.MembershipApplicationsPage,
  })),
);
const AnnouncementsNotificationsPage = lazy(() =>
  import("./features/communications/AnnouncementsNotificationsPage").then(
    (m) => ({ default: m.AnnouncementsNotificationsPage }),
  ),
);
const AuthPage = lazy(() =>
  import("./features/auth/AuthPages").then((m) => ({ default: m.AuthPage })),
);
const ForgotPasswordPage = lazy(() =>
  import("./features/auth/AuthPages").then((m) => ({
    default: m.ForgotPasswordPage,
  })),
);
const ResetPasswordPage = lazy(() =>
  import("./features/auth/AuthPages").then((m) => ({
    default: m.ResetPasswordPage,
  })),
);
const EventDetailPage = lazy(() =>
  import("./features/events/EventDetailPage").then((m) => ({
    default: m.EventDetailPage,
  })),
);
const EventsListPage = lazy(() =>
  import("./features/events/EventsListPage").then((m) => ({
    default: m.EventsListPage,
  })),
);
const MyAttendancePage = lazy(() =>
  import("./features/events/MyAttendancePage").then((m) => ({
    default: m.MyAttendancePage,
  })),
);
const MyRegistrationsPage = lazy(() =>
  import("./features/events/MyRegistrationsPage").then((m) => ({
    default: m.MyRegistrationsPage,
  })),
);
const HackathonDetailPage = lazy(() =>
  import("./features/hackathons/HackathonDetailPage").then((m) => ({
    default: m.HackathonDetailPage,
  })),
);
const HackathonsPage = lazy(() =>
  import("./features/hackathons/HackathonsPage").then((m) => ({
    default: m.HackathonsPage,
  })),
);
const HackTheThingsPage = lazy(() =>
  import("./features/hackathons/pages/hack-the-things/HackTheThingsPage").then(
    (m) => ({ default: m.HackTheThingsPage }),
  ),
);
import { AppShell } from "./components/layout/AppShell";
const MemberDashboardPage = lazy(() =>
  import("./features/hackathons/MemberDashboardPage").then((m) => ({
    default: m.MemberDashboardPage,
  })),
);
const ParticipantDashboardPage = lazy(() =>
  import("./features/hackathons/ParticipantDashboardPage").then((m) => ({
    default: m.ParticipantDashboardPage,
  })),
);
const PointsLeaderboardPage = lazy(() =>
  import("./features/points/PointsLeaderboardPage").then((m) => ({
    default: m.PointsLeaderboardPage,
  })),
);
const ClubHomePage = lazy(() =>
  import("./features/portal/ClubHomePage").then((m) => ({
    default: m.ClubHomePage,
  })),
);
const JoinPage = lazy(() =>
  import("./features/portal/JoinPage").then((m) => ({ default: m.JoinPage })),
);
const MaintenancePage = lazy(() =>
  import("./features/portal/MaintenancePage").then((m) => ({
    default: m.MaintenancePage,
  })),
);
const NotFoundPage = lazy(() =>
  import("./features/portal/NotFoundPage").then((m) => ({
    default: m.NotFoundPage,
  })),
);
const PublicEventDetailPage = lazy(() =>
  import("./features/portal/PublicEventDetailPage").then((m) => ({
    default: m.PublicEventDetailPage,
  })),
);
const PublicEventsPage = lazy(() =>
  import("./features/portal/PublicEventsPage").then((m) => ({
    default: m.PublicEventsPage,
  })),
);
const PublicHackathonDetailPage = lazy(() =>
  import("./features/portal/PublicHackathonDetailPage").then((m) => ({
    default: m.PublicHackathonDetailPage,
  })),
);
const PublicHackathonRegisterPage = lazy(() =>
  import("./features/portal/PublicHackathonRegisterPage").then((m) => ({
    default: m.PublicHackathonRegisterPage,
  })),
);
const PublicHackathonsPage = lazy(() =>
  import("./features/portal/PublicHackathonsPage").then((m) => ({
    default: m.PublicHackathonsPage,
  })),
);
const PublicProjectDetailPage = lazy(() =>
  import("./features/portal/PublicProjectDetailPage").then((m) => ({
    default: m.PublicProjectDetailPage,
  })),
);
const PublicProjectsPage = lazy(() =>
  import("./features/portal/PublicProjectsPage").then((m) => ({
    default: m.PublicProjectsPage,
  })),
);
const ProfilePage = lazy(() =>
  import("./features/profile/ProfilePage").then((m) => ({
    default: m.ProfilePage,
  })),
);
const ProjectDetailPage = lazy(() =>
  import("./features/projects/ProjectDetailPage").then((m) => ({
    default: m.ProjectDetailPage,
  })),
);
const ProjectsPage = lazy(() =>
  import("./features/projects/ProjectsPage").then((m) => ({
    default: m.ProjectsPage,
  })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      staleTime: 30_000,
    },
  },
});

function ProtectedRoute({
  roles,
  children,
}: {
  roles?: readonly UserRole[];
  children: ReactNode;
}) {
  const { user, isBootstrapping } = useAuth();
  const location = useLocation();
  if (isBootstrapping) {
    return <LoadingSkeleton rows={4} />;
  }
  if (!user) {
    return (
      <Navigate
        to={buildLoginRedirectUrl(location.pathname, location.search)}
        replace
      />
    );
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={getDefaultDashboardPath(user.role)} replace />;
  }
  return <>{children}</>;
}

function DashboardIndexRedirect() {
  const { user, isBootstrapping } = useAuth();
  if (isBootstrapping) {
    return <LoadingSkeleton rows={4} />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getDefaultDashboardPath(user.role)} replace />;
}

function AppShellLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

function AppRoutes() {
  return (
    <Suspense
      fallback={
        <ProgressFallback>
          <LoadingSkeleton rows={4} />
        </ProgressFallback>
      }
    >
      <MaintenanceGate>
      <Routes>
      {/* Public Pixel-Art / Neo-Brutalist Portal */}
      <Route path="/" element={<ClubHomePage enableSplash />} />
      <Route path="/home" element={<Navigate to="/" replace />} />
      <Route path="/maintenance" element={<MaintenancePage />} />
      <Route path="/maintenance-preview" element={<MaintenancePage />} />
      <Route path="/about" element={<ClubHomePage initialSection="about" />} />
      <Route
        path="/people"
        element={<ClubHomePage initialSection="people" />}
      />
      <Route path="/join" element={<JoinPage />} />
      <Route path="/events" element={<PublicEventsPage />} />
      <Route path="/events/hack-the-things" element={<HackTheThingsPage />} />
      <Route path="/events/:slug" element={<PublicEventDetailPage />} />
      <Route
        path="/events/:slug/register"
        element={<PublicHackathonRegisterPage />}
      />
      <Route path="/hackathons" element={<PublicHackathonsPage />} />
      <Route path="/hackathons/:id" element={<PublicHackathonDetailPage />} />
      <Route
        path="/hackathons/:id/register"
        element={<PublicHackathonRegisterPage />}
      />
      <Route path="/projects" element={<PublicProjectsPage />} />
      <Route path="/projects/:id" element={<PublicProjectDetailPage />} />

      {/* Auth Pages (No Sidebar, Retro/Neo-Brutalist Shell) */}
      <Route element={<AuthLayout />}>
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />
        <Route path="/register-participant" element={<AuthPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      {/* Authenticated Dashboard Workspace (/dashboard/*) */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <AppShellLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardIndexRedirect />} />
        <Route
          path="member"
          element={
            <ProtectedRoute roles={["member"]}>
              <MemberDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route path="participant" element={<ParticipantDashboardPage />} />
        <Route path="events" element={<EventsListPage />} />
        <Route path="events/:id" element={<EventDetailPage />} />
        <Route path="hackathons" element={<HackathonsPage />} />
        <Route path="hackathons/:id" element={<HackathonDetailPage />} />
        <Route
          path="registrations"
          element={
            <ProtectedRoute roles={PERSONAL_EVENT_ACTIVITY_ROLES}>
              <MyRegistrationsPage />
            </ProtectedRoute>
          }
        />
        <Route path="profile" element={<ProfilePage />} />
        <Route
          path="projects"
          element={
            <ProtectedRoute roles={["member", "core", "admin"]}>
              <ProjectsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="projects/:id"
          element={
            <ProtectedRoute roles={["member", "core", "admin"]}>
              <ProjectDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="announcements"
          element={
            <ProtectedRoute roles={["member", "core", "admin"]}>
              <AnnouncementsNotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="points"
          element={
            <ProtectedRoute roles={["member", "core", "admin"]}>
              <PointsLeaderboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="attendance"
          element={
            <ProtectedRoute roles={PERSONAL_EVENT_ACTIVITY_ROLES}>
              <MyAttendancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/home"
          element={
            <ProtectedRoute roles={["admin"]}>
              <HomeConfigAdminPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/applications"
          element={
            <ProtectedRoute roles={["admin"]}>
              <MembershipApplicationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/members"
          element={
            <ProtectedRoute roles={["core", "admin"]}>
              <MembersDirectoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin/audit-logs"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AuditLogsPage />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Legacy redirects to /dashboard/* */}
      <Route
        path="/participant"
        element={<Navigate to="/dashboard/participant" replace />}
      />
      <Route
        path="/registrations"
        element={<Navigate to="/dashboard/registrations" replace />}
      />
      <Route
        path="/attendance"
        element={<Navigate to="/dashboard/attendance" replace />}
      />
      <Route
        path="/points"
        element={<Navigate to="/dashboard/points" replace />}
      />
      <Route
        path="/announcements"
        element={<Navigate to="/dashboard/announcements" replace />}
      />
      <Route
        path="/profile"
        element={<Navigate to="/dashboard/profile" replace />}
      />
      <Route
        path="/admin/home"
        element={<Navigate to="/dashboard/admin/home" replace />}
      />
      <Route
        path="/admin/applications"
        element={<Navigate to="/dashboard/admin/applications" replace />}
      />
      <Route
        path="/admin/members"
        element={<Navigate to="/dashboard/admin/members" replace />}
      />
      <Route
        path="/admin/audit-logs"
        element={<Navigate to="/dashboard/admin/audit-logs" replace />}
      />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
      </MaintenanceGate>
    </Suspense>
  );
}

function RouteProgressTracker() {
  const { pathname } = useLocation();
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return undefined;
    }
    topProgress.start();
    const rafId = window.requestAnimationFrame(() => {
      topProgress.done();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      topProgress.done();
    };
  }, [pathname]);

  return null;
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <BrowserRouter>
            <TopProgressBar />
            <RouteProgressTracker />
            <ScrollToTop />
            <ToastProvider>
              <AuthProvider>
                <AppRoutes />
              </AuthProvider>
            </ToastProvider>
            <Analytics />
            <SpeedInsights />
          </BrowserRouter>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
