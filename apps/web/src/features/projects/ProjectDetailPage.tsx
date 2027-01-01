import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { formatStatusLabel, statusTone } from "../../lib/status-tone";
import type { MemberPickerOption } from "../../components/ui/MemberSearchPicker";
import {
  Button,
  Card,
  ErrorBanner,
  LoadingSkeleton,
  StatusBadge,
} from "../../components/ui/Primitives";
import { ProjectGalleryViewer } from "../../components/media/ProjectGalleryViewer";
import { ProjectImagesManager } from "../../components/media/ProjectImagesManager";
import type { ProjectDetailResponse } from "../shared/query-types";
import { ProjectModals } from "./components/ProjectModals";
import { ProjectTeamAndUpdatesGrid } from "./components/ProjectTeamAndUpdatesGrid";
import {
  useProjectDetailActions,
  type PendingProjectAction,
} from "./hooks/useProjectDetailActions";

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [updateTitle, setUpdateTitle] = useState("");
  const [updateBody, setUpdateBody] = useState("");
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteDraftModalOpen, setDeleteDraftModalOpen] = useState(false);
  const [pendingProjectAction, setPendingProjectAction] =
    useState<PendingProjectAction>(null);
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editTagsRaw, setEditTagsRaw] = useState("");
  const [editHardwareStackRaw, setEditHardwareStackRaw] = useState("");
  const [editTechStackRaw, setEditTechStackRaw] = useState("");
  const [editRepositoryUrl, setEditRepositoryUrl] = useState("");
  const [editDemoUrl, setEditDemoUrl] = useState("");
  const [editDocumentationUrl, setEditDocumentationUrl] = useState("");
  const [editOpenForContributors, setEditOpenForContributors] = useState(false);
  const [editLookingForRolesRaw, setEditLookingForRolesRaw] = useState("");
  const [inviteUserId, setInviteUserId] = useState("");
  const [actionError, setActionError] = useState<{
    message: string;
    requestId?: string;
  } | null>(null);

  const detailQuery = useQuery({
    queryKey: ["project", id],
    queryFn: async () =>
      (await apiRequest<ProjectDetailResponse>(`/projects/${id ?? ""}`)).data,
    enabled: Boolean(id),
  });

  const {
    refresh,
    reviewMutation,
    acceptInviteMutation,
    declineInviteMutation,
    requestJoinMutation,
    reviewRequestMutation,
    inviteMemberMutation,
    leaveMutation,
    postUpdateMutation,
    updateProjectMutation,
    deleteDraftMutation,
  } = useProjectDetailActions({
    id,
    updateTitle,
    setUpdateTitle,
    updateBody,
    setUpdateBody,
    editTitle,
    editSummary,
    editDescription,
    editCategory,
    editTagsRaw,
    editHardwareStackRaw,
    editTechStackRaw,
    editRepositoryUrl,
    editDemoUrl,
    editDocumentationUrl,
    editOpenForContributors,
    editLookingForRolesRaw,
    setEditModalOpen,
    setInviteUserId,
    setPendingProjectAction,
    setPendingRequestId,
    setActionError,
  });

  const isCore = user?.role === "core";
  const isAdmin = user?.role === "admin";
  const myMembership = detailQuery.data?.memberships.find(
    (m) =>
      m.userId === user?.id &&
      (m.status === "active" ||
        m.status === "invited" ||
        m.status === "requested"),
  );
  const isProjectLeader =
    myMembership?.role === "leader" && myMembership.status === "active";
  const canManageProject = isCore || isProjectLeader;
  const canEditProject = isAdmin || isProjectLeader;

  const [selectedInviteMember, setSelectedInviteMember] =
    useState<MemberPickerOption | null>(null);

  useEffect(() => {
    if (!inviteUserId) {
      setSelectedInviteMember(null);
    }
  }, [inviteUserId]);

  if (detailQuery.isLoading) {
    return <LoadingSkeleton rows={4} />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorBanner
        message={
          detailQuery.error instanceof ApiClientError
            ? detailQuery.error.message
            : "Project could not be loaded."
        }
        onRetry={() => {
          void detailQuery.refetch();
        }}
      />
    );
  }

  const { project, memberships, updates } = detailQuery.data;
  const isEligibleMember = user?.role === "member";
  const canRequestToJoin =
    isEligibleMember &&
    !myMembership &&
    project.status === "active";

  const existingMemberIds = new Set(
    memberships
      .filter(
        (m) =>
          m.status === "active" ||
          m.status === "invited" ||
          m.status === "requested",
      )
      .map((m) => m.userId),
  );
  const pendingRequests = memberships.filter((m) => m.status === "requested");
  const visibleMemberships = memberships.filter(
    (m) => m.status === "active" || m.status === "invited",
  );

  return (
    <div className="space-y-6">
      <Link
        to="/dashboard/projects"
        className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary hover:text-ink-primary"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Projects
      </Link>

      {actionError ? (
        <ErrorBanner
          message={actionError.message}
          requestId={actionError.requestId}
        />
      ) : null}

      <Card className="space-y-4">
        {project.images.length > 0 ? (
          <ProjectGalleryViewer project={project} variant="dashboard" />
        ) : null}

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={statusTone(project.status)}>
                {formatStatusLabel(project.status)}
              </StatusBadge>
              {project.category ? (
                <StatusBadge tone="neutral">{project.category}</StatusBadge>
              ) : null}
              {project.openForContributors ? (
                <StatusBadge tone="info">Open for Contributors</StatusBadge>
              ) : null}
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary">
              {project.title}
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">{project.summary}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canEditProject ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditTitle(project.title);
                  setEditSummary(project.summary);
                  setEditDescription(project.description);
                  setEditCategory(project.category ?? "");
                  setEditTagsRaw(project.tags.join(", "));
                  setEditHardwareStackRaw(project.hardwareStack.join(", "));
                  setEditTechStackRaw(project.techStack.join(", "));
                  setEditRepositoryUrl(project.repositoryUrl ?? "");
                  setEditDemoUrl(project.demoUrl ?? "");
                  setEditDocumentationUrl(project.documentationUrl ?? "");
                  setEditOpenForContributors(project.openForContributors);
                  setEditLookingForRolesRaw(project.lookingForRoles.join(", "));
                  setEditModalOpen(true);
                }}
              >
                Edit Project
              </Button>
            ) : null}
            {isAdmin && project.status === "draft" ? (
              <Button
                variant="danger"
                size="sm"
                loading={deleteDraftMutation.isPending}
                onClick={() => {
                  setDeleteDraftModalOpen(true);
                }}
              >
                Delete Draft
              </Button>
            ) : null}
            {isCore &&
            project.status === "pending_approval" &&
            project.createdBy !== user.id ? (
              <>
                <Button
                  size="sm"
                  loading={reviewMutation.isPending}
                  onClick={() => {
                    reviewMutation.mutate("active");
                  }}
                >
                  Approve
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  loading={reviewMutation.isPending}
                  onClick={() => {
                    setPendingProjectAction("reject");
                  }}
                >
                  Reject
                </Button>
              </>
            ) : null}
            {isCore &&
            ["active", "completed", "rejected", "draft"].includes(
              project.status,
            ) ? (
              <>
                {project.status === "active" ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={reviewMutation.isPending}
                    onClick={() => {
                      setPendingProjectAction("complete");
                    }}
                  >
                    Mark Completed
                  </Button>
                ) : null}
                <Button
                  variant="danger"
                  size="sm"
                  loading={reviewMutation.isPending}
                  onClick={() => {
                    setPendingProjectAction("archive");
                  }}
                >
                  Archive Project
                </Button>
              </>
            ) : null}
            {canRequestToJoin ? (
              <Button
                size="sm"
                loading={requestJoinMutation.isPending}
                onClick={() => {
                  requestJoinMutation.mutate();
                }}
              >
                Request to Join
              </Button>
            ) : null}
            {myMembership?.status === "requested" ? (
              <StatusBadge tone="neutral">Join Request Pending</StatusBadge>
            ) : null}
            {myMembership?.status === "invited" && isEligibleMember ? (
              <>
                <Button
                  size="sm"
                  loading={acceptInviteMutation.isPending}
                  onClick={() => {
                    acceptInviteMutation.mutate();
                  }}
                >
                  Accept Team Invite
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={declineInviteMutation.isPending}
                  onClick={() => {
                    setPendingProjectAction("decline");
                  }}
                >
                  Decline Invite
                </Button>
              </>
            ) : null}
            {myMembership?.status === "active" ? (
              <Button
                variant="danger"
                size="sm"
                loading={leaveMutation.isPending}
                onClick={() => {
                  setPendingProjectAction("leave");
                }}
              >
                Leave Project
              </Button>
            ) : null}
          </div>
        </div>

        <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-secondary">
          {project.description}
        </p>

        {project.hardwareStack.length > 0 ||
        project.techStack.length > 0 ||
        (project.openForContributors && project.lookingForRoles.length > 0) ? (
          <div className="grid grid-cols-1 gap-3 border-t border-line pt-3 sm:grid-cols-3">
            {project.hardwareStack.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                  Hardware Stack
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {project.hardwareStack.map((hw) => (
                    <StatusBadge key={hw} tone="accent">
                      {hw}
                    </StatusBadge>
                  ))}
                </div>
              </div>
            ) : null}
            {project.techStack.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                  Tech Stack
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {project.techStack.map((tech) => (
                    <StatusBadge key={tech} tone="neutral">
                      {tech}
                    </StatusBadge>
                  ))}
                </div>
              </div>
            ) : null}
            {project.openForContributors &&
            project.lookingForRoles.length > 0 ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                  Looking for Roles
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {project.lookingForRoles.map((role) => (
                    <StatusBadge key={role} tone="info">
                      {role}
                    </StatusBadge>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {project.repositoryUrl ||
        project.demoUrl ||
        project.documentationUrl ? (
          <div className="flex flex-wrap gap-4 border-t border-line pt-3 text-sm">
            {project.repositoryUrl ? (
              <a
                href={project.repositoryUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
              >
                Repository{" "}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
            {project.demoUrl ? (
              <a
                href={project.demoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
              >
                Live Demo{" "}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
            {project.documentationUrl ? (
              <a
                href={project.documentationUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline"
              >
                Documentation{" "}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        ) : null}
      </Card>

      {canEditProject ? (
        <Card>
          <ProjectImagesManager
            projectId={project.id}
            images={project.images}
            projectTitle={project.title}
            onUpdated={() => {
              refresh();
            }}
          />
        </Card>
      ) : null}

      <ProjectTeamAndUpdatesGrid
        visibleMemberships={visibleMemberships}
        pendingRequests={pendingRequests}
        existingMemberIds={existingMemberIds}
        canManageProject={canManageProject}
        myMembership={myMembership}
        isCore={isCore}
        updates={updates}
        selectedInviteMember={selectedInviteMember}
        setSelectedInviteMember={setSelectedInviteMember}
        inviteUserId={inviteUserId}
        setInviteUserId={setInviteUserId}
        reviewRequestPending={reviewRequestMutation.isPending}
        invitePending={inviteMemberMutation.isPending}
        onApproveRequest={(membershipId) => {
          reviewRequestMutation.mutate({ membershipId, action: "approve" });
        }}
        onRejectRequest={(membershipId) => {
          setPendingRequestId(membershipId);
          setPendingProjectAction("reject-request");
        }}
        onInviteMember={(userId) => {
          inviteMemberMutation.mutate(userId);
        }}
        updateTitle={updateTitle}
        setUpdateTitle={setUpdateTitle}
        updateBody={updateBody}
        setUpdateBody={setUpdateBody}
        postUpdatePending={postUpdateMutation.isPending}
        onPostUpdate={() => {
          postUpdateMutation.mutate();
        }}
      />

      <ProjectModals
        project={project}
        editModalOpen={editModalOpen}
        onCloseEdit={() => {
          setEditModalOpen(false);
        }}
        editTitle={editTitle}
        setEditTitle={setEditTitle}
        editSummary={editSummary}
        setEditSummary={setEditSummary}
        editDescription={editDescription}
        setEditDescription={setEditDescription}
        editCategory={editCategory}
        setEditCategory={setEditCategory}
        editTagsRaw={editTagsRaw}
        setEditTagsRaw={setEditTagsRaw}
        editHardwareStackRaw={editHardwareStackRaw}
        setEditHardwareStackRaw={setEditHardwareStackRaw}
        editTechStackRaw={editTechStackRaw}
        setEditTechStackRaw={setEditTechStackRaw}
        editRepositoryUrl={editRepositoryUrl}
        setEditRepositoryUrl={setEditRepositoryUrl}
        editDemoUrl={editDemoUrl}
        setEditDemoUrl={setEditDemoUrl}
        editDocumentationUrl={editDocumentationUrl}
        setEditDocumentationUrl={setEditDocumentationUrl}
        editOpenForContributors={editOpenForContributors}
        setEditOpenForContributors={setEditOpenForContributors}
        editLookingForRolesRaw={editLookingForRolesRaw}
        setEditLookingForRolesRaw={setEditLookingForRolesRaw}
        updatePending={updateProjectMutation.isPending}
        onSaveEdit={() => {
          updateProjectMutation.mutate();
        }}
        onRefresh={refresh}
        deleteDraftModalOpen={deleteDraftModalOpen}
        onCloseDeleteDraft={() => {
          setDeleteDraftModalOpen(false);
        }}
        deletePending={deleteDraftMutation.isPending}
        onConfirmDeleteDraft={() => {
          deleteDraftMutation.mutate();
        }}
        pendingProjectAction={pendingProjectAction}
        pendingRequestId={pendingRequestId}
        actionPending={
          reviewMutation.isPending ||
          leaveMutation.isPending ||
          declineInviteMutation.isPending ||
          reviewRequestMutation.isPending
        }
        onClosePendingAction={() => {
          setPendingProjectAction(null);
          setPendingRequestId(null);
        }}
        onConfirmPendingAction={() => {
          if (pendingProjectAction === "reject") {
            reviewMutation.mutate("rejected");
          } else if (
            pendingProjectAction === "reject-request" &&
            pendingRequestId
          ) {
            reviewRequestMutation.mutate({
              membershipId: pendingRequestId,
              action: "reject",
            });
          } else if (pendingProjectAction === "archive") {
            reviewMutation.mutate("archived");
          } else if (pendingProjectAction === "complete") {
            reviewMutation.mutate("completed");
          } else if (pendingProjectAction === "leave") {
            leaveMutation.mutate();
          } else if (pendingProjectAction === "decline") {
            declineInviteMutation.mutate();
          }
        }}
      />
    </div>
  );
}
