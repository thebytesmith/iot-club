import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";
import { ProjectGalleryViewer } from "../../components/media/ProjectGalleryViewer";
import type { ProjectDetailResponse } from "../shared/query-types";
import { PublicPortalShell } from "./PublicPortalShell";

export function PublicProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const isMemberOrStaff = user !== null && user.role !== "participant";

  const detailQuery = useQuery({
    queryKey: ["public-project", id],
    queryFn: async () =>
      (await apiRequest<ProjectDetailResponse>(`/projects/${id ?? ""}`)).data,
    enabled: Boolean(id),
  });

  const data = detailQuery.data;

  return (
    <PublicPortalShell
      activeRoute="projects"
      eyebrow="PROJECT BUILD LOG"
      title={data?.project.title ?? "Project Details"}
      subtitle={
        data?.project.summary ?? "Loading project architecture and updates..."
      }
      heroTone="blue"
      heroAction={
        isMemberOrStaff ? (
          <Link
            to={`/dashboard/projects/${id ?? ""}`}
            className="brutal-btn brutal-btn--secondary"
          >
            Open in Dashboard
          </Link>
        ) : undefined
      }
    >
      <Link to="/projects" className="brutal-back-link">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Projects
      </Link>

      {detailQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : detailQuery.isError || !data ? (
        <ErrorBanner
          message={
            detailQuery.error instanceof ApiClientError
              ? detailQuery.error.message
              : "Project not found."
          }
          onRetry={() => {
            void detailQuery.refetch();
          }}
        />
      ) : (
        <div className="brutal-detail-layout">
          <div className="space-y-6">
            <article className="brutal-card brutal-card--white">
              <ProjectGalleryViewer project={data.project} variant="portal" />

              <div className="brutal-card__badges">
                <span className="brutal-pill brutal-pill--yellow">
                  {data.project.status.replace(/_/g, " ")}
                </span>
                {data.project.category ? (
                  <span className="brutal-pill brutal-pill--navy">
                    {data.project.category}
                  </span>
                ) : null}
                {data.project.openForContributors ? (
                  <span className="brutal-pill brutal-pill--teal">
                    Open for Contributors
                  </span>
                ) : null}
                {data.project.tags.map((tag) => (
                  <span key={tag} className="brutal-pill">
                    {tag}
                  </span>
                ))}
              </div>
              <p className="brutal-card__desc whitespace-pre-line">
                {data.project.description}
              </p>
              {data.project.hardwareStack.length > 0 ||
              data.project.techStack.length > 0 ||
              (data.project.openForContributors &&
                data.project.lookingForRoles.length > 0) ? (
                <div className="mt-4 space-y-3 border-t-2 border-dark pt-3">
                  {data.project.hardwareStack.length > 0 ? (
                    <div>
                      <p className="font-mono text-xs font-bold uppercase">
                        Hardware Stack
                      </p>
                      <div className="brutal-card__badges mt-1">
                        {data.project.hardwareStack.map((hw) => (
                          <span key={hw} className="brutal-pill">
                            {hw}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {data.project.techStack.length > 0 ? (
                    <div>
                      <p className="font-mono text-xs font-bold uppercase">
                        Tech Stack
                      </p>
                      <div className="brutal-card__badges mt-1">
                        {data.project.techStack.map((tech) => (
                          <span key={tech} className="brutal-pill">
                            {tech}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {data.project.openForContributors &&
                  data.project.lookingForRoles.length > 0 ? (
                    <div>
                      <p className="font-mono text-xs font-bold uppercase">
                        Looking for Roles
                      </p>
                      <div className="brutal-card__badges mt-1">
                        {data.project.lookingForRoles.map((role) => (
                          <span
                            key={role}
                            className="brutal-pill brutal-pill--teal"
                          >
                            {role}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-3 pt-2">
                {data.project.repositoryUrl ? (
                  <a
                    href={data.project.repositoryUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="brutal-btn"
                  >
                    Repository
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                ) : null}
                {data.project.demoUrl ? (
                  <a
                    href={data.project.demoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="brutal-btn brutal-btn--secondary"
                  >
                    Live Demo
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                ) : null}
                {data.project.documentationUrl ? (
                  <a
                    href={data.project.documentationUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="brutal-btn brutal-btn--secondary"
                  >
                    Documentation
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </article>

            <article className="brutal-card">
              <h2 className="brutal-card__title">Build Log Updates</h2>
              {data.updates.length === 0 ? (
                <p className="font-mono text-xs">
                  No progress updates posted yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.updates.map((upd) => (
                    <div
                      key={upd.id}
                      className="border-2 border-dark bg-surface p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="font-mono text-sm">
                          {upd.title}
                        </strong>
                        {upd.milestoneTag ? (
                          <span className="brutal-pill brutal-pill--teal">
                            {upd.milestoneTag}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm">{upd.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </div>

          <aside className="brutal-card">
            <h2 className="brutal-card__title">Team</h2>
            <ul className="space-y-2">
              {data.memberships
                .filter((m) => m.status === "active")
                .map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between border-2 border-dark bg-surface px-3 py-2 font-mono text-xs"
                  >
                    <span className="font-bold">
                      {m.user?.fullName ?? m.userId}
                    </span>
                    <span className="brutal-pill">{m.role}</span>
                  </li>
                ))}
            </ul>
          </aside>
        </div>
      )}
    </PublicPortalShell>
  );
}
