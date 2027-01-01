import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button, Input } from "./Primitives";

type ConfirmDialogTone = "danger" | "warning" | "default";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: ConfirmDialogTone;
  requireTextMatch?: string | undefined;
  loading?: boolean;
  loadingLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "danger",
  requireTextMatch,
  loading = false,
  loadingLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [typedText, setTypedText] = useState("");
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const scrimMouseDownRef = useRef(false);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      setTypedText("");
      if (previousFocusRef.current) {
        previousFocusRef.current.focus();
        previousFocusRef.current = null;
      }
      return undefined;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const rafId = window.requestAnimationFrame(() => {
      cancelBtnRef.current?.focus();
    });

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (!loading) {
          onCancel();
        }
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", handleKey, true);
    };
  }, [open, loading, onCancel]);

  if (!open) {
    return null;
  }

  const textMatches =
    !requireTextMatch || typedText.trim() === requireTextMatch;
  const confirmVariant = tone === "danger" ? "danger" : "primary";

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      className="modal-scrim fixed inset-0 z-[60] flex items-center justify-center bg-scrim p-4"
      onMouseDown={(e) => {
        scrimMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const startedOnScrim = scrimMouseDownRef.current;
        scrimMouseDownRef.current = false;
        if (startedOnScrim && e.target === e.currentTarget && !loading) {
          onCancel();
        }
      }}
    >
      <div className="modal-panel flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-lg border-[1.5px] border-line-strong bg-surface shadow-[4px_4px_0_0_var(--shadow-ink)]">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold text-ink-primary">{title}</h2>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Close confirmation"
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-ink-secondary hover:bg-subtle hover:text-ink-primary disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div className="text-sm text-ink-secondary">{description}</div>
          {requireTextMatch ? (
            <Input
              label={`Type "${requireTextMatch}" to confirm`}
              value={typedText}
              disabled={loading}
              onChange={(e) => {
                setTypedText(e.target.value);
              }}
            />
          ) : null}
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-line bg-surface px-5 py-3">
          <Button
            ref={cancelBtnRef}
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={confirmVariant}
            disabled={loading || !textMatches}
            loading={loading}
            onClick={onConfirm}
          >
            {loading && loadingLabel ? loadingLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
