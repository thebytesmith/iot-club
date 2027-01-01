import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import type { ProjectDto } from "@iot-club/shared";
import { ProjectCoverMedia } from "./MediaPlaceholders";

export function ProjectGalleryViewer({
  project,
  variant = "dashboard",
}: {
  project: Pick<ProjectDto, "title" | "tags" | "status" | "images">;
  variant?: "dashboard" | "portal";
}) {
  const images = project.images;
  const defaultIndex = Math.max(
    0,
    images.findIndex((img) => img.isCover),
  );
  const [activeIndex, setActiveIndex] = useState(defaultIndex);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setActiveIndex((prev) => {
      if (images.length === 0) return 0;
      if (prev >= images.length) return Math.max(0, images.length - 1);
      return prev;
    });
  }, [images.length]);

  const stepImage = useCallback(
    (delta: -1 | 1) => {
      if (images.length <= 1) return;
      setActiveIndex((prev) => (prev + delta + images.length) % images.length);
    },
    [images.length],
  );

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepImage(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepImage(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxOpen, stepImage]);

  if (images.length === 0) {
    return (
      <ProjectCoverMedia project={project} variant={variant} aspect="16/9" />
    );
  }

  const activeImage = images[activeIndex] ?? images[0];
  if (!activeImage) {
    return null;
  }

  const frameClass =
    variant === "portal"
      ? "relative overflow-hidden border-2 border-dark bg-surface"
      : "relative overflow-hidden rounded-md border border-line bg-subtle";

  const handleStripKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepImage(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      stepImage(1);
    }
  };

  return (
    <div className="space-y-3">
      <div className={frameClass}>
        <button
          type="button"
          onClick={() => {
            setLightboxOpen(true);
          }}
          className="group relative block w-full text-left"
          aria-label={`Open full view of ${activeImage.alt || project.title}`}
        >
          <img
            src={activeImage.url}
            alt={activeImage.alt || `${project.title} image ${activeIndex + 1}`}
            className="aspect-[16/9] max-h-96 w-full object-cover"
          />
          <span
            className={`absolute bottom-3 right-3 inline-flex min-h-9 items-center gap-1.5 px-2.5 py-1 text-xs font-semibold ${
              variant === "portal"
                ? "border-[1.5px] border-dark bg-surface text-ink-primary"
                : "rounded border-[1.5px] border-line-strong bg-surface/95 text-ink-primary shadow-none"
            }`}
          >
            <Expand className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">
              {activeIndex + 1} / {images.length}
            </span>
          </span>
        </button>
      </div>

      {images.length > 1 ? (
        <div
          role="group"
          aria-label="Project photo thumbnails"
          onKeyDown={handleStripKeyDown}
          className="flex flex-wrap gap-2"
        >
          {images.map((img, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={img.id}
                type="button"
                aria-pressed={isSelected}
                aria-label={`View image ${idx + 1}${img.isCover ? " (cover)" : ""}`}
                onClick={() => {
                  setActiveIndex(idx);
                }}
                className={`relative min-h-11 w-20 overflow-hidden transition-opacity ${
                  variant === "portal"
                    ? "border-2 border-dark"
                    : "rounded border"
                } ${
                  isSelected
                    ? "ring-2 ring-accent opacity-100"
                    : "border-line opacity-75 hover:opacity-100"
                }`}
              >
                <img
                  src={img.url}
                  alt={img.alt || `${project.title} thumbnail ${idx + 1}`}
                  className="aspect-[16/10] w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      ) : null}

      {lightboxOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${project.title} gallery viewer`}
          className="modal-scrim fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setLightboxOpen(false);
            }
          }}
        >
          <div className="modal-panel relative w-full max-w-4xl space-y-3 rounded-md border border-line-strong bg-surface p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs font-semibold text-ink-secondary tabular-nums">
                {project.title} · {activeIndex + 1} / {images.length}
              </span>
              <button
                type="button"
                aria-label="Close gallery viewer"
                onClick={() => {
                  setLightboxOpen(false);
                }}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-line bg-surface text-ink-primary hover:bg-subtle"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative overflow-hidden rounded-md border border-line bg-subtle">
              <img
                src={activeImage.url}
                alt={
                  activeImage.alt || `${project.title} image ${activeIndex + 1}`
                }
                className="max-h-[70dvh] w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-ink-secondary">
                {activeImage.alt ||
                  `Photo ${activeIndex + 1} of ${images.length}`}
              </p>
              {images.length > 1 ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() => {
                      stepImage(-1);
                    }}
                    className="inline-flex min-h-11 items-center gap-1 rounded-md border border-line bg-surface px-3 text-sm font-medium text-ink-primary hover:bg-subtle"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    Prev
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => {
                      stepImage(1);
                    }}
                    className="inline-flex min-h-11 items-center gap-1 rounded-md border border-line bg-surface px-3 text-sm font-medium text-ink-primary hover:bg-subtle"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
