import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  canBypassMaintenance,
  getMaintenancePhase,
  loginSchema,
  participantRegisterSchema,
  registerSchema,
  type MembershipInviteDetailsDto,
  type SiteStatusDto,
  type UserPublicDto,
} from "@iot-club/shared";
import type { z } from "zod";
import {
  ApiClientError,
  apiRequest,
  setAccessToken,
  toApiErrorState,
  type ApiErrorState,
} from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { scrollToFirstFormError } from "../../lib/form-errors";
import { sanitizeNextPath } from "../../lib/safe-next";
import { useToast } from "../../components/ui/toast-context";
import {
  AuthInput,
  AuthPasswordInput,
  AuthSubmitButton,
} from "./auth-ui";
import {
  MemberRegisterPanel,
  ParticipantRegisterPanel,
} from "./AuthRegisterPanels";

type AuthTabId = "signin" | "participant" | "member";

type LoginValues = z.infer<typeof loginSchema>;
type ParticipantRegisterValues = z.infer<typeof participantRegisterSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

interface AuthTabConfig {
  id: AuthTabId;
  label: string;
  path: string;
  heading: string;
  subtitle: string;
}

const AUTH_TABS: readonly AuthTabConfig[] = [
  {
    id: "signin",
    label: "Sign In",
    path: "/login",
    heading: "Sign In",
    subtitle:
      "Already have an account? Sign in as a club member or event participant.",
  },
  {
    id: "participant",
    label: "Participant",
    path: "/register-participant",
    heading: "Participant Account",
    subtitle:
      "Not a club member? Sign up here to register for events or register a hackathon team.",
  },
  {
    id: "member",
    label: "Club Member",
    path: "/register",
    heading: "Club Member Sign Up",
    subtitle:
      "Joining the IoT Club? Create a member account to join projects, earn points, and access the workspace.",
  },
];

function tabFromPathname(pathname: string): AuthTabId {
  if (pathname === "/register-participant") return "participant";
  if (pathname === "/register") return "member";
  return "signin";
}

/** Unified neo-brutalist auth card with URL-synced tabs for Sign In, Participant Pass, and Club Member registration. */
export function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, register: registerAccount, setUser } = useAuth();
  const { showErrorToast } = useToast();

  const statusQuery = useQuery({
    queryKey: ["site-status"],
    queryFn: async () =>
      (await apiRequest<SiteStatusDto>("/site/status")).data,
    staleTime: 15_000,
    retry: false,
  });

  const maintenanceActive =
    import.meta.env.VITE_MAINTENANCE_MODE === "true" ||
    getMaintenancePhase(statusQuery.data?.maintenance) === "active";

  const visibleTabs = maintenanceActive
    ? AUTH_TABS.filter((t) => t.id === "signin")
    : AUTH_TABS;

  const activeTab = maintenanceActive
    ? "signin"
    : tabFromPathname(location.pathname);
  const currentTabConfig =
    AUTH_TABS.find((t) => t.id === activeTab) ?? AUTH_TABS[0];

  const [serverError, setServerError] = useState<ApiErrorState | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const yearSelectId = useId();
  const headingId = useId();

  useEffect(() => {
    setServerError(null);
  }, [activeTab]);

  const selectTab = (tab: AuthTabConfig) => {
    if (tab.id === activeTab) return;
    setServerError(null);
    void navigate(`${tab.path}${location.search}`, { replace: true });
  };

  const handleTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const delta = e.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (index + delta + visibleTabs.length) % visibleTabs.length;
    const nextTab = visibleTabs[nextIndex];
    if (!nextTab) return;
    tabRefs.current[nextIndex]?.focus();
    selectTab(nextTab);
  };

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  const participantForm = useForm<ParticipantRegisterValues>({
    resolver: zodResolver(participantRegisterSchema),
  });

  const inviteToken = searchParams.get("token") ?? "";
  const prefilledEmail = searchParams.get("email") ?? "";

  const inviteQuery = useQuery({
    queryKey: ["membership-invite", inviteToken],
    queryFn: async () => {
      const res = await apiRequest<MembershipInviteDetailsDto>(
        `/auth/invite-details?token=${encodeURIComponent(inviteToken)}`,
      );
      return res.data;
    },
    enabled: Boolean(inviteToken),
  });

  const memberForm = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: prefilledEmail,
    },
  });

  useEffect(() => {
    if (inviteQuery.data) {
      memberForm.reset({
        fullName: inviteQuery.data.fullName,
        email: inviteQuery.data.email,
        enrollmentNumber: inviteQuery.data.enrollmentNumber,
        department: inviteQuery.data.department ?? "",
        yearOfStudy: inviteQuery.data.yearOfStudy,
      });
    }
  }, [inviteQuery.data, memberForm]);

  const handleLoginSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      const signedIn = await login({
        email: values.email,
        password: values.password,
      });
      if (maintenanceActive && !canBypassMaintenance(signedIn)) {
        void navigate("/", { replace: true });
        return;
      }
      const nextPath = sanitizeNextPath(
        searchParams.get("redirect") ?? searchParams.get("next"),
      );
      void navigate(
        nextPath ??
          (signedIn.role === "participant"
            ? "/dashboard/participant"
            : "/dashboard/events"),
        { replace: true },
      );
    } catch (err) {
      const state = toApiErrorState(
        err,
        "Unable to sign in. Please try again.",
      );
      setServerError(state);
      showErrorToast(err, state.message);
    }
  };

  const handleParticipantSubmit = async (
    values: ParticipantRegisterValues,
  ) => {
    setServerError(null);
    try {
      const res = await apiRequest<{
        accessToken: string;
        user: UserPublicDto;
      }>("/auth/register-participant", {
        method: "POST",
        body: values,
      });
      setAccessToken(res.data.accessToken);
      setUser(res.data.user);
      const eventId = searchParams.get("event");
      const safeNext = sanitizeNextPath(
        searchParams.get("redirect") ??
          searchParams.get("next") ??
          searchParams.get("returnTo"),
      );
      void navigate(
        safeNext ??
          (eventId
            ? `/dashboard/events/${encodeURIComponent(eventId)}`
            : "/dashboard/participant"),
        { replace: true },
      );
    } catch (err) {
      const state = toApiErrorState(
        err,
        "Failed to create participant account. Please try again.",
      );
      setServerError(state);
      showErrorToast(err, state.message);
    }
  };

  const handleMemberSubmit = async (values: RegisterValues) => {
    setServerError(null);
    try {
      await registerAccount({
        ...(values.fullName ? { fullName: values.fullName } : {}),
        email: values.email,
        password: values.password,
        enrollmentNumber: values.enrollmentNumber,
        department: values.department,
        yearOfStudy: values.yearOfStudy,
        ...(values.graduationYear !== undefined
          ? { graduationYear: values.graduationYear }
          : {}),
      });
      const safeNext = sanitizeNextPath(
        searchParams.get("redirect") ?? searchParams.get("next"),
      );
      void navigate(safeNext ?? "/dashboard/events", { replace: true });
    } catch (err) {
      const state = toApiErrorState(
        err,
        "Registration failed. Please try again.",
      );
      setServerError(state);
      showErrorToast(err, state.message);
    }
  };

  return (
    <section
      className="portal-auth-card portal-auth-card--wide"
      aria-labelledby={headingId}
    >
      <div
        role="tablist"
        aria-label="Authentication mode"
        className="portal-auth-tabs"
      >
        {!maintenanceActive ? (
          <div className="portal-auth-tabs__group-header">Sign Up</div>
        ) : null}
        {visibleTabs.map((tab, index) => {
          const isSelected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`auth-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`auth-panel-${tab.id}`}
              tabIndex={isSelected ? 0 : -1}
              className={`portal-auth-tab portal-auth-tab--${tab.id}`}
              onClick={() => {
                selectTab(tab);
              }}
              onKeyDown={(e) => {
                handleTabKeyDown(e, index);
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="portal-auth-card__header">
        <h1 id={headingId} className="portal-auth-card__title">
          {currentTabConfig?.heading}
        </h1>
        <p className="portal-auth-card__subtitle">
          {currentTabConfig?.subtitle}
        </p>
        {maintenanceActive ? (
          <p className="portal-auth-card__note">
            Sign-ups are paused during maintenance.
          </p>
        ) : null}
        {activeTab === "participant" ? (
          <p className="portal-auth-card__note">
            For hackathons, only the team leader needs an account.
          </p>
        ) : null}
        {activeTab === "member" ? (
          <p className="portal-auth-card__note">
            Only registering for an event or hackathon? Use the{" "}
            <button
              type="button"
              className="portal-auth-card__switch-btn"
              onClick={() => {
                const participantTab = AUTH_TABS[1];
                if (participantTab) selectTab(participantTab);
              }}
            >
              Participant
            </button>{" "}
            tab instead.
          </p>
        ) : null}
      </div>

      {activeTab === "member" && inviteQuery.data ? (
        <div className="portal-auth-alert portal-auth-alert--info">
          <strong>
            Application details loaded for {inviteQuery.data.email}
          </strong>
          <span>
            Track: {inviteQuery.data.track} - {inviteQuery.data.focusArea}{" "}
            &middot; Year {inviteQuery.data.yearOfStudy}
          </span>
        </div>
      ) : null}

      {activeTab === "member" && inviteQuery.isError ? (
        <div
          role="alert"
          className="portal-auth-alert portal-auth-alert--error"
        >
          <span>
            {inviteQuery.error instanceof ApiClientError
              ? inviteQuery.error.message
              : "Invite link is invalid or expired. You can still register manually with your approved email."}
          </span>
        </div>
      ) : null}

      {serverError ? (
        <div
          role="alert"
          className="portal-auth-alert portal-auth-alert--error"
        >
          <span>{serverError.message}</span>
          {serverError.requestId ? (
            <span>Request ID: {serverError.requestId}</span>
          ) : null}
        </div>
      ) : null}

      <div
        id="auth-panel-signin"
        role="tabpanel"
        aria-labelledby="auth-tab-signin"
        hidden={activeTab !== "signin"}
      >
        <form
          onSubmit={loginForm.handleSubmit(
            handleLoginSubmit,
            scrollToFirstFormError,
          )}
          className="portal-auth-card__form"
          noValidate
        >
          <AuthInput
            label="Email Address"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            error={loginForm.formState.errors.email?.message}
            {...loginForm.register("email")}
          />
          <AuthPasswordInput
            label="Password"
            autoComplete="current-password"
            error={loginForm.formState.errors.password?.message}
            {...loginForm.register("password")}
          />
          <div className="portal-auth-card__links">
            <Link to="/forgot-password" className="portal-auth-link">
              Forgot password?
            </Link>
          </div>
          <AuthSubmitButton
            loading={loginForm.formState.isSubmitting}
            label="SIGN IN"
            loadingLabel="Signing in…"
          />
        </form>
        <div className="portal-auth-card__footer">
          <span>
            New to the club?{" "}
            <Link to="/join" className="portal-auth-link">
              Apply for Membership
            </Link>
          </span>
        </div>
      </div>

      <ParticipantRegisterPanel
        hidden={activeTab !== "participant"}
        form={participantForm}
        onSubmit={handleParticipantSubmit}
      />

      <MemberRegisterPanel
        hidden={activeTab !== "member"}
        yearSelectId={yearSelectId}
        form={memberForm}
        onSubmit={handleMemberSubmit}
      />
    </section>
  );
}
