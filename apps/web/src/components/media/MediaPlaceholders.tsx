import { useState } from "react";
import type {
  EventDto,
  EventType,
  HackathonDto,
  ProjectDto,
} from "@iot-club/shared";
import {
  Calendar,
  CircuitBoard,
  Cpu,
  Mic,
  Terminal,
  Trophy,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { getProjectCoverImage } from "./media-utils";

const EVENT_TYPE_ICONS: Record<EventType, LucideIcon> = {
  workshop: Wrench,
  seminar: Mic,
  competition: Trophy,
  meetup: Users,
  session: Calendar,
};

const EVENT_PORTAL_STYLES: Record<EventType, string> = {
  workshop: "portal-media-placeholder--workshop",
  seminar: "portal-media-placeholder--seminar",
  competition: "portal-media-placeholder--competition",
  meetup: "portal-media-placeholder--meetup",
  session: "portal-media-placeholder--session",
};

export function EventBannerMedia({
  event,
  variant = "dashboard",
  className = "",
}: {
  event: Pick<EventDto, "title" | "type" | "mode" | "banner">;
  variant?: "dashboard" | "portal";
  className?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  if (event.banner?.url && !errored) {
    const baseClass =
      variant === "portal"
        ? "brutal-card__media block aspect-[16/9] w-full object-cover"
        : "block aspect-[16/9] w-full rounded-md border border-line object-cover";
    return (
      <div
        className={`relative aspect-[16/9] w-full overflow-hidden ${
          variant === "portal" ? "" : "rounded-md"
        }`}
      >
        {!loaded ? (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse bg-subtle"
          />
        ) : null}
        <img
          src={event.banner.url}
          alt={event.banner.alt || event.title}
          loading="lazy"
          onLoad={() => {
            setLoaded(true);
          }}
          onError={() => {
            setErrored(true);
          }}
          className={`${baseClass} transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          } ${className}`.trim()}
        />
      </div>
    );
  }

  const Icon = EVENT_TYPE_ICONS[event.type];

  if (variant === "portal") {
    return (
      <div
        className={`portal-media-placeholder ${EVENT_PORTAL_STYLES[event.type]} ${className}`.trim()}
      >
        <Icon className="h-7 w-7 shrink-0" aria-hidden="true" />
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="portal-media-placeholder__tag">
            {event.type.replace("_", " ")}
          </span>
          <span className="portal-media-placeholder__sub">
            {event.mode.replace("_", " ")}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-md border border-line bg-subtle p-4 text-center text-ink-secondary ${className}`.trim()}
    >
      <Icon className="h-7 w-7 shrink-0 text-accent-text" aria-hidden="true" />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary">
          {event.type.replace("_", " ")}
        </span>
        <span className="text-xs text-ink-muted">
          · {event.mode.replace("_", " ")}
        </span>
      </div>
    </div>
  );
}

export function ProjectCoverMedia({
  project,
  variant = "dashboard",
  aspect = "16/10",
  className = "",
}: {
  project: Pick<ProjectDto, "title" | "tags" | "status" | "images">;
  variant?: "dashboard" | "portal";
  aspect?: "16/10" | "16/9";
  className?: string;
}) {
  const aspectClass = aspect === "16/9" ? "aspect-[16/9]" : "aspect-[16/10]";
  const cover = getProjectCoverImage(project);

  if (cover?.url) {
    const baseClass =
      variant === "portal"
        ? `block ${aspectClass} w-full border-2 border-dark object-cover`
        : `block ${aspectClass} w-full rounded-md border border-line object-cover`;
    return (
      <img
        src={cover.url}
        alt={cover.alt || project.title}
        loading="lazy"
        className={`${baseClass} ${className}`.trim()}
      />
    );
  }

  const label =
    project.tags.length > 0
      ? project.tags.slice(0, 2).join(" · ")
      : project.status.replace(/_/g, " ");

  if (variant === "portal") {
    return (
      <div
        className={`portal-media-placeholder portal-media-placeholder--project ${aspectClass} ${className}`.trim()}
      >
        <CircuitBoard className="h-7 w-7 shrink-0" aria-hidden="true" />
        <span className="portal-media-placeholder__tag">{label}</span>
      </div>
    );
  }

  return (
    <div
      className={`flex ${aspectClass} w-full flex-col items-center justify-center gap-2 rounded-md border border-line bg-subtle p-4 text-center text-ink-secondary ${className}`.trim()}
    >
      <Cpu className="h-7 w-7 shrink-0 text-accent-text" aria-hidden="true" />
      <span className="font-mono text-xs font-semibold uppercase tracking-wider">
        {label}
      </span>
    </div>
  );
}

export function HackathonBannerMedia({
  hackathon,
  variant = "dashboard",
  className = "",
}: {
  hackathon: Pick<
    HackathonDto,
    "title" | "banner" | "minTeamSize" | "maxTeamSize"
  >;
  variant?: "dashboard" | "portal";
  className?: string;
}) {
  if (hackathon.banner?.url) {
    const baseClass =
      variant === "portal"
        ? "brutal-card__media block aspect-[16/9] w-full object-cover"
        : "block aspect-[16/9] w-full rounded-md border border-line object-cover";
    return (
      <img
        src={hackathon.banner.url}
        alt={hackathon.banner.alt || hackathon.title}
        loading="lazy"
        className={`${baseClass} ${className}`.trim()}
      />
    );
  }

  const teamLabel = `Team ${hackathon.minTeamSize}-${hackathon.maxTeamSize}`;

  if (variant === "portal") {
    return (
      <div
        className={`portal-media-placeholder portal-media-placeholder--competition ${className}`.trim()}
      >
        <Terminal className="h-7 w-7 shrink-0" aria-hidden="true" />
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="portal-media-placeholder__tag">Hackathon</span>
          <span className="portal-media-placeholder__sub">{teamLabel}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-md border border-line bg-subtle p-4 text-center text-ink-secondary ${className}`.trim()}
    >
      <Terminal
        className="h-7 w-7 shrink-0 text-accent-text"
        aria-hidden="true"
      />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary">
          Hackathon
        </span>
        <span className="text-xs text-ink-muted">· {teamLabel}</span>
      </div>
    </div>
  );
}
