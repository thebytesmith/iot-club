import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  updateProfileSchema,
  type UserPublicDto,
  type UserSessionDto,
} from "@iot-club/shared";
import type { z } from "zod";
import {
  apiRequest,
  toApiErrorState,
  type ApiErrorState,
} from "../../lib/api-client";
import { useAuth } from "../../lib/auth-store";
import { scrollToFirstFormError } from "../../lib/form-errors";
import {
  Button,
  Card,
  ErrorBanner,
  Input,
  Textarea,
} from "../../components/ui/Primitives";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { AvatarCard } from "./components/AvatarCard";
import { PasswordChangeCard } from "./components/PasswordChangeCard";
import { ActiveSessionsCard } from "./components/ActiveSessionsCard";

type ProfileValues = z.infer<typeof updateProfileSchema>;

interface NormalizedProfile {
  fullName: string;
  enrollmentNumber: string;
  department: string;
  graduationYear: string;
  bio: string;
}

function toProfileFormDefaults(user: UserPublicDto): ProfileValues {
  return {
    fullName: user.fullName,
    enrollmentNumber: user.enrollmentNumber ?? null,
    department: user.department ?? null,
    graduationYear: user.graduationYear ?? null,
    bio: user.bio ?? null,
  };
}

function normalizeProfileValues(values: {
  fullName?: string | null | undefined;
  enrollmentNumber?: string | null | undefined;
  department?: string | null | undefined;
  graduationYear?: unknown;
  bio?: string | null | undefined;
}): NormalizedProfile {
  const gradRaw = values.graduationYear;
  const gradNormalized =
    typeof gradRaw === "number"
      ? Number.isNaN(gradRaw)
        ? ""
        : String(gradRaw)
      : typeof gradRaw === "string"
        ? gradRaw.trim() === "" || Number.isNaN(Number(gradRaw))
          ? ""
          : gradRaw.trim()
        : "";

  return {
    fullName: (values.fullName ?? "").trim(),
    enrollmentNumber: (values.enrollmentNumber ?? "").trim().toUpperCase(),
    department: (values.department ?? "").trim(),
    graduationYear: gradNormalized,
    bio: (values.bio ?? "").trim(),
  };
}

function areNormalizedProfilesEqual(
  a: NormalizedProfile,
  b: NormalizedProfile,
): boolean {
  return (
    a.fullName === b.fullName &&
    a.enrollmentNumber === b.enrollmentNumber &&
    a.department === b.department &&
    a.graduationYear === b.graduationYear &&
    a.bio === b.bio
  );
}

export function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const queryClient = useQueryClient();
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<ApiErrorState | null>(null);
  const [confirmRemoveAvatar, setConfirmRemoveAvatar] = useState(false);
  const [revokeSessionTarget, setRevokeSessionTarget] = useState<string | null>(
    null,
  );

  const canManageAvatar = user !== null && user.role !== "participant";

  const sessionsQuery = useQuery({
    queryKey: ["sessions", "me"],
    queryFn: async () => {
      const res = await apiRequest<UserSessionDto[]>("/users/me/sessions");
      return res.data;
    },
  });

  const profileForm = useForm({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: user
      ? toProfileFormDefaults(user)
      : {
          fullName: "",
          enrollmentNumber: null,
          department: null,
          graduationYear: null,
          bio: null,
        },
  });

  const { reset: resetProfileForm } = profileForm;

  useEffect(() => {
    if (user) {
      resetProfileForm(toProfileFormDefaults(user));
    }
  }, [user, resetProfileForm]);

  const watchedProfile = profileForm.watch();
  const isProfileDirty =
    user !== null &&
    !areNormalizedProfilesEqual(
      normalizeProfileValues(watchedProfile),
      normalizeProfileValues(toProfileFormDefaults(user)),
    );

  const avatarMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("avatar", file);
      const res = await apiRequest<UserPublicDto>("/users/me/avatar", {
        method: "POST",
        body: formData,
        isFormData: true,
      });
      return res.data;
    },
    onSuccess: (updated) => {
      setUser(updated);
      setProfileNotice("Avatar updated successfully.");
      setProfileError(null);
    },
    onError: (err) => {
      setProfileError(toApiErrorState(err, "Avatar upload failed."));
    },
  });

  const removeAvatarMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest<UserPublicDto>("/users/me/avatar", {
        method: "DELETE",
      });
      return res.data;
    },
    onSuccess: (updated) => {
      setUser(updated);
      setConfirmRemoveAvatar(false);
      setProfileNotice("Avatar removed.");
      setProfileError(null);
    },
    onError: (err) => {
      setProfileError(toApiErrorState(err, "Failed to remove avatar."));
    },
  });

  const revokeSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      await apiRequest(`/users/me/sessions/${sessionId}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => {
      setRevokeSessionTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["sessions", "me"] });
    },
  });

  const onProfileSubmit = async (values: ProfileValues) => {
    setProfileNotice(null);
    setProfileError(null);
    try {
      const trimmedName = values.fullName?.trim();
      const trimmedEnrollment = values.enrollmentNumber?.trim();
      const trimmedDept = values.department?.trim();
      const trimmedBio = values.bio?.trim();
      const res = await apiRequest<UserPublicDto>("/users/me", {
        method: "PATCH",
        body: {
          ...(trimmedName ? { fullName: trimmedName } : {}),
          enrollmentNumber: !trimmedEnrollment
            ? null
            : trimmedEnrollment.toUpperCase(),
          department: !trimmedDept ? null : trimmedDept,
          graduationYear: values.graduationYear || null,
          bio: !trimmedBio ? null : trimmedBio,
        },
      });
      setUser(res.data);
      resetProfileForm(toProfileFormDefaults(res.data));
      setProfileNotice("Profile saved.");
    } catch (err) {
      setProfileError(toApiErrorState(err, "Failed to save profile."));
    }
  };

  if (!user) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
          Profile &amp; Sessions
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Manage your member profile, security credentials, and active devices.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-4 text-base font-semibold text-ink-primary">
            Personal Details
          </h2>

          {profileError ? (
            <div className="mb-4">
              <ErrorBanner
                message={profileError.message}
                requestId={profileError.requestId}
              />
            </div>
          ) : null}
          {profileNotice ? (
            <div className="mb-4 rounded-md border border-success-border bg-success-bg px-3 py-2 text-sm text-success-text">
              {profileNotice}
            </div>
          ) : null}

          <AvatarCard
            user={user}
            canManageAvatar={canManageAvatar}
            uploading={avatarMutation.isPending}
            removing={removeAvatarMutation.isPending}
            onUpload={(file) => {
              avatarMutation.mutate(file);
            }}
            onRemove={() => {
              setConfirmRemoveAvatar(true);
            }}
          />

          <form
            onSubmit={profileForm.handleSubmit(
              onProfileSubmit,
              scrollToFirstFormError,
            )}
            className="space-y-4"
            noValidate
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Full name"
                error={profileForm.formState.errors.fullName?.message}
                {...profileForm.register("fullName")}
              />
              <Input
                label="Enrollment number"
                error={profileForm.formState.errors.enrollmentNumber?.message}
                {...profileForm.register("enrollmentNumber")}
              />
              <Input
                label="Department"
                error={profileForm.formState.errors.department?.message}
                {...profileForm.register("department")}
              />
              <Input
                label="Graduation year"
                type="number"
                error={profileForm.formState.errors.graduationYear?.message}
                {...profileForm.register("graduationYear", {
                  setValueAs: (v: unknown) =>
                    v === "" || v === null || v === undefined
                      ? null
                      : Number(v),
                })}
              />
            </div>
            <Textarea
              label="Bio"
              error={profileForm.formState.errors.bio?.message}
              {...profileForm.register("bio")}
            />
            <Button
              type="submit"
              disabled={!isProfileDirty || profileForm.formState.isSubmitting}
              loading={profileForm.formState.isSubmitting}
            >
              Save Profile
            </Button>
          </form>
        </Card>

        <PasswordChangeCard onPasswordChanged={logout} />
      </div>

      <ActiveSessionsCard
        sessions={sessionsQuery.data}
        isLoading={sessionsQuery.isLoading}
        isError={sessionsQuery.isError}
        error={sessionsQuery.error}
        revoking={revokeSessionMutation.isPending}
        onRetry={() => {
          void sessionsQuery.refetch();
        }}
        onRevoke={(sessionId) => {
          setRevokeSessionTarget(sessionId);
        }}
      />

      <ConfirmDialog
        open={confirmRemoveAvatar}
        title="Remove profile photo?"
        description="Your current profile photo will be permanently deleted."
        confirmLabel="Remove Photo"
        loadingLabel="Removing..."
        loading={removeAvatarMutation.isPending}
        onCancel={() => {
          setConfirmRemoveAvatar(false);
        }}
        onConfirm={() => {
          removeAvatarMutation.mutate();
        }}
      />

      <ConfirmDialog
        open={revokeSessionTarget !== null}
        title="Revoke active session?"
        description="That device will be signed out immediately and will need to sign in again."
        confirmLabel="Revoke Session"
        loadingLabel="Revoking..."
        loading={revokeSessionMutation.isPending}
        onCancel={() => {
          setRevokeSessionTarget(null);
        }}
        onConfirm={() => {
          if (revokeSessionTarget) {
            revokeSessionMutation.mutate(revokeSessionTarget);
          }
        }}
      />
    </div>
  );
}
