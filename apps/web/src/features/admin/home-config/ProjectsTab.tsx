import type { Dispatch, SetStateAction } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import type { ProjectDto, UpdateHomePageConfigInput } from "@iot-club/shared";
import {
  Button,
  Card,
  Input,
  LoadingSkeleton,
  StatusBadge,
} from "../../../components/ui/Primitives";
import type { ApiErrorState } from "../../../lib/api-client";

export function ProjectsTab({
  draft,
  setDraft,
  allProjects,
  isLoading,
  onError,
}: {
  draft: UpdateHomePageConfigInput;
  setDraft: Dispatch<SetStateAction<UpdateHomePageConfigInput>>;
  allProjects: ProjectDto[];
  isLoading: boolean;
  onError: (err: ApiErrorState | null) => void;
}) {
  const toggleFeaturedProject = (projectId: string) => {
    setDraft((prev) => {
      const current = prev.projectsSection.featuredProjectIds;
      if (current.includes(projectId)) {
        return {
          ...prev,
          projectsSection: {
            ...prev.projectsSection,
            featuredProjectIds: current.filter((id) => id !== projectId),
          },
        };
      }
      if (current.length >= 6) {
        onError({
          message: "You can feature at most 6 projects on the home page.",
        });
        return prev;
      }
      onError(null);
      return {
        ...prev,
        projectsSection: {
          ...prev.projectsSection,
          featuredProjectIds: [...current, projectId],
        },
      };
    });
  };

  const moveFeaturedProject = (index: number, direction: -1 | 1) => {
    setDraft((prev) => {
      const ids = [...prev.projectsSection.featuredProjectIds];
      const nextIdx = index + direction;
      if (nextIdx < 0 || nextIdx >= ids.length) return prev;
      const current = ids[index];
      const target = ids[nextIdx];
      if (!current || !target) return prev;
      ids[index] = target;
      ids[nextIdx] = current;
      return {
        ...prev,
        projectsSection: { ...prev.projectsSection, featuredProjectIds: ids },
      };
    });
  };

  return (
    <Card className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-md flex-1">
          <Input
            label="Section Label"
            value={draft.projectsSection.label}
            onChange={(e) => {
              setDraft((p) => ({
                ...p,
                projectsSection: {
                  ...p.projectsSection,
                  label: e.target.value,
                },
              }));
            }}
          />
        </div>
        <p className="text-xs text-ink-secondary tabular-nums">
          Selected: {draft.projectsSection.featuredProjectIds.length} / 6
        </p>
      </div>

      {draft.projectsSection.featuredProjectIds.length > 0 ? (
        <div className="space-y-2 rounded-md border border-line bg-subtle p-4">
          <h3 className="text-sm font-semibold text-ink-primary">
            Display Order on Home Page
          </h3>
          {draft.projectsSection.featuredProjectIds.map((pid, idx) => {
            const proj = allProjects.find((p) => p.id === pid);
            return (
              <div
                key={pid}
                className="flex items-center justify-between gap-3 rounded border border-line bg-surface px-3 py-2"
              >
                <div className="min-w-0">
                  <span className="mr-2 font-mono text-xs text-ink-muted tabular-nums">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="text-sm font-medium text-ink-primary">
                    {proj ? proj.title : pid}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Move project up"
                    disabled={idx === 0}
                    onClick={() => {
                      moveFeaturedProject(idx, -1);
                    }}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Move project down"
                    disabled={
                      idx ===
                      draft.projectsSection.featuredProjectIds.length - 1
                    }
                    onClick={() => {
                      moveFeaturedProject(idx, 1);
                    }}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    aria-label="Remove featured project"
                    onClick={() => {
                      toggleFeaturedProject(pid);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-ink-primary">
          Available Active / Completed Projects
        </h3>
        {isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : allProjects.length === 0 ? (
          <p className="text-sm text-ink-secondary">
            No active or completed projects exist yet. Approve or create
            projects under Projects first.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {allProjects.map((project) => {
              const selected =
                draft.projectsSection.featuredProjectIds.includes(project.id);
              return (
                <div
                  key={project.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-line p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink-primary">
                        {project.title}
                      </span>
                      <StatusBadge
                        tone={
                          project.status === "completed" ? "success" : "info"
                        }
                      >
                        {project.status}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                      {project.summary}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={selected ? "secondary" : "primary"}
                    onClick={() => {
                      toggleFeaturedProject(project.id);
                    }}
                  >
                    {selected ? "Selected" : "Feature"}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
