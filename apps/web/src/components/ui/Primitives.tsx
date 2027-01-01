import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ComponentType, type InputHTMLAttributes, type ReactNode, type Ref, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertCircle, Check, Inbox, Loader2, RefreshCw, X } from "lucide-react";
import {
  buttonClasses,
  type ButtonSize,
  type ButtonVariant,
} from "./button-classes";
import {
  ModalRequestCloseContext,
  useModalDismissGuard,
  useModalRequestClose,
} from "./useModalDismissGuard";

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className = "",
  children,
  type = "button",
  ref,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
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
  tier = "card",
  className = "",
  children,
}: {
  tier?: "card" | "utility" | "interactive";
  className?: string;
  children: ReactNode;
}) {
  const tierClass =
    tier === "utility"
      ? "surface-utility"
      : tier === "interactive"
        ? "dash-card--interactive"
        : "dash-card";
  return (
    <div
      className={`${tierClass} rounded-lg p-4 transition-colors duration-150 sm:p-6 ${className}`}
    >
      {children}
    </div>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  disabled = false,
  badge,
  className = "",
  id,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  badge?: ReactNode;
  className?: string;
  id?: string;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <label
      htmlFor={fieldId}
      className={`inline-flex select-none items-center gap-2.5 text-sm text-ink-primary ${
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
      } ${className}`}
    >
      <span className="relative inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center">
        <input
          id={fieldId}
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          disabled={disabled}
          onChange={(e) => {
            onChange(e.target.checked);
          }}
        />
        <span className="flex h-[18px] w-[18px] items-center justify-center rounded-sm border-[1.5px] border-line-strong bg-surface transition-colors peer-checked:border-line-strong peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40">
          {checked ? (
            <Check
              className="h-3 w-3 stroke-[2.75] text-ink-inverse"
              aria-hidden="true"
            />
          ) : null}
        </span>
      </span>
      <span className="min-w-0">{label}</span>
      {badge ? <span className="shrink-0">{badge}</span> : null}
    </label>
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
      className={`dash-badge dash-badge--${tone} inline-flex items-center rounded border px-2 py-1 text-xs font-medium leading-none tracking-tight capitalize ${tones[tone]}`}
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
        className={`dash-input min-h-11 w-full rounded-md border bg-surface px-3 py-2 text-base text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent/25 sm:text-sm ${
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
        className={`dash-select ui-select min-h-11 w-full rounded-md border bg-surface px-3 py-2 text-base text-ink-primary transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent/25 sm:text-sm ${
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
        className={`dash-input min-h-24 w-full rounded-md border bg-surface px-3 py-2 text-base text-ink-primary placeholder:text-ink-muted transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent/25 sm:text-sm ${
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
  const isDirty = confirmOnClose && hasUnsavedChanges;
  const {
    confirmCloseOpen,
    requestClose,
    cancelDiscard,
    confirmDiscard,
    handleBackdropMouseDown,
    handleBackdropClick,
  } = useModalDismissGuard({
    open,
    isDirty,
    onClose,
  });
  const keepEditingRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open || !confirmCloseOpen) return undefined;
    const rafId = window.requestAnimationFrame(() => {
      keepEditingRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [open, confirmCloseOpen]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (confirmCloseOpen) {
          e.stopPropagation();
          cancelDiscard();
          return;
        }
        requestClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, confirmCloseOpen, cancelDiscard, requestClose]);

  if (!open) {
    return null;
  }

  return (
    <ModalRequestCloseContext.Provider value={requestClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-hidden={confirmCloseOpen || undefined}
        aria-label={title}
        className={`modal-scrim fixed inset-0 z-50 flex items-center justify-center bg-scrim p-4 ${confirmCloseOpen ? "invisible" : ""}`}
        onMouseDown={handleBackdropMouseDown}
        onClick={handleBackdropClick}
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
        onClose={cancelDiscard}
        title="Discard unsaved changes?"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              ref={keepEditingRef}
              variant="secondary"
              onClick={cancelDiscard}
            >
              Keep Editing
            </Button>
            <Button variant="danger" onClick={confirmDiscard}>
              Discard Changes
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-secondary">
          You have edits that haven&apos;t been saved yet.
        </p>
      </Modal>
    </ModalRequestCloseContext.Provider>
  );
}

export function ModalCancelButton({
  fallbackClose,
  label = "Cancel",
  disabled = false,
}: {
  fallbackClose: () => void;
  label?: string;
  disabled?: boolean;
}) {
  const requestClose = useModalRequestClose(fallbackClose);
  return (
    <Button
      type="button"
      variant="secondary"
      disabled={disabled}
      onClick={requestClose}
    >
      {label}
    </Button>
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
  icon: Icon = Inbox,
  variant = "embedded",
  className = "",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  variant?: "embedded" | "card";
  className?: string;
}) {
  const baseClass =
    variant === "card"
      ? "dash-card flex flex-col items-center justify-center rounded-lg px-6 py-12 text-center"
      : "dash-subpanel flex flex-1 flex-col items-center justify-center rounded-lg px-6 py-10 text-center";
  return (
    <div className={`${baseClass} ${className}`}>
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border-[1.5px] border-line-strong bg-surface text-ink-secondary">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-ink-primary">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-md text-sm text-ink-secondary">
          {description}
        </p>
      ) : null}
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
