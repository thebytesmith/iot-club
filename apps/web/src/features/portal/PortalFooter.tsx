import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Globe } from "lucide-react";
import {
  DEFAULT_FOOTER_LINKS,
  type HomeFooterLinkDto,
  type HomePageResponseDto,
  type HomeSocialLinkDto,
} from "@iot-club/shared";
import { apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import {
  InstagramIcon,
  WhatsAppIcon,
} from "../../components/ui/BrandIcons";

function getSafeChannelUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

function SocialPlatformIcon({
  platform,
}: {
  platform: HomeSocialLinkDto["platform"];
}) {
  if (platform === "github") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.36 6.84 9.71.5.1.68-.22.68-.49 0-.24-.01-1.05-.01-1.91-2.78.62-3.37-1.2-3.37-1.2-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.05 1.53 1.05.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05A9.35 9.35 0 0 1 12 6.8c.85 0 1.71.12 2.51.35 1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z"
        />
      </svg>
    );
  }
  if (platform === "instagram") {
    return <InstagramIcon size={20} />;
  }
  if (platform === "whatsapp") {
    return <WhatsAppIcon size={20} />;
  }
  if (platform === "linkedin") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path
          fill="currentColor"
          d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z"
        />
      </svg>
    );
  }
  if (platform === "youtube") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path
          fill="currentColor"
          d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.94C17.93 4.8 12 4.8 12 4.8s-5.93 0-7.64.45a2.75 2.75 0 0 0-1.94 1.94A28.7 28.7 0 0 0 2 12a28.7 28.7 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.94c1.71.45 7.64.45 7.64.45s5.93 0 7.64-.45a2.75 2.75 0 0 0 1.94-1.94A28.7 28.7 0 0 0 22 12a28.7 28.7 0 0 0-.42-4.81ZM10 15V9l5.2 3-5.2 3Z"
        />
      </svg>
    );
  }
  return <Globe className="h-5 w-5" aria-hidden="true" />;
}

export function PortalFooter({
  copyrightText,
  links,
  socialLinks,
}: {
  copyrightText?: string | undefined;
  links?: HomeFooterLinkDto[] | undefined;
  socialLinks?: HomeSocialLinkDto[] | undefined;
}) {
  const { user } = useAuth();
  const dashboardPath =
    user?.role === "participant"
      ? "/dashboard/participant"
      : "/dashboard/events";
  const currentYear = new Date().getFullYear();

  const homeConfigQuery = useQuery({
    queryKey: ["home-config"],
    queryFn: async () =>
      (await apiRequest<HomePageResponseDto>("/home-config")).data,
    enabled:
      links === undefined &&
      copyrightText === undefined &&
      socialLinks === undefined,
  });

  const resolvedLinks =
    links ?? homeConfigQuery.data?.config.footer.links ?? DEFAULT_FOOTER_LINKS;
  const resolvedCopyright =
    copyrightText ??
    homeConfigQuery.data?.config.footer.copyrightText ??
    "IoT Club - School of Instrumentation";
  const resolvedSocialLinks = (
    socialLinks ??
    homeConfigQuery.data?.config.socialLinks ??
    []
  )
    .map((item) => {
      const safeUrl = getSafeChannelUrl(item.url);
      return safeUrl ? { ...item, safeUrl } : null;
    })
    .filter((item): item is HomeSocialLinkDto & { safeUrl: string } =>
      Boolean(item),
    );

  return (
    <footer className="portal-footer">
      <div className="portal-footer__inner">
        <div>
          <p className="portal-footer__logo">IOT CLUB</p>
          <p className="portal-footer__tagline">
            IoT Club - School of Instrumentation
          </p>
        </div>

        <nav className="portal-footer__links" aria-label="Public portal links">
          {resolvedLinks.map((item) =>
            item.url.startsWith("/") ? (
              <Link key={item.id} to={item.url}>
                {item.label}
              </Link>
            ) : (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {item.label}
              </a>
            ),
          )}
          <Link to={user ? dashboardPath : "/login"}>
            {user ? "Dashboard" : "Sign In"}
          </Link>
        </nav>
      </div>

      {resolvedSocialLinks.length > 0 ? (
        <div className="portal-footer__channels">
          <span className="portal-footer__channels-label">Club Channels</span>
          <ul
            className="portal-footer__channels-row"
            aria-label="Club channels"
          >
            {resolvedSocialLinks.map((item) => (
              <li key={item.id}>
                <a
                  href={item.safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="portal-footer__channel-btn"
                  aria-label={item.label}
                  title={item.label}
                >
                  <SocialPlatformIcon platform={item.platform} />
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="portal-footer__bottom tabular-nums">
        <span>
          &copy; {currentYear} {resolvedCopyright}
        </span>
      </div>
    </footer>
  );
}
