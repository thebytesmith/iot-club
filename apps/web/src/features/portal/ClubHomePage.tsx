import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  DEFAULT_HOME_PAGE_CONFIG,
  type HomePageResponseDto,
} from "@iot-club/shared";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";
import { useTheme } from "../../lib/theme-context";
import { LoadingScreen } from "./LoadingScreen";
import { PortalAboutProjects } from "./PortalAboutProjects";
import { PortalEvents } from "./PortalEvents";
import { PortalFooter } from "./PortalFooter";
import { PortalHero } from "./PortalHero";
import { PortalJoinSection } from "./PortalJoinSection";
import { PortalNavbar } from "./PortalNavbar";
import { PortalPeople } from "./PortalPeople";
import { SPLASH_STORAGE_KEY } from "./portal-constants";
import "./portal.css";

function hasStartedSession(): boolean {
  try {
    return window.sessionStorage.getItem(SPLASH_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function markStartedSession(): void {
  try {
    window.sessionStorage.setItem(SPLASH_STORAGE_KEY, "1");
  } catch {
    // Ignore restricted sessionStorage environments
  }
}

export function ClubHomePage({
  initialSection = null,
  enableSplash = false,
}: {
  initialSection?: string | null;
  enableSplash?: boolean;
}) {
  const { theme } = useTheme();
  const [hasStarted, setHasStarted] = useState<boolean>(
    () => !enableSplash || hasStartedSession(),
  );

  const homeQuery = useQuery({
    queryKey: ["home-config"],
    queryFn: async () => {
      const res = await apiRequest<HomePageResponseDto>("/home-config");
      return res.data;
    },
  });

  useEffect(() => {
    if (!hasStarted || !initialSection) return;
    const el = document.getElementById(initialSection);
    if (el) {
      el.scrollIntoView({ behavior: "auto", block: "start" });
    }
  }, [hasStarted, initialSection, homeQuery.data]);

  if (!hasStarted) {
    return (
      <LoadingScreen
        onStart={() => {
          markStartedSession();
          setHasStarted(true);
        }}
      />
    );
  }

  return (
    <div className="portal-page ui-soft-brutal" data-theme={theme}>
      <a
        href="#main-content"
        className="portal-skip-link portal-visually-hidden"
      >
        Skip to main content
      </a>

      <PortalNavbar navbarLogo={homeQuery.data?.config.navbarLogo} />

      <main id="main-content" tabIndex={-1} className="portal-main">
        {homeQuery.isLoading ? (
          <div className="mx-auto max-w-5xl bg-surface p-8">
            <LoadingSkeleton rows={6} />
          </div>
        ) : homeQuery.isError || !homeQuery.data ? (
          <div className="mx-auto max-w-3xl p-8 pt-28 text-ink-inverse">
            <h1 className="mb-4 text-2xl font-semibold">IoT Club</h1>
            <ErrorBanner
              message={
                homeQuery.error instanceof ApiClientError
                  ? homeQuery.error.message
                  : "Failed to load IoT Club home page."
              }
              requestId={
                homeQuery.error instanceof ApiClientError
                  ? homeQuery.error.requestId
                  : undefined
              }
              onRetry={() => {
                void homeQuery.refetch();
              }}
            />
          </div>
        ) : (
          <>
            <PortalHero
              hero={homeQuery.data.config.hero}
              effectiveHeroMode={homeQuery.data.effectiveHeroMode ?? "default"}
              heroSlides={homeQuery.data.heroSlides ?? []}
            />
            <PortalAboutProjects
              about={homeQuery.data.config.about}
              statement={
                homeQuery.data.config.hero.statement.trim() ||
                DEFAULT_HOME_PAGE_CONFIG.hero.statement
              }
              projectsSection={homeQuery.data.config.projectsSection}
              featuredProjects={homeQuery.data.featuredProjects}
            />
            <PortalEvents eventsSection={homeQuery.data.config.eventsSection} />
            <PortalPeople peopleSection={homeQuery.data.config.peopleSection} />
            <PortalJoinSection
              joinSection={homeQuery.data.config.joinSection}
            />
            <PortalFooter
              copyrightText={homeQuery.data.config.footer.copyrightText}
              links={homeQuery.data.config.footer.links}
              socialLinks={homeQuery.data.config.socialLinks}
            />
          </>
        )}
      </main>
    </div>
  );
}
