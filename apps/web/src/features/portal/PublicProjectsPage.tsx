import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { PROJECT_CATEGORIES, type ProjectDto } from "@iot-club/shared";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { ErrorBanner, LoadingSkeleton } from "../../components/ui/Primitives";
import { ProjectCoverMedia } from "../../components/media/MediaPlaceholders";
import { PublicPortalShell } from "./PublicPortalShell";

export function PublicProjectsPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [openForContribOnly, setOpenForContribOnly] = useState(false);

  const isMemberOrStaff = user !== null && user.role !== "participant";

  const projectsQuery = useQuery({
    queryKey: [
      "public-projects",
      { search, statusFilter, categoryFilter, openForContribOnly },
    ],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (categoryFilter) params.set("category", categoryFilter);
      if (openForContribOnly) params.set("openForContributors", "true");
      const qs = params.toString();
      const res = await apiRequest<ProjectDto[]>(
        `/projects${qs ? `?${qs}` : ""}`,
      );
      return res.data;
    },
  });

  return (
    <PublicPortalShell
      activeRoute="projects"
      eyebrow="ENGINEERING BUILDS"
      title="IoT Club Projects"
      subtitle="Hardware builds, PCB layouts, embedded firmware, and connected telemetry systems engineered by club members."
      heroTone="blue"
      heroAction={
        isMemberOrStaff ? (
          <Link to="/dashboard/projects" className="brutal-btn">
            Open Project Workspace
          </Link>
        ) : (
          <Link to="/join" className="brutal-btn">
            Apply to Build With Us
          </Link>
        )
      }
    >
      <div className="brutal-toolbar">
        <div className="brutal-field">
          <label htmlFor="pub-proj-search" className="brutal-field__label">
            Search Projects
          </label>
          <input
            id="pub-proj-search"
            type="search"
            className="brutal-input"
            placeholder="ESP32, LoRa, PCB..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
          />
        </div>

        <div className="brutal-field">
          <label htmlFor="pub-proj-status" className="brutal-field__label">
            Build Status
          </label>
          <select
            id="pub-proj-status"
            className="brutal-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
            }}
          >
            <option value="">All public builds</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        <div className="brutal-field">
          <label htmlFor="pub-proj-cat" className="brutal-field__label">
            Category
          </label>
          <select
            id="pub-proj-cat"
            className="brutal-select"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
            }}
          >
            <option value="">All categories</option>
            {PROJECT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <label className="flex min-h-11 items-center gap-2 font-mono text-xs font-bold">
          <input
            type="checkbox"
            checked={openForContribOnly}
            onChange={(e) => {
              setOpenForContribOnly(e.target.checked);
            }}
          />
          Open for Contributors
        </label>
      </div>

      {projectsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : projectsQuery.isError ? (
        <ErrorBanner
          message={
            projectsQuery.error instanceof ApiClientError
              ? projectsQuery.error.message
              : "Failed to load projects."
          }
          onRetry={() => {
            void projectsQuery.refetch();
          }}
        />
      ) : !projectsQuery.data || projectsQuery.data.length === 0 ? (
        <div className="portal-empty-box">
          <p className="portal-empty-box__title">No public projects found</p>
          <p className="portal-empty-box__desc">
            Active and completed hardware builds will appear here once approved.
          </p>
        </div>
      ) : (
        <div className="brutal-grid">
          {projectsQuery.data.map((project, idx) => (
            <article key={project.id} className="brutal-card brutal-card--interactive">
              <div className="space-y-3">
                <ProjectCoverMedia
                  project={project}
                  variant="portal"
                  aspect="16/10"
                />

                <div className="brutal-card__badges">
                  <span className="brutal-pill brutal-pill--yellow tabular-nums">
                    #{String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="brutal-pill brutal-pill--navy">
                    {project.status.replace(/_/g, " ")}
                  </span>
                  {project.category ? (
                    <span className="brutal-pill">{project.category}</span>
                  ) : null}
                  {project.openForContributors ? (
                    <span className="brutal-pill brutal-pill--teal">
                      Open for Contributors
                    </span>
                  ) : null}
                </div>

                <h2 className="brutal-card__title">
                  <Link to={`/projects/${project.id}`}>{project.title}</Link>
                </h2>

                <p className="brutal-card__desc">{project.summary}</p>

                {project.hardwareStack.length > 0 ||
                project.techStack.length > 0 ||
                project.tags.length > 0 ? (
                  <div className="brutal-card__badges">
                    {project.hardwareStack.map((hw) => (
                      <span key={`hw-${hw}`} className="brutal-pill">
                        {hw}
                      </span>
                    ))}
                    {project.techStack.map((tech) => (
                      <span key={`tech-${tech}`} className="brutal-pill">
                        {tech}
                      </span>
                    ))}
                    {project.tags.map((tag) => (
                      <span key={`tag-${tag}`} className="brutal-pill">
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="brutal-card__actions">
                <Link to={`/projects/${project.id}`} className="brutal-btn">
                  Inspect Build
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </PublicPortalShell>
  );
}
