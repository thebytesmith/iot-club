import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import type { ProjectDto } from "@iot-club/shared";
import { ApiClientError, apiRequest } from "../../../lib/api-client";

export type PendingProjectAction =
  | "reject"
  | "reject-request"
  | "archive"
  | "complete"
  | "leave"
  | "decline"
  | null;

interface UseProjectDetailActionsParams {
  id: string | undefined;
  updateTitle: string;
  setUpdateTitle: (v: string) => void;
  updateBody: string;
  setUpdateBody: (v: string) => void;
  editTitle: string;
  editSummary: string;
  editDescription: string;
  editCategory: string;
  editTagsRaw: string;
  editHardwareStackRaw: string;
  editTechStackRaw: string;
  editRepositoryUrl: string;
  editDemoUrl: string;
  editDocumentationUrl: string;
  editOpenForContributors: boolean;
  editLookingForRolesRaw: string;
  setEditModalOpen: (v: boolean) => void;
  setInviteUserId: (v: string) => void;
  setPendingProjectAction: (v: PendingProjectAction) => void;
  setPendingRequestId: (v: string | null) => void;
  setActionError: (err: { message: string; requestId?: string } | null) => void;
}

export function useProjectDetailActions(params: UseProjectDetailActionsParams) {
  const {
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
  } = params;

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const onError = (err: unknown) => {
    if (err instanceof ApiClientError) {
      setActionError({ message: err.message, requestId: err.requestId });
    } else {
      setActionError({ message: "Action failed." });
    }
  };

  const refresh = () => {
    setActionError(null);
    void queryClient.invalidateQueries({ queryKey: ["project", id] });
    void queryClient.invalidateQueries({ queryKey: ["projects"] });
  };

  const reviewMutation = useMutation({
    mutationFn: (status: "active" | "rejected" | "completed" | "archived") =>
      apiRequest(`/projects/${id ?? ""}/review`, {
        method: "POST",
        body: { status },
      }),
    onSuccess: () => {
      setPendingProjectAction(null);
      refresh();
    },
    onError,
  });

  const acceptInviteMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/projects/${id ?? ""}/accept`, { method: "POST" }),
    onSuccess: () => {
      setPendingProjectAction(null);
      refresh();
    },
    onError,
  });

  const declineInviteMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/projects/${id ?? ""}/decline`, { method: "POST" }),
    onSuccess: () => {
      setPendingProjectAction(null);
      refresh();
    },
    onError,
  });

  const requestJoinMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/projects/${id ?? ""}/request-join`, { method: "POST" }),
    onSuccess: refresh,
    onError,
  });

  const reviewRequestMutation = useMutation({
    mutationFn: (payload: {
      membershipId: string;
      action: "approve" | "reject";
    }) =>
      apiRequest(
        `/projects/${id ?? ""}/requests/${payload.membershipId}/review`,
        {
          method: "POST",
          body: { action: payload.action },
        },
      ),
    onSuccess: () => {
      setPendingProjectAction(null);
      setPendingRequestId(null);
      refresh();
    },
    onError,
  });

  const inviteMemberMutation = useMutation({
    mutationFn: (userId: string) =>
      apiRequest(`/projects/${id ?? ""}/invite`, {
        method: "POST",
        body: { userId, role: "contributor" },
      }),
    onSuccess: () => {
      setInviteUserId("");
      refresh();
    },
    onError,
  });

  const leaveMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/projects/${id ?? ""}/leave`, { method: "POST" }),
    onSuccess: () => {
      setPendingProjectAction(null);
      refresh();
    },
    onError,
  });

  const postUpdateMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/projects/${id ?? ""}/updates`, {
        method: "POST",
        body: { title: updateTitle, body: updateBody },
      }),
    onSuccess: () => {
      setUpdateTitle("");
      setUpdateBody("");
      refresh();
    },
    onError,
  });

  const updateProjectMutation = useMutation({
    mutationFn: () =>
      apiRequest<ProjectDto>(`/projects/${id ?? ""}`, {
        method: "PATCH",
        body: {
          title: editTitle,
          summary: editSummary,
          description: editDescription,
          category: editCategory || null,
          tags: editTagsRaw
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          hardwareStack: editHardwareStackRaw
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          techStack: editTechStackRaw
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          repositoryUrl: editRepositoryUrl.trim()
            ? editRepositoryUrl.trim()
            : null,
          demoUrl: editDemoUrl.trim() ? editDemoUrl.trim() : null,
          documentationUrl: editDocumentationUrl.trim()
            ? editDocumentationUrl.trim()
            : null,
          openForContributors: editOpenForContributors,
          lookingForRoles: editOpenForContributors
            ? editLookingForRolesRaw
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean)
            : [],
        },
      }),
    onSuccess: () => {
      setEditModalOpen(false);
      refresh();
    },
    onError,
  });

  const deleteDraftMutation = useMutation({
    mutationFn: () => apiRequest(`/projects/${id ?? ""}`, { method: "DELETE" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      void navigate("/dashboard/projects");
    },
    onError,
  });

  return {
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
  };
}
