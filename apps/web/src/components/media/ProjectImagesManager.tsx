import {
  useEffect,
  useId,
  useMemo,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import {
  PROJECT_MAX_IMAGES,
  type ProjectDto,
  type ProjectImageDto,
} from "@iot-club/shared";
import { ApiClientError, apiRequest } from "../../lib/api-client";
import { Button, ErrorBanner, Modal, StatusBadge } from "../ui/Primitives";
import { validateClientImageFile } from "./media-utils";

interface ProjectImagesManagerProps {
  projectId?: string;
  images?: ProjectImageDto[];
  projectTitle?: string;
  pendingFiles?: File[];
  onPendingFilesChange?: (files: File[]) => void;
  onUpdated?: (updatedProject: ProjectDto) => void;
}

export function ProjectImagesManager({
  projectId,
  images = [],
  projectTitle = "Project",
  pendingFiles = [],
  onPendingFilesChange,
  onUpdated,
}: ProjectImagesManagerProps) {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<string | number | null>(
    null,
  );
  const [error, setError] = useState<{
    message: string;
    requestId?: string;
  } | null>(null);

  const pendingUrls = useMemo(
    () => pendingFiles.map((file) => URL.createObjectURL(file)),
    [pendingFiles],
  );

  useEffect(() => {
    return () => {
      pendingUrls.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [pendingUrls]);

  const currentCount = projectId ? images.length : pendingFiles.length;
  const remainingSlots = Math.max(0, PROJECT_MAX_IMAGES - currentCount);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);

    if (currentCount + incoming.length > PROJECT_MAX_IMAGES) {
      setError({
        message: `You can upload at most ${PROJECT_MAX_IMAGES} images per project (${remainingSlots} remaining).`,
      });
      return;
    }

    for (const file of incoming) {
      const validationError = validateClientImageFile(file);
      if (validationError) {
        setError({ message: validationError });
        return;
      }
    }

    setError(null);

    if (!projectId) {
      onPendingFilesChange?.([...pendingFiles, ...incoming]);
      return;
    }

    setBusyAction("upload");
    try {
      const formData = new FormData();
      incoming.forEach((file) => {
        formData.append("images", file);
      });
      const res = await apiRequest<ProjectDto>(
        `/projects/${projectId}/images`,
        {
          method: "POST",
          body: formData,
          isFormData: true,
        },
      );
      onUpdated?.(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ message: err.message, requestId: err.requestId });
      } else {
        setError({ message: "Failed to upload project images." });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSetCover = async (imageId: string) => {
    if (!projectId) return;
    setError(null);
    setBusyAction(`cover-${imageId}`);
    try {
      const res = await apiRequest<ProjectDto>(
        `/projects/${projectId}/images/${encodeURIComponent(imageId)}/cover`,
        { method: "PATCH" },
      );
      onUpdated?.(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ message: err.message, requestId: err.requestId });
      } else {
        setError({ message: "Failed to set cover image." });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemove = async (imageIdOrIndex: string | number) => {
    setError(null);
    if (!projectId) {
      if (typeof imageIdOrIndex === "number") {
        onPendingFilesChange?.(
          pendingFiles.filter((_, idx) => idx !== imageIdOrIndex),
        );
      }
      return;
    }

    const imageId = String(imageIdOrIndex);
    setBusyAction(`delete-${imageId}`);
    try {
      const res = await apiRequest<ProjectDto>(
        `/projects/${projectId}/images/${encodeURIComponent(imageId)}`,
        { method: "DELETE" },
      );
      onUpdated?.(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError({ message: err.message, requestId: err.requestId });
      } else {
        setError({ message: "Failed to delete project image." });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (busyAction || remainingSlots === 0) return;
    void handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink-primary">
            Project Images
          </h3>
          <p className="text-xs text-ink-muted">
            JPEG, PNG, WebP · Max 5 MB per file · Up to {PROJECT_MAX_IMAGES}{" "}
            images
          </p>
        </div>
        <StatusBadge
          tone={currentCount >= PROJECT_MAX_IMAGES ? "warning" : "info"}
        >
          <span className="tabular-nums">
            {currentCount} / {PROJECT_MAX_IMAGES} images
          </span>
        </StatusBadge>
      </div>

      {error ? (
        <ErrorBanner message={error.message} requestId={error.requestId} />
      ) : null}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (remainingSlots > 0 && !busyAction) setDragging(true);
        }}
        onDragLeave={() => {
          setDragging(false);
        }}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center gap-3 rounded-md border border-dashed p-5 text-center transition-colors ${
          dragging
            ? "border-accent bg-accent-soft/50"
            : "border-line-strong bg-subtle"
        }`}
      >
        <div className="space-y-1">
          <p className="text-sm font-medium text-ink-primary">
            {remainingSlots === 0
              ? "Maximum gallery limit reached (5 / 5)"
              : "Drag & drop project photos here or browse"}
          </p>
          <p className="text-xs text-ink-muted">
            {remainingSlots === 0
              ? "Remove an existing image to upload a replacement."
              : "The first uploaded image is marked as the cover automatically."}
          </p>
        </div>

        <label
          htmlFor={inputId}
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-hover ${
            busyAction || remainingSlots === 0
              ? "pointer-events-none opacity-50"
              : ""
          }`}
        >
          {busyAction === "upload" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {busyAction === "upload" ? "Uploading..." : "Select Images"}
          </span>
        </label>
        <input
          id={inputId}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={Boolean(busyAction) || remainingSlots === 0}
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            const files = e.target.files;
            void handleFiles(files);
            e.target.value = "";
          }}
          className="sr-only"
        />
      </div>

      {projectId ? (
        images.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((img, idx) => (
              <div
                key={img.id}
                className="flex flex-col justify-between gap-2 rounded-md border border-line bg-surface p-2.5"
              >
                <div className="relative overflow-hidden rounded border border-line">
                  <img
                    src={img.url}
                    alt={img.alt || `${projectTitle} photo ${idx + 1}`}
                    className="aspect-[16/10] w-full object-cover"
                  />
                  {img.isCover ? (
                    <span className="absolute left-2 top-2 rounded border border-line bg-surface px-2 py-0.5 font-mono text-xs font-semibold text-accent-text">
                      Cover
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {!img.isCover ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={busyAction === `cover-${img.id}`}
                      disabled={Boolean(busyAction)}
                      onClick={() => {
                        void handleSetCover(img.id);
                      }}
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      Set as Cover
                    </Button>
                  ) : (
                    <span className="text-xs font-medium text-ink-secondary">
                      Primary Cover
                    </span>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    loading={busyAction === `delete-${img.id}`}
                    disabled={Boolean(busyAction)}
                    aria-label={`Remove image ${idx + 1}`}
                    onClick={() => {
                      setRemoveTarget(img.id);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null
      ) : pendingFiles.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {pendingFiles.map((file, idx) => (
            <div
              key={`${file.name}-${idx}`}
              className="flex flex-col justify-between gap-2 rounded-md border border-line bg-surface p-2.5"
            >
              <div className="relative overflow-hidden rounded border border-line">
                <img
                  src={pendingUrls[idx]}
                  alt={`${projectTitle} preview ${idx + 1}`}
                  className="aspect-[16/10] w-full object-cover"
                />
                {idx === 0 ? (
                  <span className="absolute left-2 top-2 rounded border border-line bg-surface px-2 py-0.5 font-mono text-xs font-semibold text-accent-text">
                    Cover
                  </span>
                ) : null}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs text-ink-secondary">
                  {file.name}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    setRemoveTarget(idx);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <Modal
        open={removeTarget !== null}
        onClose={() => { setRemoveTarget(null); }}
        title="Remove Project Image?"
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-secondary">
            This image will be permanently removed from the project gallery.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setRemoveTarget(null); }}>
              Keep Image
            </Button>
            <Button
              variant="danger"
              loading={
                typeof removeTarget === "string" &&
                busyAction === `delete-${removeTarget}`
              }
              onClick={() => {
                if (removeTarget !== null) void handleRemove(removeTarget);
                setRemoveTarget(null);
              }}
            >
              Remove Image
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
