import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import type { ApiErrorState } from "../../lib/api-client";

export function AuthCard({
  eyebrow,
  title,
  subtitle,
  wide = false,
  serverError,
  banner,
  footer,
  children,
}: {
  eyebrow?: string;
  title: string;
  subtitle: string;
  wide?: boolean;
  serverError: ApiErrorState | null;
  banner?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className={`portal-auth-card ${wide ? "portal-auth-card--wide" : ""}`}
      aria-labelledby="auth-card-heading"
    >
      <div className="portal-auth-card__header">
        {eyebrow ? (
          <span className="brutal-pill brutal-pill--yellow">{eyebrow}</span>
        ) : null}
        <h1 id="auth-card-heading" className="portal-auth-card__title">
          {title}
        </h1>
        <p className="portal-auth-card__subtitle">{subtitle}</p>
      </div>

      {banner}

      {serverError ? (
        <div
          role="alert"
          className="portal-auth-alert portal-auth-alert--error"
        >
          <span>{serverError.message}</span>
          {serverError.requestId ? (
            <span>Request ID: {serverError.requestId}</span>
          ) : null}
        </div>
      ) : null}

      {children}

      {footer ? <div className="portal-auth-card__footer">{footer}</div> : null}
    </section>
  );
}

export function AuthField({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string | undefined;
  hint?: string | undefined;
  required?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <div className="brutal-field">
      <label htmlFor={htmlFor} className="brutal-field__label">
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {children}
      {hint && !error ? (
        <span className="apply-field__hint">{hint}</span>
      ) : null}
      {error ? (
        <p id={`${htmlFor}-error`} className="apply-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const AuthInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & {
    label: string;
    error?: string | undefined;
    hint?: string | undefined;
  }
>(function AuthInput(
  { label, error, hint, id, className = "", ...props },
  ref,
) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <AuthField
      label={label}
      htmlFor={fieldId}
      error={error}
      hint={hint}
      required={props.required}
    >
      <input
        ref={ref}
        id={fieldId}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={`brutal-input ${className}`}
        {...props}
      />
    </AuthField>
  );
});

export const AuthPasswordInput = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
    label: string;
    error?: string | undefined;
    hint?: string | undefined;
  }
>(function AuthPasswordInput(
  { label, error, hint, id, className = "", ...props },
  ref,
) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const [visible, setVisible] = useState(false);

  return (
    <AuthField
      label={label}
      htmlFor={fieldId}
      error={error}
      hint={hint}
      required={props.required}
    >
      <div className="portal-auth-password-wrap">
        <input
          ref={ref}
          id={fieldId}
          type={visible ? "text" : "password"}
          aria-invalid={error ? "true" : "false"}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          className={`brutal-input portal-auth-password-input ${className}`}
          {...props}
        />
        <button
          type="button"
          className="portal-auth-password-toggle"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => {
            setVisible((prev) => !prev);
          }}
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </AuthField>
  );
});

export function AuthSubmitButton({
  loading,
  label,
  loadingLabel,
}: {
  loading: boolean;
  label: string;
  loadingLabel: string;
}) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="brutal-btn portal-auth-submit"
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>{loadingLabel}</span>
        </>
      ) : (
        <span>{label}</span>
      )}
    </button>
  );
}
