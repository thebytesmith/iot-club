import {
  useCallback,
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AlertCircle, Inbox, Loader2, RefreshCw, X } from "lucide-react";
import {
  buttonClasses,
  type ButtonSize,
  type ButtonVariant,
} from "./button-classes";

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${buttonClasses({ variant, size, className })} disabled:cursor-not-allowed disabled:opacity-50`}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
}

export function Card({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`rounded-lg border border-line bg-surface p-4 transition-colors duration-150 sm:p-6 ${className}`}
    >
      {children}
    </div>
  );
}

export type BadgeTone =
  "neutral" | "accent" | "success" | "warning" | "danger" | "info";

export function StatusBadge({
  tone = "neutral",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral: "bg-subtle text-ink-secondary border-line",
    accent: "bg-accent-soft text-accent-text border-line",
    success: "bg-success-bg text-success-text border-success-border",
    warning: "bg-warning-bg text-warning-text border-warning-border",
    danger: "bg-danger-bg text-danger-text border-danger-border",
    info: "bg-info-bg text-info-text border-info-border",
  };

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-1 text-xs font-medium leading-none tracking-tight capitalize ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

function FormField({
  label,
  error,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink-primary">
        {label}
      </label>
      {children}
      {hint && !error ? <p className="text-xs text-ink-muted">{hint}</p> : null}
      {error ? (
        <p
          id={`${htmlFor}-error`}
          role="alert"
          className="text-xs text-danger-text"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Input({
  label,
  error,
  hint,
  id,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <FormField label={label} error={error} hint={hint} htmlFor={fieldId}>
      <input
        id={fieldId}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={`min-h-11 w-full rounded-md border bg-surface px-3 py-2 text-base text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent/25 sm:text-sm ${
          error
            ? "border-danger-border focus:border-danger-border"
            : "border-line focus:border-accent"
        } ${className}`}
        {...props}
      />
    </FormField>
  );
}

export function Select({
  label,
  error,
  hint,
  id,
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <FormField label={label} error={error} hint={hint} htmlFor={fieldId}>
      <select
        id={fieldId}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={`ui-select min-h-11 w-full rounded-md border bg-surface px-3 py-2 text-base text-ink-primary transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent/25 sm:text-sm ${
          error
            ? "border-danger-border focus:border-danger-border"
            : "border-line focus:border-accent"
        } ${className}`}
        {...props}
      >
        {children}
      </select>
    </FormField>
  );
}

export function Textarea({
  label,
  error,
  hint,
  id,
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <FormField label={label} error={error} hint={hint} htmlFor={fieldId}>
      <textarea
        id={fieldId}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={`min-h-24 w-full rounded-md border bg-surface px-3 py-2 text-base text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent/25 sm:text-sm ${
          error
            ? "border-danger-border focus:border-danger-border"
            : "border-line focus:border-accent"
        } ${className}`}
        {...props}
      />
    </FormField>
  );
}

export function Modal({
  open,
  onClose,
  title,
  footer,
  children,
  confirmOnClose = false,
  hasUnsavedChanges = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  footer?: ReactNode;
  children: ReactNode;
  confirmOnClose?: boolean;
  hasUnsavedChanges?: boolean;
}) {
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  useEffect(() => {
    if (!open) setConfirmCloseOpen(false);
  }, [open]);

  const requestClose = useCallback(() => {
    if (confirmOnClose && hasUnsavedChanges) {
      setConfirmCloseOpen(true);
      return;
    }
    onClose();
  }, [confirmOnClose, hasUnsavedChanges, onClose]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        requestClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, requestClose]);

  if (!open) {
    return null;
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-hidden={confirmCloseOpen || undefined}
        aria-label={title}
        className={`modal-scrim fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4 ${confirmCloseOpen ? "invisible" : ""}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            requestClose();
          }
        }}
      >
        <div className="modal-panel flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-line-strong bg-surface lg:max-w-3xl">
          <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
            <h2 className="text-lg font-semibold text-ink-primary">{title}</h2>
            <button
              type="button"
              onClick={requestClose}
              aria-label="Close modal"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-ink-secondary hover:bg-subtle hover:text-ink-primary sm:min-h-9 sm:min-w-9"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 pt-4 pb-6 sm:px-6">
            {children}
          </div>
          {footer ? (
            <div className="shrink-0 border-t border-line bg-surface px-5 py-3 sm:px-6">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
      <Modal
        open={confirmCloseOpen}
        onClose={() => {
          setConfirmCloseOpen(false);
        }}
        title="Discard unsaved changes?"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setConfirmCloseOpen(false);
              }}
            >
              Keep Editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmCloseOpen(false);
                onClose();
              }}
            >
              Discard Changes
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-secondary">
          You have unsaved changes. Discard them and close this form?
        </p>
      </Modal>
    </>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-24 w-full animate-pulse rounded-lg border border-line bg-subtle"
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-surface px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-line bg-subtle text-ink-secondary">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-ink-primary">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-ink-secondary">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  requestId,
  onRetry,
}: {
  message: string;
  requestId?: string | undefined;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-lg border border-danger-border bg-danger-bg p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-danger-text"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-medium text-danger-text">{message}</p>
          {requestId && requestId !== "unknown" ? (
            <p className="mt-0.5 font-mono text-xs text-danger-text/80 tabular-nums">
              Request ID: {requestId}
            </p>
          ) : null}
        </div>
      </div>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </Button>
      ) : null}
    </div>
  );
}
