import type { ChangeEvent } from "react";
import { Trash2, Upload } from "lucide-react";
import type { UserPublicDto } from "@iot-club/shared";
import { Button } from "../../../components/ui/Primitives";

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return (parts[0] ?? "?").slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

export function AvatarCard({
  user,
  canManageAvatar,
  uploading,
  removing,
  onUpload,
  onRemove,
}: {
  user: UserPublicDto;
  canManageAvatar: boolean;
  uploading: boolean;
  removing: boolean;
  onUpload: (file: File) => void;
  onRemove: () => void;
}) {
  const handleAvatarChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUpload(file);
    }
  };

  return (
    <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-line pb-4">
      {user.avatar?.url ? (
        <img
          src={user.avatar.url}
          alt={user.fullName}
          className="h-16 w-16 rounded-full border border-line object-cover"
        />
      ) : (
        <div className="flex h-16 w-16 items-center justify-center rounded-full border border-line bg-accent-soft text-lg font-semibold text-accent-text">
          {getInitials(user.fullName)}
        </div>
      )}
      <div className="space-y-2">
        <div>
          <p className="text-sm font-medium text-ink-primary">{user.email}</p>
          {user.track || user.yearOfStudy ? (
            <p className="text-xs text-ink-secondary">
              {user.yearOfStudy ? `Year ${user.yearOfStudy}` : ""}
              {user.yearOfStudy && user.track ? " · " : ""}
              {user.track
                ? `${user.track}${user.focusArea ? ` (${user.focusArea})` : ""}`
                : ""}
            </p>
          ) : null}
        </div>
        {canManageAvatar ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium text-ink-primary hover:bg-subtle sm:min-h-9">
              <Upload className="h-4 w-4" aria-hidden="true" />
              {uploading
                ? "Uploading..."
                : user.avatar?.url
                  ? "Change Avatar"
                  : "Upload Avatar"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarChange}
                disabled={uploading || removing}
                className="sr-only"
              />
            </label>
            {user.avatar?.url ? (
              <Button
                variant="secondary"
                size="sm"
                loading={removing}
                disabled={uploading}
                onClick={onRemove}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Remove Avatar
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
